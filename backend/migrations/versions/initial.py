from sqlalchemy import (
    JSON,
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
from alembic import op

revision = "001"
down_revision = None


def upgrade():
    meta.create_all(op.get_bind())


def downgrade():
    meta.drop_all(op.get_bind())
