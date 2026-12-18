"""Transferts internes. Toute transition et ses écritures partagent une transaction."""

import re
from datetime import UTC, datetime
from types import SimpleNamespace

from fastapi import APIRouter, Depends, HTTPException
from fastapi.encoders import jsonable_encoder
from sqlalchemy import or_, select

from . import conversations, db, inbox
from .cascade import solve
from .proposals import proposal
from .schemas import TransferAction, TransferRequest
from .security import current
from .tables import document_lines as lines
from .tables import grouped, moves, stocks
from .tables import transfers as t

router = APIRouter()
router.include_router(inbox.router)
router.post("/transfers/availability")(conversations.availability)
router.post("/transfers/{oid}/messages")(conversations.message)


# Un seul écrivain pour les transferts et les remplacements de lot.
def lock_inventory(conn):
    conn.exec_driver_sql("SELECT pg_advisory_xact_lock(20261202)")


def ensure_import_allowed(conn):
    lock_inventory(conn)
    if conn.scalar(select(t.c.id).where(t.c.state.in_(STEPS)).limit(1)):
        raise HTTPException(
            409, "Terminez ou annulez les transferts ouverts avant de réimporter."
        )


STEPS = {
    "pending": ("accepted", "rejected", "cancelled"),
    "accepted": ("preparing", "cancelled"),
    "preparing": ("shipped", "cancelled"),
    "shipped": ("received",),
}


def allowed(row, user):
    actions = []
    for action in STEPS.get(row["state"], ()):
        if action == "accepted" and (
            conversations.outstanding(row["timeline"])
            or (row["quote"].get("exceptional") and user.store != row["donor"])
        ):
            continue
        side = "receiver" if action in ("received", "cancelled") else "donor"
        if user.store == row[side] or (
            not user.store and action in ("accepted", "rejected", "cancelled")
        ):
            actions.append(action)
    return actions


def visible(user):
    query = select(t)
    if user.store:
        query = query.where(or_(t.c.donor == user.store, t.c.receiver == user.store))
    return query


def event(user, state, reason=""):
    return dict(
        actor=user.login,
        site=user.store or "Central",
        stamp=datetime.now(UTC).isoformat(),
        state=state,
        reason=reason,
    )


def quote(result, donor, part):
    for option in result["transfers"]:
        if option["store"] == donor and option["part"] == part:
            return jsonable_encoder(option)
    raise HTTPException(
        409, "Quantité non cessible ou référence incompatible. Relancez la recherche."
    )


def summary(option):
    if option.get("exceptional") and "physical" in option:
        return option
    return {
        k: v
        for k, v in option.items()
        if k in ("exceptional", "fee", "saving", "days", "day", "part", "store")
    }


def group_quote(items):
    quotes = [x["quote"] for x in items]
    fee = quotes[0]["fee"]
    saving = (
        None
        if any(q["saving"] is None for q in quotes)
        else round(sum(q["saving"] + q["fee"] for q in quotes) - fee, 2)
    )
    return dict(
        quotes[0],
        saving=saving,
        exceptional=any(q.get("exceptional", False) for q in quotes),
    )


def check_duplicate(conn, receiver, donor, part, qty):
    rows = (
        conn.execute(
            select(t).where(
                t.c.state.in_(STEPS), t.c.receiver == receiver, t.c.donor == donor
            )
        )
        .mappings()
        .all()
    )
    groups = grouped(conn, lines.c.transfer_id, rows)
    for row in rows:
        for x in groups.get(row.id, [row]):
            if x["part"] == part and x["request"]["qty"] == qty:
                raise HTTPException(
                    409, f"{part} · Une demande identique est déjà ouverte."
                )


@router.get("/transfers")
def history(user=Depends(current)):
    with db.engine.connect() as conn:
        rows = conn.execute(visible(user).order_by(t.c.id.desc())).mappings().all()
        groups = grouped(conn, lines.c.transfer_id, rows)
        result = []
        for row in rows:
            item = dict(row, actions=allowed(row, user), lines=groups.get(row.id, []))
            if user.store == row.receiver:
                item["quote"] = summary(row.quote)
                for x in item["lines"]:
                    x["quote"] = summary(x["quote"])
            item["version"] = len(row.timeline)
            item["messages"] = [e for e in row.timeline if e.get("kind")]
            item["timeline"] = [e for e in row.timeline if not e.get("kind")]
            item["proposal"] = (
                conversations.outstanding(row.timeline)
                if row.state == "pending"
                else None
            )
            item["side"] = (
                "donor"
                if user.store == row.donor
                else "receiver"
                if user.store == row.receiver
                else "central"
            )
            result.append(item)
        return result


