"""Brouillons privés et émission atomique d'un document par groupe."""

import hashlib
import json
from datetime import UTC, date, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel, Field
from sqlalchemy import select

from . import conversations, db, orders, transfers
from .analysis import analyse
from .cascade import compatible, solve
from .proposals import proposal
from .schemas import Approval
from .security import current
from .tables import document_lines as lines
from .tables import drafts as d

router = APIRouter(prefix="/drafts")


class Add(BaseModel):
    confirmation: str = ""
    kind: Literal["order", "transfer"]
    request: Approval
    part: str
    partner: str


class Version(BaseModel):
    exceptional: bool = False
    version: int


class Edit(Version):
    confirmation: str = ""
    part: str | None = None
    qty: int | None = Field(default=None, ge=0, le=100000)
    note: str = Field(default="", max_length=500)
    priority: Literal["Normale", "Haute", "Urgente"] = "Normale"
    desired: date | None = None
    reason: str = Field(default="", max_length=500)


def now():
    return datetime.now(UTC).isoformat()


def own(user):
    query = select(d).where(d.c.owner == user.login)
    return query.where(d.c.store == user.store) if user.store else query


def locked(conn, user, id, version):
    transfers.lock_inventory(conn)
    row = (
        conn.execute(own(user).where(d.c.id == id).with_for_update()).mappings().first()
    )
    if not row:
        raise HTTPException(404, "Brouillon introuvable ou déjà envoyé.")
    if row.version != version:
        raise HTTPException(409, "Ce brouillon a changé. Vérifiez la dernière version.")
    return row


def public(row, user):
    if user.store and row.kind == "transfer":
        return dict(
            row, lines=[dict(x, quote=transfers.summary(x["quote"])) for x in row.lines]
        )
    return dict(row)


@router.get("")
def history(user=Depends(current)):
    with db.engine.connect() as conn:
        return [
            public(r, user)
            for r in conn.execute(own(user).order_by(d.c.id.desc())).mappings()
        ]


def calculate(data, kind, partner, part, q, *, allow_exception=False):
    # L'analyse est indépendante par référence. Conserver ses équivalents et leurs historiques.
    parts = compatible(data[2], q["part"], q["vehicle"])
    subset = [data[0], data[1], data[2], data[3], data[4]]
    for i in (1, 3, 4):
        subset[i] = [x for x in data[i] if x["part"] in parts]
    if not data[1]:
        raise HTTPException(409, "Stock indisponible")
    subset[1] = subset[1] or data[1][:1]
    result = solve(subset, **q)
    item = dict(
        request=q,
        part=part,
        label=next(
            (x["label"] for x in subset[1] if x["part"] == part),
            "Désignation indisponible",
        ),
        choice=result["choice"],
        day=str(max(x["day"] for x in data[1])),
    )
    if (
        kind == "transfer"
        and part in parts
        and partner != q["store"]
        and not any(
            o["store"] == partner and o["part"] == part for o in result["transfers"]
        )
    ):
        site = next((s for s in data[0] if s["id"] == partner), None)
        r = next(
            (r for r in analyse(subset) if r["store"] == partner and r["part"] == part),
            None,
        )
        if site and r and conversations.exceptional(r, q["qty"]):
            proof = jsonable_encoder(
                dict(
                    **{
                        k: r[k]
                        for k in (
                            "physical",
                            "reserved",
                            "available",
                            "safety",
                            "spare",
                            "day",
                            "store",
                            "part",
                        )
                    },
                    exceptional=True,
                    qty=q["qty"],
                    days=site["days"],
                    fee=site["fee"],
                    saving=None,
                )
            )
            if not allow_exception:
                raise HTTPException(
                    409,
                    f"{part} · Validation exceptionnelle requise. Revérifiez le disponible et le seuil.",
                )
            return dict(item, choice="Demande exceptionnelle", quote=proof)
        if r and q["qty"] > r["available"]:
            raise HTTPException(
                409,
                f"{part} · Quantité cumulée supérieure au disponible ({r['available']}).",
            )
    try:
        if kind == "order":
            item["offer"] = orders.selected(result, partner, part)
        else:
            # La priorité locale reste une recommandation. La ligne exige toujours
            # une offre compatible, active et cessible pour le donneur choisi.
            if result["choice"] == "Local":
                item["choice"] = "Transfert manuel · stock local suffisant"
            item["quote"] = transfers.quote(result, partner, part)
    except HTTPException as e:
        raise HTTPException(409, f"{part} · {e.detail}") from e
    return item


def review_line(data, kind, partner, part, request, confirmation):
    item = calculate(data, kind, partner, part, request, allow_exception=True)
    # La confirmation dépend du besoin cumulé et des niveaux observés chez le donneur.
    proof = item.get("quote", {})
    if proof.get("exceptional"):
        token = hashlib.sha256(
            json.dumps([request, proof], sort_keys=True).encode()
        ).hexdigest()
        if confirmation != token:
            return dict(preview=proof, confirmation=token)
    return item


def save(conn, row, items, info, user):
    updated = (
        conn.execute(
            d.update()
            .where(d.c.id == row.id)
            .values(lines=items, info=info, version=row.version + 1, stamp=now())
            .returning(d)
        )
        .mappings()
        .one()
    )
    return public(updated, user)


