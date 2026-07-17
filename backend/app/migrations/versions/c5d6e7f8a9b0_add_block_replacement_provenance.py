"""add block replacement provenance

Revision ID: c5d6e7f8a9b0
Revises: b2c3d4e5f6a7
Create Date: 2026-07-14
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "c5d6e7f8a9b0"
down_revision = "b2c3d4e5f6a7"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("blocks", sa.Column("replaces_block_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.add_column("blocks", sa.Column("generation_context", postgresql.JSONB(), nullable=True))
    op.create_foreign_key("fk_blocks_replaces_block_id", "blocks", "blocks", ["replaces_block_id"], ["id"], ondelete="SET NULL")
    op.create_table(
        "block_replacement_claims",
        sa.Column("nonce", sa.String(length=64), primary_key=True),
        sa.Column("canvas_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.String(), nullable=False),
        sa.Column("source_block_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("target_block_type", sa.String(length=32), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("consumed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["source_block_id"], ["blocks.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_block_replacement_claims_canvas_id", "block_replacement_claims", ["canvas_id"])
    op.create_index("ix_block_replacement_claims_user_id", "block_replacement_claims", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_block_replacement_claims_user_id", table_name="block_replacement_claims")
    op.drop_index("ix_block_replacement_claims_canvas_id", table_name="block_replacement_claims")
    op.drop_table("block_replacement_claims")
    op.drop_constraint("fk_blocks_replaces_block_id", "blocks", type_="foreignkey")
    op.drop_column("blocks", "generation_context")
    op.drop_column("blocks", "replaces_block_id")
