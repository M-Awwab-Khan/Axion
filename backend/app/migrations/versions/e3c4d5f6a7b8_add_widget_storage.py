"""add widget storage

Revision ID: e3c4d5f6a7b8
Revises: d2b8c6f14c3a
Create Date: 2026-07-11 00:00:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "e3c4d5f6a7b8"
down_revision: Union[str, None] = "d2b8c6f14c3a"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "widget_storage",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("widget_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.String(), nullable=False),
        sa.Column("key", sa.String(length=128), nullable=False),
        sa.Column("value", sa.String(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("widget_id", "user_id", "key", name="uq_widget_storage_key"),
    )
    op.create_index(op.f("ix_widget_storage_widget_id"), "widget_storage", ["widget_id"])
    op.create_index(op.f("ix_widget_storage_user_id"), "widget_storage", ["user_id"])


def downgrade() -> None:
    op.drop_index(op.f("ix_widget_storage_user_id"), table_name="widget_storage")
    op.drop_index(op.f("ix_widget_storage_widget_id"), table_name="widget_storage")
    op.drop_table("widget_storage")
