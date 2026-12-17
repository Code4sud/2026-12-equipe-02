"""Index des événements visibles et curseur de lecture individuel."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select, func
from sqlalchemy.dialects.postgresql import insert
from . import db, orders
from .security import current
from .tables import inbox_reads as reads

router = APIRouter(prefix="/inbox")


class Read(BaseModel):
    versions: dict[str, int]


def documents(conn, user):
    from .transfers import visible

    for row in conn.execute(visible(user)).mappings():
        yield f"t{row.id}", row.timeline
    for row in conn.execute(orders.visible(user)).mappings():
        events = [dict(stamp=row.stamp, actor=row.actor, state="En attente")]
        if row.reviewer:
            events.append(
                dict(
                    stamp=row.details.get("reviewedAt") or row.stamp,
                    actor=row.reviewer,
                    state=row.state,
                )
            )
        yield f"o{row.id}", events


@router.get("")
def inbox(user=Depends(current)):
    with db.engine.connect() as conn:
        cursors = dict(
            conn.execute(
                select(reads.c.document, reads.c.version).where(
                    reads.c.login == user.login
                )
            ).all()
        )
        result = {}
        for key, events in documents(conn, user):
            unread = [
                dict(
                    stamp=e["stamp"],
                    state=e.get("kind") or e["state"],
                    actor=e["actor"],
                )
                for e in events[cursors.get(key, 0) :]
                if e["actor"] != user.login
            ]
            result[key] = dict(
                version=len(events), unread=unread, stamp=events[-1]["stamp"]
            )
        return result


@router.post("/read")
def read(body: Read, user=Depends(current)):
    with db.engine.begin() as conn:
        visible = {k: len(v) for k, v in documents(conn, user)}
        for key, version in body.versions.items():
            if key not in visible:
                raise HTTPException(404, "Document introuvable.")
            if not 0 < version <= visible[key]:
                raise HTTPException(409, "Actualisez la boîte de réception.")
        if body.versions:
            query = insert(reads).values(
                [
                    dict(login=user.login, document=k, version=v)
                    for k, v in body.versions.items()
                ]
            )
            conn.execute(
                query.on_conflict_do_update(
                    index_elements=[reads.c.login, reads.c.document],
                    set_={
                        "version": func.greatest(
                            reads.c.version, query.excluded.version
                        )
                    },
                )
            )
    return True
