"""add_video_generation_jobs

Revision ID: d2b8c6f14c3a
Revises: a41d84badabf
Create Date: 2026-07-10 00:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "d2b8c6f14c3a"
down_revision: Union[str, None] = "a41d84badabf"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "video_generation_jobs",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("canvas_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("block_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.String(), nullable=False),
        sa.Column("prompt", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("message", sa.Text(), nullable=True),
        sa.Column("progress", sa.Float(), nullable=False),
        sa.Column("video_url", sa.Text(), nullable=True),
        sa.Column("public_id", sa.Text(), nullable=True),
        sa.Column("resource_type", sa.String(length=32), nullable=True),
        sa.Column("title", sa.Text(), nullable=True),
        sa.Column("duration_seconds", sa.Float(), nullable=True),
        sa.Column("error", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["block_id"], ["blocks.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["canvas_id"], ["canvases.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_video_generation_jobs_id"), "video_generation_jobs", ["id"])
    op.create_index(
        op.f("ix_video_generation_jobs_canvas_id"), "video_generation_jobs", ["canvas_id"]
    )
    op.create_index(
        op.f("ix_video_generation_jobs_block_id"), "video_generation_jobs", ["block_id"]
    )
    op.create_index(op.f("ix_video_generation_jobs_user_id"), "video_generation_jobs", ["user_id"])
    op.create_index(op.f("ix_video_generation_jobs_status"), "video_generation_jobs", ["status"])


def downgrade() -> None:
    op.drop_index(op.f("ix_video_generation_jobs_status"), table_name="video_generation_jobs")
    op.drop_index(op.f("ix_video_generation_jobs_user_id"), table_name="video_generation_jobs")
    op.drop_index(op.f("ix_video_generation_jobs_block_id"), table_name="video_generation_jobs")
    op.drop_index(op.f("ix_video_generation_jobs_canvas_id"), table_name="video_generation_jobs")
    op.drop_index(op.f("ix_video_generation_jobs_id"), table_name="video_generation_jobs")
    op.drop_table("video_generation_jobs")