@router.post("")
def add(body: Add, user=Depends(current)):
    q = body.request
    if user.store and q.store != user.store:
        raise HTTPException(403, "Magasin non autorisé")
    with db.engine.begin() as conn:
        transfers.lock_inventory(conn)
        data = db.snapshot(conn)
        if q.store not in {s["id"] for s in data[0]}:
            raise HTTPException(422, "Magasin inconnu")
        if proposal(data, user, q)["revision"] != q.revision:
            raise HTTPException(409, "Relancez la comparaison.")
        row = (
            conn.execute(
                own(user)
                .where(
                    d.c.store == q.store,
                    d.c.kind == body.kind,
                    d.c.partner == body.partner,
                )
                .with_for_update()
            )
            .mappings()
            .first()
        )
        items = row.lines if row else []
        request = q.model_dump(exclude={"revision"})
        for i, x in enumerate(items):
            if x["part"] != body.part:
                continue
            old = x["request"]
            if dict(old, qty=q.qty) != request or old["qty"] + q.qty > 100000:
                raise HTTPException(
                    409,
                    "Vérifiez la référence, le véhicule et la quantité déjà au panier.",
                )
            request["qty"] += old["qty"]
            break
        else:
            i = len(items)
        item = review_line(
            data, body.kind, body.partner, body.part, request, body.confirmation
        )
        if "preview" in item:
            return item
        if (
            i < len(items)
            and body.kind == "order"
            and any(
                item["offer"][k] != items[i]["offer"][k]
                for k in ("price", "minimum", "days", "status")
            )
        ):
            raise HTTPException(
                409, "Conditions modifiées. Revérifiez le panier avant ajout."
            )
        items[i : i + 1] = [item]
        if row:
            return save(conn, row, items, row.info, user)
        return public(
            conn.execute(
                d.insert()
                .values(
                    owner=user.login,
                    store=q.store,
                    kind=body.kind,
                    partner=body.partner,
                    lines=items,
                    version=1,
                    info={},
                    stamp=now(),
                )
                .returning(d)
            )
            .mappings()
            .one(),
            user,
        )


@router.post("/{id}")
def edit(id: int, body: Edit, user=Depends(current)):
    with db.engine.begin() as conn:
        row = locked(conn, user, id, body.version)
        items = row.lines
        if body.part is not None:
            x = next((x for x in items if x["part"] == body.part), None)
            if not x or body.qty is None:
                raise HTTPException(422, "Ligne ou quantité invalide")
            if body.qty:
                item = review_line(
                    db.snapshot(conn),
                    row.kind,
                    row.partner,
                    body.part,
                    dict(x["request"], qty=body.qty),
                    body.confirmation,
                )
                if "preview" in item:
                    return item
                x.update(item)
            else:
                items.remove(x)
        if not items:
            conn.execute(d.delete().where(d.c.id == id))
            return None
        info = dict(
            row.info,
            **body.model_dump(
                mode="json",
                exclude_unset=True,
                exclude={"part", "qty", "version", "confirmation", "exceptional"},
            ),
        )
        return save(conn, row, items, info, user)


@router.post("/{id}/submit")
def submit(id: int, body: Version, user=Depends(current)):
    with db.engine.begin() as conn:
        row = locked(conn, user, id, body.version)
        data = db.snapshot(conn)
        if row.store not in {s["id"] for s in data[0]}:
            raise HTTPException(409, "Magasin indisponible")
        items = [
            calculate(
                data,
                row.kind,
                row.partner,
                x["part"],
                x["request"],
                allow_exception=True,
            )
            for x in row.lines
        ]
        if items != row.lines:
            return dict(changed=save(conn, row, items, row.info, user))
        if (
            any(x.get("quote", {}).get("exceptional") for x in items)
            and not body.exceptional
        ):
            raise HTTPException(409, "Confirmez les demandes exceptionnelles.")
        first = items[0]
        if row.kind == "order":
            oid = conn.scalar(
                orders.orders.insert()
                .values(
                    store=row.store,
                    actor=user.login,
                    stamp=now(),
                    state="En attente",
                    details=dict(first, info=row.info),
                )
                .returning(orders.orders.c.id)
            )
            key = "order_id"
        else:
            if not row.info.get("reason", "").strip():
                raise HTTPException(422, "Indiquez le motif de la demande.")
            for x in items:
                transfers.check_duplicate(
                    conn, row.store, row.partner, x["part"], x["request"]["qty"]
                )
            t = transfers.t
            oid = conn.scalar(
                t.insert()
                .values(
                    receiver=row.store,
                    donor=row.partner,
                    state="pending",
                    part=first["part"],
                    qty=first["request"]["qty"],
                    request=first["request"],
                    quote=transfers.group_quote(items),
                    timeline=[dict(transfers.event(user, "pending"), info=row.info)],
                )
                .returning(t.c.id)
            )
            key = "transfer_id"
        conn.execute(lines.insert(), [{key: oid, "payload": item} for item in items])
        conn.execute(d.delete().where(d.c.id == id))
        db.log(
            conn,
            user.login,
            "Commande groupée" if row.kind == "order" else "Transfert groupé",
            dict(
                id=oid,
                draft=id,
                count=len(items),
                store=row.store,
                partner=row.partner,
                exceptional=any(x.get("quote", {}).get("exceptional") for x in items),
            ),
        )
        return dict(id=oid)
