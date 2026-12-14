"""drop_sexuality_from_character

Revision ID: e5f9a3b4c1d2
Revises: d4e8f1a2b3c9
Create Date: 2026-12-08 10:39:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'e5f9a3b4c1d2'
down_revision: Union[str, Sequence[str], None] = 'd4e8f1a2b3c9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_column("character", "sexuality")
    op.execute(sa.text("DROP TYPE IF EXISTS sexuality"))


def downgrade() -> None:
    op.execute(sa.text("CREATE TYPE sexuality AS ENUM ('STRAIGHT', 'GAY', 'BISEXUAL', 'ASEXUAL', 'QUESTIONING')"))
    op.add_column(
        "character",
        sa.Column(
            "sexuality",
            sa.Enum("STRAIGHT", "GAY", "BISEXUAL", "ASEXUAL", "QUESTIONING", name="sexuality", create_type=False),
            nullable=False,
            server_default="STRAIGHT",
        ),
    )
