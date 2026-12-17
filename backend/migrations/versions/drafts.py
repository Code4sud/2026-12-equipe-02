from alembic import op
import sqlalchemy as sa

revision = "004"
down_revision = "003"


def upgrade():
    op.create_table(
        "drafts",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column(
            "owner",
            sa.String,
            sa.ForeignKey("users.login", ondelete="CASCADE"),
            nullable=False,
        ),
        *(
            sa.Column(k, sa.String, nullable=False)
            for k in ("store", "kind", "partner", "stamp")
        ),
        sa.Column("version", sa.Integer, nullable=False),
        *(sa.Column(k, sa.JSON, nullable=False) for k in ("lines", "info")),
    )
    op.create_index(
        "draft_group", "drafts", ["owner", "store", "kind", "partner"], unique=True
    )
    op.create_table(
        "document_lines",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("order_id", sa.Integer, sa.ForeignKey("orders.id"), index=True),
        sa.Column("transfer_id", sa.Integer, sa.ForeignKey("transfers.id"), index=True),
        sa.Column("payload", sa.JSON, nullable=False),
        sa.CheckConstraint("(order_id IS NULL) <> (transfer_id IS NULL)"),
    )


def downgrade():
    op.drop_table("document_lines")
    op.drop_table("drafts")
