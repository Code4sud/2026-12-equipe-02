from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException
from fastapi.encoders import jsonable_encoder
from sqlalchemy import select

from . import db
from .cascade import solve
from .proposals import proposal
from .schemas import Decision, Purchase, Request
from .security import current
from .tables import document_lines, grouped, orders

router = APIRouter(prefix="/orders")


def visible(user):
    query = select(orders)
    return query.where(orders.c.store == user.store) if user.store else query


@router.get("")
def history(user=Depends(current)):
    with db.engine.connect() as conn:
        rows = conn.execute(visible(user).order_by(orders.c.id.desc())).mappings().all()
        groups = grouped(conn, document_lines.c.order_id, rows)
        return [dict(r, lines=groups.get(r.id, [])) for r in rows]


def selected(result, supplier, part):
    for offer in result["suppliers"]:
        if offer["supplier"] == supplier and offer["part"] == part:
            return jsonable_encoder(offer)
    raise HTTPException(409, "Offre indisponible. Relancez la recherche.")


@router.post("")
def create(body: Purchase, user=Depends(current)):
    from .transfers import lock_inventory

    q = body.request
    if user.store and q.store != user.store:
        raise HTTPException(403, "Magasin non autorisé")
    with db.engine.begin() as conn:
        lock_inventory(conn)
        conn.exec_driver_sql("LOCK TABLE stocks IN SHARE MODE")
        data = db.snapshot(conn)
        if q.store not in {s["id"] for s in data[0]}:
            raise HTTPException(422, "Magasin inconnu")
        result = proposal(data, user, q)
        if q.revision != result["revision"]:
            raise HTTPException(409, "Relancez la comparaison avant de commander.")
        offer = selected(result, body.supplier, body.part)
        details = dict(
            request=q.model_dump(exclude={"revision"}),
            offer=offer,
            choice=result["choice"],
            day=str(result["day"]),
        )
        oid = conn.scalar(
            orders.insert()
            .values(
                store=q.store,
                actor=user.login,
                stamp=datetime.now(UTC).isoformat(),
                state="En attente",
                details=details,
            )
            .returning(orders.c.id)
        )
        db.log(conn, user.login, "Demande de commande", dict(id=oid, **details))
        return oid


@router.post("/{oid}")
def decide(oid: int, body: Decision, user=Depends(current)):
    if user.store and body.state != "Annulée":
        raise HTTPException(403, "Validation centrale requise")
    with db.engine.begin() as conn:
        row = (
            conn.execute(visible(user).where(orders.c.id == oid).with_for_update())
            .mappings()
            .first()
        )
        if not row:
            raise HTTPException(404, "Commande introuvable")
        if row.state != "En attente":
            raise HTTPException(409, "Commande déjà traitée")
        # Toutes les offres sont revérifiées dans la même transaction avant validation.
        if body.state == "Validée":
            conn.exec_driver_sql("LOCK TABLE stocks IN SHARE MODE")
            data = db.snapshot(conn)
            for item in grouped(conn, document_lines.c.order_id, [row]).get(
                oid, [row.details]
            ):
                q = Request(**item["request"])
                old = item["offer"]
                result = solve(data, **q.model_dump())
                fresh = selected(result, old["supplier"], old["part"])
                if (
                    q.store != row.store
                    or q.store not in {s["id"] for s in data[0]}
                    or fresh != old
                    or result["choice"] != item["choice"]
                ):
                    changes = [
                        f"{label} {old[k]} → {fresh[k]}"
                        for k, label in (
                            ("price", "prix"),
                            ("days", "délai"),
                            ("status", "disponibilité"),
                            ("minimum", "minimum"),
                            ("count", "quantité"),
                        )
                        if fresh[k] != old[k]
                    ]
                    raise HTTPException(
                        409,
                        old["part"]
                        + " · "
                        + (", ".join(changes) or "Recommandation modifiée")
                        + ". Refusez puis recréez la demande.",
                    )
        conn.execute(
            orders.update()
            .where(orders.c.id == oid)
            .values(
                state=body.state,
                reviewer=user.login,
                details=dict(row.details, reviewedAt=datetime.now(UTC).isoformat()),
            )
        )
        db.log(
            conn, user.login, "Commande " + body.state, dict(id=oid, store=row.store)
        )
        return body.state
