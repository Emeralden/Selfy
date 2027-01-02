"""Widen all monetary columns from INTEGER (32-bit) to BIGINT.

Revision ID: b9c0d1e2f3a4
Revises: a1b2c3d4e5f6
"""
from alembic import op

revision = "b9c0d1e2f3a4"
down_revision = "a1b2c3d4e5f6"
branch_labels = None
depends_on = None

MONEY_COLUMNS = {
    "character": ["cash", "salary"],
    "investment": ["purchase_price", "current_value"],
    "asset": ["current_value"],
    "debt": ["principal", "remaining_balance"],
}


def upgrade() -> None:
    for table, cols in MONEY_COLUMNS.items():
        for col in cols:
            op.execute(f'ALTER TABLE "{table}" ALTER COLUMN "{col}" TYPE BIGINT')


def downgrade() -> None:
    for table, cols in MONEY_COLUMNS.items():
        for col in cols:
            op.execute(f'ALTER TABLE "{table}" ALTER COLUMN "{col}" TYPE INTEGER')
