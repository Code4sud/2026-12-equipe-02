from alembic import op
import sqlalchemy as sa

revision = "003"
down_revision = "002"


def upgrade():
    op.create_table(
        "transfers",
        sa.Column("id", sa.Integer, primary_key=True),
        *(
            sa.Column(k, sa.String, nullable=False)
            for k in ("donor", "receiver", "part", "state")
        ),
        sa.Column("qty", sa.Integer, nullable=False),
        *(
            sa.Column(k, sa.JSON, nullable=False)
            for k in ("request", "quote", "timeline")
        ),
        sa.CheckConstraint("donor <> receiver AND qty > 0"),
        sa.CheckConstraint(
            "state IN ('pending','accepted','preparing','shipped','received','rejected','cancelled')"
        ),
    )
    for site in ("donor", "receiver"):
        op.create_index("transfer_" + site, "transfers", [site, "state"])


def downgrade():
    op.drop_table("transfers")
