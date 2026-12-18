import os
from datetime import UTC, datetime

from sqlalchemy import URL, create_engine, select

from .tables import audit, links, moves, offers, profiles, stocks, stores, users

engine = create_engine(
    URL.create(
        "postgresql+psycopg",
        username="postgres",
        password=os.environ["DB_PASSWORD"],
        host=os.getenv("PGHOST", "postgres"),
        port=int(os.getenv("PGPORT", "5432")),
        database="postgres",
    ),
    # Remplacer les connexions périmées après un redémarrage de PostgreSQL.
    pool_pre_ping=True,
)


def log(db, user, event, data):
    account = db.execute(
        select(users.c.role, users.c.store).where(users.c.login == user)
    ).first()
    data = dict(
        payload=data,
        role=account.role if account else "",
        site=account.store if account else "",
    )
    db.execute(
        audit.insert().values(
            actor=user,
            event=event,
            stamp=datetime.now(UTC).isoformat(),
            details=data,
        )
    )


def inactive():
    return select(profiles.c.id).where(profiles.c.disabled)


def snapshot(db):
    return [
        [
            dict(r)
            for r in db.execute(
                select(t).where(
                    (t.c.id if t is stores else t.c.store).not_in(inactive())
                )
                if t in (stocks, stores, moves)
                else select(t)
            ).mappings()
        ]
        for t in (stores, stocks, links, offers, moves)
    ]
