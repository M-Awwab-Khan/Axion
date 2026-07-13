"""add chat message citations

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "b2c3d4e5f6a7"
down_revision = "a1b2c3d4e5f6"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("chat_messages", sa.Column("citations", postgresql.JSONB(), nullable=True))


def downgrade():
    op.drop_column("chat_messages", "citations")
