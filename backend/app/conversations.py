"""Échanges et contrôles des demandes intermagasins."""

from datetime import date
from typing import Literal

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select

from . import db
from .analysis import analyse
from .cascade import compatible, solve
from .schemas import Request
from .security import current
from .tables import document_lines as lines
from .tables import stores
from .tables import transfers as t


class Piece(BaseModel):
    part: str = Field(min_length=1, max_length=120)
    vehicle: str = Field(default="", max_length=100)
    qty: int = Field(ge=1, le=100000)


class Check(BaseModel):
    store: str
    donor: str = ""
    pieces: list[Piece] = Field(default_factory=list, max_length=100)


class Batch(Check):
    pieces: list[Piece] = Field(min_length=1, max_length=100)
    reason: str = Field(min_length=1, max_length=500)
    priority: Literal["Normale", "Haute", "Urgente"]
    desired: date | None = None
    note: str = Field(default="", max_length=500)
    selected: list[str]
    exceptions: list[str] = Field(default_factory=list)


class Message(BaseModel):
    kind: Literal["reply", "question", "offer", "confirm", "decline"]
    text: str = Field(default="", max_length=1000)
    part: str = ""
    qty: int | None = Field(default=None, ge=1, le=100000)
    version: int


def outstanding(events):
    for e in reversed(events):
        if e.get("kind") in ("confirm", "decline"):
            return None
        if e.get("kind") == "offer":
            return e


def check_sites(locations, body, user):
    if user.store and user.store != body.store:
        raise HTTPException(403, "Magasin non autorisé")
    sites = {s["id"] for s in locations}
    if body.store not in sites:
        raise HTTPException(422, "Magasin inconnu")
    sites.remove(body.store)
    if (body.pieces or body.donor) and body.donor not in sites:
        raise HTTPException(422, "Choisissez un autre magasin.")
    return sorted(sites)


def exceptional(r, qty):
    # Un seuil inconnu ne vaut pas zéro. Seul le donneur peut apprécier ce risque.
    return 0 < qty <= r["available"] and (r["safety"] is None or qty > r["spare"])


def availability(body: Check, user=Depends(current)):
    with db.engine.connect().execution_options(
        isolation_level="REPEATABLE READ"
    ) as conn:
        if not body.pieces:
            sites = check_sites(
                conn.execute(
                    select(stores.c.id).where(stores.c.id.not_in(db.inactive()))
                ).mappings(),
                body,
                user,
            )
            return dict(sites=sites, options=[])
        data = db.snapshot(conn)
    sites = check_sites(data[0], body, user)
    options = []
    if body.pieces:
        site = next(s for s in data[0] if s["id"] == body.donor)
        stocks = [r for r in analyse(data) if r["store"] == body.donor]
        for piece in body.pieces:
            parts = compatible(data[2], piece.part, piece.vehicle)
            subset = data.copy()
            for i in (1, 3, 4):
                subset[i] = [r for r in data[i] if r["part"] in parts]
            if not subset[1]:
                options.append([])
                continue
            result = solve(subset, body.store, **piece.model_dump())
            valid = {x["part"] for x in result["transfers"] if x["store"] == body.donor}
            options.append(
                [
                    dict(
                        part=r["part"],
                        label=r["label"],
                        physical=r["physical"],
                        reserved=r["reserved"],
                        safety=r["safety"],
                        days=site["days"],
                        fee=site["fee"],
                        available=r["available"],
                        spare=r["spare"],
                        eligible=r["part"] in valid,
                        exceptional=exceptional(r, piece.qty),
                    )
                    for r in stocks
                    if r["part"] in parts
                ]
            )
    return dict(sites=sites, options=options)


