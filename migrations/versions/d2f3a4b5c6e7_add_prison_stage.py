"""Add Prison stage enum value for Central Jail.

Revision ID: d2f3a4b5c6e7
Revises: c1e2a3b4d5f6
Create Date: 2026-12-22
"""
from typing import Sequence, Union

from alembic import op


revision: str = "d2f3a4b5c6e7"
down_revision: Union[str, Sequence[str], None] = "c1e2a3b4d5f6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TYPE stage ADD VALUE IF NOT EXISTS 'Prison'")


def downgrade() -> None:
    pass
