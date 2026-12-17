from alembic import op
import sqlalchemy as sa

revision = "002"
down_revision = "001"


def upgrade():
    op.create_table(
        "orders",
        sa.Column("id", sa.Integer, primary_key=True),
        *(
            sa.Column(k, sa.String, nullable=False)
            for k in ("store", "actor", "stamp", "state")
        ),
        sa.Column("details", sa.JSON, nullable=False),
        sa.Column("reviewer", sa.String),
        sa.CheckConstraint("state IN ('En attente','Validée','Refusée','Annulée')"),
    )
    op.create_index("orders_store", "orders", ["store", "id"])


def downgrade():
    op.drop_table("orders")
