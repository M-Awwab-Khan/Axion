"""add document tables

Revision ID: a1b2c3d4e5f6
Revises: f4a5b6c7d8e9
"""

import sqlalchemy as sa
from alembic import op
from pgvector.sqlalchemy import Vector
from sqlalchemy.dialects import postgresql

revision = "a1b2c3d4e5f6"
down_revision = "f4a5b6c7d8e9"
branch_labels = None
depends_on = None

# Must match document-worker's EMBEDDING_DIM exactly (see backend/.env,
# document-worker/.env, and models/document_chunk.py) — fixed at migration
# time; changing it later needs a new migration plus a full re-embed.
EMBEDDING_DIM = 1536


def upgrade():
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")

    op.create_table(
        "document_assets",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", sa.String(), nullable=False),
        sa.Column("filename", sa.String(), nullable=False),
        sa.Column("content_hash", sa.String(64), nullable=False),
        sa.Column("byte_size", sa.BigInteger(), nullable=False),
        sa.Column("mime_type", sa.String(), nullable=False),
        sa.Column("storage_url", sa.Text(), nullable=False),
        sa.Column("storage_public_id", sa.Text(), nullable=True),
        sa.Column("page_count", sa.Integer(), nullable=True),
        sa.Column("parsed_markdown", sa.Text(), nullable=True),
        sa.Column("parsed_markdown_url", sa.Text(), nullable=True),
        sa.Column("status", sa.String(32), nullable=False, server_default="uploaded"),
        sa.Column("status_detail", sa.Text(), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", "content_hash", name="uq_document_assets_user_hash"),
    )
    op.create_index("ix_document_assets_user_id", "document_assets", ["user_id"])
    op.create_index("ix_document_assets_content_hash", "document_assets", ["content_hash"])

    op.create_table(
        "document_ingestion_jobs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "document_asset_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("document_assets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("status", sa.String(32), nullable=False, server_default="queued"),
        sa.Column("stage", sa.String(32), nullable=True),
        sa.Column("attempt", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("max_attempts", sa.Integer(), nullable=False, server_default="3"),
        sa.Column("claimed_by", sa.String(), nullable=True),
        sa.Column("claimed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("heartbeat_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("next_attempt_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("error", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index(
        "ix_document_ingestion_jobs_document_asset_id",
        "document_ingestion_jobs",
        ["document_asset_id"],
    )
    op.create_index("ix_document_ingestion_jobs_status", "document_ingestion_jobs", ["status"])
    op.create_index(
        "ix_document_ingestion_jobs_claim",
        "document_ingestion_jobs",
        ["status", "next_attempt_at"],
    )

    op.create_table(
        "document_chunks",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "document_asset_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("document_assets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("chunk_index", sa.Integer(), nullable=False),
        sa.Column("heading_path", sa.Text(), nullable=True),
        sa.Column("page_start", sa.Integer(), nullable=True),
        sa.Column("page_end", sa.Integer(), nullable=True),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("content_hash", sa.String(64), nullable=False),
        sa.Column("token_count", sa.Integer(), nullable=False),
        sa.Column("embedding", Vector(EMBEDDING_DIM), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint(
            "document_asset_id", "chunk_index", name="uq_document_chunks_asset_index"
        ),
    )
    # GENERATED column — Alembic/SQLAlchemy has no first-class op for this,
    # so it's raw DDL. Not mapped on the ORM model (see models/document_chunk.py).
    op.execute(
        "ALTER TABLE document_chunks "
        "ADD COLUMN tsv tsvector GENERATED ALWAYS AS (to_tsvector('english', content)) STORED"
    )
    op.create_index(
        "ix_document_chunks_document_asset_id", "document_chunks", ["document_asset_id"]
    )
    op.create_index("ix_document_chunks_content_hash", "document_chunks", ["content_hash"])
    op.create_index(
        "ix_document_chunks_tsv", "document_chunks", ["tsv"], postgresql_using="gin"
    )
    # HNSW is pgvector >= 0.5.0 — confirmed 0.8.0 available on the target
    # Postgres (see plan notes). Falls back to IVFFlat only if that changes.
    op.execute(
        "CREATE INDEX ix_document_chunks_embedding_hnsw ON document_chunks "
        "USING hnsw (embedding vector_cosine_ops)"
    )

    op.create_table(
        "document_summaries",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "document_asset_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("document_assets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("level", sa.String(16), nullable=False),
        sa.Column("scope_ref", sa.Text(), nullable=False),
        sa.Column("summary_text", sa.Text(), nullable=False),
        sa.Column("token_count", sa.Integer(), nullable=False),
        sa.Column("model", sa.String(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index(
        "ix_document_summaries_document_asset_id", "document_summaries", ["document_asset_id"]
    )

    op.create_table(
        "chat_document_attachments",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "chat_session_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("chat_sessions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "document_asset_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("document_assets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint(
            "chat_session_id",
            "document_asset_id",
            name="uq_chat_document_attachments_session_doc",
        ),
    )
    op.create_index(
        "ix_chat_document_attachments_chat_session_id",
        "chat_document_attachments",
        ["chat_session_id"],
    )
    op.create_index(
        "ix_chat_document_attachments_document_asset_id",
        "chat_document_attachments",
        ["document_asset_id"],
    )


def downgrade():
    op.drop_index(
        "ix_chat_document_attachments_document_asset_id",
        table_name="chat_document_attachments",
    )
    op.drop_index(
        "ix_chat_document_attachments_chat_session_id", table_name="chat_document_attachments"
    )
    op.drop_table("chat_document_attachments")

    op.drop_index("ix_document_summaries_document_asset_id", table_name="document_summaries")
    op.drop_table("document_summaries")

    op.execute("DROP INDEX IF EXISTS ix_document_chunks_embedding_hnsw")
    op.drop_index("ix_document_chunks_tsv", table_name="document_chunks")
    op.drop_index("ix_document_chunks_content_hash", table_name="document_chunks")
    op.drop_index("ix_document_chunks_document_asset_id", table_name="document_chunks")
    op.drop_table("document_chunks")

    op.drop_index("ix_document_ingestion_jobs_claim", table_name="document_ingestion_jobs")
    op.drop_index("ix_document_ingestion_jobs_status", table_name="document_ingestion_jobs")
    op.drop_index(
        "ix_document_ingestion_jobs_document_asset_id", table_name="document_ingestion_jobs"
    )
    op.drop_table("document_ingestion_jobs")

    op.drop_index("ix_document_assets_content_hash", table_name="document_assets")
    op.drop_index("ix_document_assets_user_id", table_name="document_assets")
    op.drop_table("document_assets")

    # Deliberately not dropping the `vector` extension — extension removal
    # isn't reversible-safe if anything else in the DB comes to depend on it.
