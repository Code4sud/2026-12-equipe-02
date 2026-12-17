from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    Float,
    ForeignKey,
    Index,
    MetaData,
    Numeric,
    Table,
)
from sqlalchemy import Column as C
from sqlalchemy import Integer as I
from sqlalchemy import String as S

meta = MetaData()


def key(name):
    return C(name, S, primary_key=True)


def ref(name, table, pk=True):
    return C(name, S, ForeignKey(table + ".id"), primary_key=pk, nullable=False)


def field(name, t=S):
    return C(name, t, nullable=False)


money = Numeric(16, 4)
stores = Table(
    "stores", meta, key("id"), field("zone"), field("days", I), field("fee", money)
)
parts = Table("parts", meta, key("id"))
links = Table(
    "links",
    meta,
    ref("part", "parts"),
    key("group_id"),
    field("brand"),
    field("kind"),
    field("vehicles"),
)
stocks = Table(
    "stocks",
    meta,
    ref("store", "stores"),
    ref("part", "parts"),
    field("label"),
    field("category"),
    field("physical", I),
    field("reserved", I),
    field("minimum", I),
    field("price", money),
    field("day", Date),
    CheckConstraint("physical>=reserved AND reserved>=0 AND price>=0"),
)
offers = Table(
    "offers",
    meta,
    key("supplier"),
    ref("part", "parts"),
    field("price", money),
    field("days", I),
    field("minimum", I),
    field("status"),
)
moves = Table(
    "moves",
    meta,
    key("id"),
    ref("store", "stores", False),
    ref("part", "parts", False),
    field("kind"),
    field("qty", I),
    field("day", Date),
)
Index("history", moves.c.store, moves.c.part, moves.c.day)
Index("catalog", offers.c.part)
users = Table(
    "users",
    meta,
    key("login"),
    field("password"),
    field("role"),
    C("store", S),
    C("token", S, unique=True),
    C("expires", Float),
    C("disabled", Boolean, nullable=False, server_default="false"),
    C("temporary", Boolean, nullable=False, server_default="false"),
    *(C(n, S) for n in ("name", "email", "created", "changed", "last_login")),
    C("previous", JSON),
)
profiles = Table(
    "site_profiles", meta, key("id"), field("disabled", Boolean), field("info", JSON)
)
audit = Table(
    "audit",
    meta,
    C("id", I, primary_key=True),
    field("actor"),
    field("event"),
    field("stamp"),
    field("details", JSON),
)

orders = Table(
    "orders",
    meta,
    C("id", I, primary_key=True),
    field("store"),
    field("actor"),
    field("stamp"),
    field("state"),
    field("details", JSON),
    C("reviewer", S),
    CheckConstraint("state IN ('En attente','Validée','Refusée','Annulée')"),
)
Index("orders_store", orders.c.store, orders.c.id)

transfers = Table(
    "transfers",
    meta,
    C("id", I, primary_key=True),
    field("donor"),
    field("receiver"),
    field("part"),
    field("qty", I),
    field("state"),
    field("request", JSON),
    field("quote", JSON),
    field("timeline", JSON),
    CheckConstraint("donor <> receiver AND qty > 0"),
    CheckConstraint(
        "state IN ('pending','accepted','preparing','shipped','received','rejected','cancelled')"
    ),
)
Index("transfer_donor", transfers.c.donor, transfers.c.state)
Index("transfer_receiver", transfers.c.receiver, transfers.c.state)

drafts = Table(
    "drafts",
    meta,
    C("id", I, primary_key=True),
    C("owner", S, ForeignKey("users.login", ondelete="CASCADE"), nullable=False),
    field("store"),
    field("kind"),
    field("partner"),
    field("version", I),
    field("stamp"),
    field("lines", JSON),
    field("info", JSON),
)
Index(
    "draft_group",
    drafts.c.owner,
    drafts.c.store,
    drafts.c.kind,
    drafts.c.partner,
    unique=True,
)
document_lines = Table(
    "document_lines",
    meta,
    C("id", I, primary_key=True),
    C("order_id", I, ForeignKey("orders.id"), index=True),
    C("transfer_id", I, ForeignKey("transfers.id"), index=True),
    field("payload", JSON),
    CheckConstraint("(order_id IS NULL) <> (transfer_id IS NULL)"),
)


def grouped(conn, key, rows):
    from sqlalchemy import select

    result = {}
    if rows:
        for record in conn.execute(
            select(key, document_lines.c.payload)
            .where(key.in_([r.id for r in rows]))
            .order_by(document_lines.c.id)
        ):
            result.setdefault(record[0], []).append(record.payload)
    return result


inbox_reads = Table(
    "inbox_reads",
    meta,
    C("login", S, ForeignKey("users.login", ondelete="CASCADE"), primary_key=True),
    key("document"),
    field("version", I),
)
