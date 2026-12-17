from alembic import context

from app.db import engine

with engine.begin() as conn:
    context.configure(connection=conn)
    context.run_migrations()
