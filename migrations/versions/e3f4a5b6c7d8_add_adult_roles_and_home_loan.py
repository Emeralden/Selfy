"""Add Mother_In_Law, Boss, Coworker NPC roles and home_loan debt type.

Revision ID: e3f4a5b6c7d8
Revises: d2f3a4b5c6e7
Create Date: 2026-12-22
"""
from typing import Sequence, Union

from alembic import op


revision: str = "e3f4a5b6c7d8"
down_revision: Union[str, Sequence[str], None] = "d2f3a4b5c6e7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TYPE npcrole ADD VALUE IF NOT EXISTS 'Mother_In_Law'")
    op.execute("ALTER TYPE npcrole ADD VALUE IF NOT EXISTS 'Boss'")
    op.execute("ALTER TYPE npcrole ADD VALUE IF NOT EXISTS 'Coworker'")
    op.execute("ALTER TYPE debttype ADD VALUE IF NOT EXISTS 'HOME_LOAN'")


def downgrade() -> None:
    pass
