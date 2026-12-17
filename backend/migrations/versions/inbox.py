from alembic import op
import sqlalchemy as sa

revision = "005"
down_revision = "004"


def upgrade():
    op.create_table(
        "inbox_reads",
        sa.Column(
            "login",
            sa.String,
            sa.ForeignKey("users.login", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("document", sa.String, primary_key=True),
        sa.Column("version", sa.Integer, nullable=False),
    )


def downgrade():
    op.drop_table("inbox_reads")