@router.post("/transfers")
def create(body: TransferRequest | conversations.Batch, user=Depends(current)):
    if isinstance(body, conversations.Batch):
        return conversations.create_batch(body, user)
    q = body.request
    if user.store and q.store != user.store:
        raise HTTPException(403, "Magasin non autorisé")
    with db.engine.begin() as conn:
        lock_inventory(conn)
        data = db.snapshot(conn)
        if q.store not in {s["id"] for s in data[0]}:
            raise HTTPException(422, "Magasin inconnu")
        result = proposal(data, user, q)
        if result["revision"] != q.revision or result["choice"] != "Transfert":
            raise HTTPException(
                409, "Recommandation expirée ou solution locale disponible."
            )
        option = quote(result, body.donor, body.part)
        if user.store:
            option = quote(
                solve(data, **q.model_dump(exclude={"revision"})), body.donor, body.part
            )
        request = q.model_dump(exclude={"revision"})
        check_duplicate(conn, q.store, body.donor, body.part, q.qty)
        oid = conn.scalar(
            t.insert()
            .values(
                donor=body.donor,
                receiver=q.store,
                part=body.part,
                qty=q.qty,
                state="pending",
                request=request,
                quote=option,
                timeline=[event(user, "pending")],
            )
            .returning(t.c.id)
        )
        db.log(
            conn,
            user.login,
            "Transfert demandé",
            dict(id=oid, request=request, quote=option),
        )
        return oid


def line(site, part):
    return (stocks.c.store == site) & (stocks.c.part == part)


def apply_stock(conn, row, action, snapshot=None):
    """Réserver à la validation, débiter au départ et créditer seulement à réception."""
    donor = line(row.donor, row.part)
    qty = row.qty
    if action == "accepted":
        from .drafts import calculate

        option = calculate(
            snapshot or db.snapshot(conn),
            "transfer",
            row.donor,
            row.part,
            row.request,
            allow_exception=row.quote.get("exceptional", False),
        )["quote"]
        if option.get("exceptional") and any(
            option[k] != row.quote[k] for k in ("available", "safety", "spare")
        ):
            raise HTTPException(
                409,
                "Stock modifié. Proposez une quantité conforme ou invitez le demandeur à renouveler sa demande.",
            )
        if (
            conn.execute(
                stocks.update()
                .where(donor, stocks.c.physical - stocks.c.reserved >= qty)
                .values(reserved=stocks.c.reserved + qty)
            ).rowcount
            != 1
        ):
            raise HTTPException(409, "Stock disponible insuffisant.")
        return option
    if action == "cancelled" and row.state != "pending":
        conn.execute(
            stocks.update().where(donor).values(reserved=stocks.c.reserved - qty)
        )
    if action == "shipped":
        conn.execute(
            stocks.update()
            .where(donor)
            .values(physical=stocks.c.physical - qty, reserved=stocks.c.reserved - qty)
        )
    if action == "received":
        target = line(row.receiver, row.part)
        source = conn.execute(select(stocks).where(donor)).mappings().one()
        dest = conn.execute(select(stocks).where(target)).mappings().first()
        if dest:
            count = dest.physical + qty
            price = (dest.price * dest.physical + source.price * qty) / count
            conn.execute(
                stocks.update().where(target).values(physical=count, price=price)
            )
        else:
            conn.execute(
                stocks.insert().values(
                    **dict(
                        source, store=row.receiver, physical=qty, reserved=0, minimum=0
                    )
                )
            )
    if action in ("shipped", "received"):
        site = row.donor if action == "shipped" else row.receiver
        conn.execute(
            moves.insert().values(
                id=f"stock-ia:{row.id}:{action}",
                store=site,
                part=row.part,
                kind="TRANSFERT",
                qty=qty,
                day=datetime.now(UTC).date(),
            )
        )
    return row.quote


