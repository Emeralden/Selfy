"""Add flavorcache table replacing Redis LLM text cache.

Revision ID: b8d1f3a5c7e2
Revises: a7c9e1b2d4f0
Create Date: 2026-12-17
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b8d1f3a5c7e2"
down_revision: Union[str, Sequence[str], None] = "a7c9e1b2d4f0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "flavorcache",
        sa.Column("cache_key", sa.String(), primary_key=True, nullable=False),
        sa.Column("text", sa.String(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("flavorcache")
