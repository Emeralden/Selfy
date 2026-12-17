"""add_game_state_to_character

Revision ID: a7c9e1b2d4f0
Revises: f2a4c6d8e012
Create Date: 2026-12-17 20:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "a7c9e1b2d4f0"
down_revision: Union[str, Sequence[str], None] = "f2a4c6d8e012"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "character",
        sa.Column("game_state", sa.JSON(), nullable=False, server_default=sa.text("'{}'")),
    )


def downgrade() -> None:
    op.drop_column("character", "game_state")