def create_batch(body, user):
    from . import transfers as tr
    from .drafts import calculate

    if (
        not body.reason.strip()
        or len(body.selected) != len(body.pieces)
        or len(set(body.selected)) != len(body.selected)
    ):
        raise HTTPException(
            422, "Motif obligatoire et références à regrouper sans doublon."
        )
    with db.engine.begin() as conn:
        tr.lock_inventory(conn)
        data = db.snapshot(conn)
        check_sites(data[0], body, user)
        items = []
        for piece, part in zip(body.pieces, body.selected):
            q = Request(store=body.store, **piece.model_dump())
            items.append(
                calculate(
                    data,
                    "transfer",
                    body.donor,
                    part,
                    q.model_dump(),
                    allow_exception=part in body.exceptions,
                )
            )
            tr.check_duplicate(conn, body.store, body.donor, part, piece.qty)
        if set(body.exceptions) != {
            item["part"] for item in items if item["quote"].get("exceptional")
        }:
            raise HTTPException(
                409, "Conditions modifiées. Revérifiez les lignes exceptionnelles."
            )
        info = body.model_dump(
            mode="json", include={"priority", "desired", "reason", "note", "exceptions"}
        )
        first = items[0]
        oid = conn.scalar(
            t.insert()
            .values(
                receiver=body.store,
                donor=body.donor,
                state="pending",
                part=first["part"],
                qty=first["request"]["qty"],
                request=first["request"],
                quote=tr.group_quote(items),
                timeline=[dict(tr.event(user, "pending"), info=info)],
            )
            .returning(t.c.id)
        )
        conn.execute(lines.insert(), [dict(transfer_id=oid, payload=x) for x in items])
        db.log(
            conn,
            user.login,
            "Transfert demandé",
            dict(id=oid, count=len(items), store=body.store, donor=body.donor),
        )
        return oid


def message(oid: int, body: Message, user=Depends(current)):
    from . import transfers as tr
    from .drafts import calculate

    with db.engine.begin() as conn:
        tr.lock_inventory(conn)
        row = (
            conn.execute(tr.visible(user).where(t.c.id == oid).with_for_update())
            .mappings()
            .first()
        )
        if not row:
            raise HTTPException(404, "Demande introuvable")
        if not user.store:
            raise HTTPException(403, "Consultation uniquement")
        if row.state not in tr.STEPS or body.version != len(row.timeline):
            raise HTTPException(409, "Demande terminée ou modifiée. Actualisez le fil.")
        kind = body.kind
        if kind in ("reply", "question", "offer") and not body.text.strip():
            raise HTTPException(422, "Écrivez un message.")
        change = dict(tr.event(user, row.state, body.text.strip()), kind=kind)
        values = {}
        pending = outstanding(row.timeline)
        if kind in ("offer", "confirm", "decline"):
            if row.state != "pending":
                raise HTTPException(409, "Décision déjà enregistrée.")
            if user.store != (row.donor if kind == "offer" else row.receiver):
                raise HTTPException(403, "Décision non autorisée")
            if (kind == "offer") == bool(pending):
                raise HTTPException(409, "Proposition absente ou déjà en attente.")
            if kind != "decline":
                records = (
                    conn.execute(
                        select(lines)
                        .where(lines.c.transfer_id == oid)
                        .order_by(lines.c.id)
                    )
                    .mappings()
                    .all()
                )
                items = [r.payload for r in records] or [
                    dict(part=row.part, request=row.request, quote=row.quote)
                ]
                part = pending["part"] if pending else body.part
                qty = pending["qty"] if pending else body.qty
                i = next((i for i, x in enumerate(items) if x["part"] == part), None)
                if i is None or not qty or qty == items[i]["request"]["qty"]:
                    raise HTTPException(
                        422, "Indiquez une autre quantité pour une ligne de la demande."
                    )
                change.update(part=part, qty=qty, previous=items[i]["request"]["qty"])
                tr.check_duplicate(conn, row.receiver, row.donor, part, qty)
                items[i] = calculate(
                    db.snapshot(conn),
                    "transfer",
                    row.donor,
                    part,
                    dict(items[i]["request"], qty=qty),
                    allow_exception=bool(
                        items[i]["quote"].get("exceptional")
                        and (kind == "offer" or pending.get("exceptional"))
                    ),
                )
                change["exceptional"] = bool(items[i]["quote"].get("exceptional"))
                if kind == "confirm":
                    if records:
                        conn.execute(
                            lines.update()
                            .where(lines.c.id == records[i].id)
                            .values(payload=items[i])
                        )
                    values.update(
                        request=items[0]["request"],
                        qty=items[0]["request"]["qty"],
                        quote=tr.group_quote(items),
                    )
        conn.execute(
            t.update()
            .where(t.c.id == oid)
            .values(**values, timeline=[*row.timeline, change])
        )
        db.log(conn, user.login, "Échange intermagasins", dict(id=oid, kind=kind))
        return True
