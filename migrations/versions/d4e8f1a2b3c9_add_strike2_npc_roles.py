"""add_strike2_npc_roles

Revision ID: d4e8f1a2b3c9
Revises: acb69f1693cc
Create Date: 2026-12-08 08:08:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'd4e8f1a2b3c9'
down_revision: Union[str, Sequence[str], None] = 'f1a3e9c82d05'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    with op.get_context().autocommit_block():
        for val in ("Friend", "Best_Friend", "Boyfriend", "Girlfriend", "Ex"):
            conn.execute(sa.text(f"ALTER TYPE npcrole ADD VALUE IF NOT EXISTS '{val}'"))


def downgrade() -> None:
    pass
