import sqlalchemy as sa
from alembic import op

revision = "006"
down_revision = "005"


def upgrade():
    for name in ("disabled", "temporary"):
        op.add_column(
            "users",
            sa.Column(name, sa.Boolean, nullable=False, server_default=sa.false()),
        )
    for name in ("name", "email", "created", "changed", "last_login"):
        op.add_column("users", sa.Column(name, sa.String))
    op.add_column("users", sa.Column("previous", sa.JSON))
    op.create_table(
        "site_profiles",
        sa.Column("id", sa.String, primary_key=True),
        sa.Column("disabled", sa.Boolean, nullable=False),
        sa.Column("info", sa.JSON, nullable=False),
    )
    op.create_index("audit_actor_stamp", "audit", ["actor", "stamp"])


def downgrade():
    op.drop_index("audit_actor_stamp", table_name="audit")
    op.drop_table("site_profiles")
    for name in (
        "disabled",
        "temporary",
        "name",
        "email",
        "created",
        "changed",
        "last_login",
        "previous",
    ):
        op.drop_column("users", name)
