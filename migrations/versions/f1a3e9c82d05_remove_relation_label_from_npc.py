"""Remove relation_label from npc model

Revision ID: f1a3e9c82d05
Revises: acb69f1693cc
Create Date: 2026-10-29 18:36:00.000000

"""
from typing import Sequence, Union
import sqlmodel
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'f1a3e9c82d05'
down_revision: Union[str, Sequence[str], None] = 'acb69f1693cc'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Drop relation_label column from npc table."""
    op.drop_column('npc', 'relation_label')


def downgrade() -> None:
    """Re-add relation_label column (default 'Neutral')."""
    op.add_column('npc', sa.Column('relation_label', sqlmodel.sql.sqltypes.AutoString(), nullable=False, server_default='Neutral'))
