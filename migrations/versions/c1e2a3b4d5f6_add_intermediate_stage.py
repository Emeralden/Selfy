"""Add Intermediate stage enum value for Arts stream.

Revision ID: c1e2a3b4d5f6
Revises: b8d1f3a5c7e2
Create Date: 2026-12-18
"""
from typing import Sequence, Union

from alembic import op


revision: str = "c1e2a3b4d5f6"
down_revision: Union[str, Sequence[str], None] = "b8d1f3a5c7e2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TYPE stage ADD VALUE IF NOT EXISTS 'Intermediate'")


def downgrade() -> None:
    pass