@router.post("/transfers/{oid}/actions")
def decide(
    oid: int, body: TransferAction, user=Depends(current), version: int | None = None
):
    with db.engine.begin() as conn:
        lock_inventory(conn)
        row = (
            conn.execute(visible(user).where(t.c.id == oid).with_for_update())
            .mappings()
            .first()
        )
        if not row:
            raise HTTPException(404, "Transfert introuvable")
        if (
            body.action == "accepted"
            and any(e.get("kind") == "confirm" for e in row.timeline)
            and version != len(row.timeline)
        ):
            raise HTTPException(409, "Quantités modifiées. Revérifiez la demande.")
        if body.action not in STEPS.get(row.state, ()):
            raise HTTPException(409, "Étape déjà traitée ou impossible.")
        if body.action not in allowed(row, user):
            raise HTTPException(403, "Action non autorisée")
        extra = {}
        if body.action == "accepted" and row.quote.get("exceptional"):
            if version != len(row.timeline):
                raise HTTPException(409, "Actualisez la demande.")
            if not body.exceptional or not body.reason.strip():
                raise HTTPException(
                    422, "Confirmation et justification exceptionnelles obligatoires."
                )
            extra["exceptional"] = True
        if body.action == "rejected":
            phone, email = body.phone.strip(), body.email.strip()
            if not body.reason.strip() or not (phone or email):
                raise HTTPException(
                    422, "Commentaire et coordonnées professionnelles obligatoires."
                )
            if phone and not re.fullmatch(
                r"(?:0[1-9][0-9]{8}|[+][1-9][0-9]{7,14})", re.sub(r"[ .()-]", "", phone)
            ):
                raise HTTPException(422, "Téléphone professionnel invalide.")
            if email and not re.fullmatch(
                r"[a-zA-Z0-9_+%-]+(?:[.][a-zA-Z0-9_+%-]+)*@(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?[.])+[a-zA-Z]{2,63}",
                email,
            ):
                raise HTTPException(422, "Adresse e-mail professionnelle invalide.")
            extra = dict(phone=phone, email=email)
        records = (
            conn.execute(
                select(lines).where(lines.c.transfer_id == oid).order_by(lines.c.id)
            )
            .mappings()
            .all()
        )
        if body.action == "received":
            expected = {
                r.payload["part"]: r.payload["request"]["qty"] for r in records
            } or {row.part: row.qty}
            if body.quantities != expected:
                raise HTTPException(
                    409, "Quantités non conformes. Signalez l’écart dans la discussion."
                )
            extra["quantities"] = expected
        if records:
            items = []
            snapshot = db.snapshot(conn) if body.action == "accepted" else None
            for record in records:
                x = record.payload
                entry = SimpleNamespace(
                    **dict(
                        row,
                        id=f"{oid}.{record.id}",
                        part=x["part"],
                        qty=x["request"]["qty"],
                        request=x["request"],
                        quote=x["quote"],
                    )
                )
                x["quote"] = apply_stock(conn, entry, body.action, snapshot)
                if body.action == "accepted":
                    conn.execute(
                        lines.update().where(lines.c.id == record.id).values(payload=x)
                    )
                items.append(x)
            option = group_quote(items)
        else:
            option = apply_stock(conn, row, body.action)
        change = dict(event(user, body.action, body.reason.strip()), **extra)
        conn.execute(
            t.update()
            .where(t.c.id == oid)
            .values(state=body.action, quote=option, timeline=[*row.timeline, change])
        )
        db.log(
            conn,
            user.login,
            "Transfert",
            dict(
                id=oid,
                store=row.receiver
                if body.action in ("received", "cancelled")
                else row.donor,
                donor=row.donor,
                receiver=row.receiver,
                pieces={i.payload["part"]: i.payload["request"]["qty"] for i in records}
                or {row.part: row.qty},
                **{k: v for k, v in change.items() if k not in ("email", "phone")},
            ),
        )
        return body.action


@router.get("/movements")
def movements(store: str = "", part: str = "", offset: int = 0, user=Depends(current)):
    if user.store and store and store != user.store:
        raise HTTPException(403, "Magasin non autorisé")
    query = select(moves)
    if user.store or store:
        query = query.where(moves.c.store == (user.store or store))
    if part:
        query = query.where(moves.c.part == part)
    with db.engine.connect() as conn:
        return (
            conn.execute(
                query.order_by(moves.c.day.desc(), moves.c.id.desc())
                .offset(max(0, offset))
                .limit(51)
            )
            .mappings()
            .all()
        )
