"""add_university_tier_to_character

Revision ID: f2a4c6d8e012
Revises: e5f9a3b4c1d2
Create Date: 2026-12-08 11:41:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "f2a4c6d8e012"
down_revision: Union[str, Sequence[str], None] = "e5f9a3b4c1d2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("character", sa.Column("university_tier", sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column("character", "university_tier")
