"""Add special NPC roles (Niece_Nephew, Cellmate, Rival_Inmate, Prison_Guard, Ghost, Enemy).

Revision ID: a1b2c3d4e5f6
Revises: f4a5b6c7d8e9
Create Date: 2026-12-25
"""
from typing import Sequence, Union

from alembic import op


revision: str = "a1b2c3d4e5f6"
down_revision: Union[str, Sequence[str], None] = "f4a5b6c7d8e9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_NEW_ROLES = (
    "Niece_Nephew",
    "Cellmate",
    "Rival_Inmate",
    "Prison_Guard",
    "Ghost",
    "Enemy",
)


def upgrade() -> None:
    with op.get_context().autocommit_block():
        for val in _NEW_ROLES:
            op.execute(f"ALTER TYPE npcrole ADD VALUE IF NOT EXISTS '{val}'")


def downgrade() -> None:
    # Postgres enums do not support dropping individual values without recreating the type.
    pass
