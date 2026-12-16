"""Help-assistant chat history + complaint removal audit log (RLS deny-by-default).

Revision ID: c3a9d4e2f010
Revises: b7c1e2a9f001
"""

import sqlalchemy as sa
from alembic import op

revision = "c3a9d4e2f010"
down_revision = "b7c1e2a9f001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "chat_messages",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("session_id", sa.String(64), nullable=False),
        sa.Column("user_id", sa.String(64)),
        sa.Column("role", sa.String(12), nullable=False),
        sa.Column("content", sa.Text, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("role IN ('user','assistant')", name="ck_chat_messages_role"),
    )
    op.create_index("ix_chat_messages_session_created", "chat_messages", ["session_id", "created_at"])

    op.create_table(
        "complaint_removals",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("complaint_id", sa.String(36), nullable=False),
        sa.Column("complaint_code", sa.String(24), nullable=False),
        sa.Column("title", sa.String(240), nullable=False),
        sa.Column("category", sa.String(40), nullable=False),
        sa.Column("ward", sa.String(60)),
        sa.Column("status_at_removal", sa.String(20), nullable=False),
        sa.Column("reason", sa.Text, nullable=False),
        sa.Column("removed_by", sa.String(64), nullable=False),
        sa.Column("removed_by_name", sa.String(160)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_complaint_removals_complaint_code", "complaint_removals", ["complaint_code"])
    op.create_index("ix_complaint_removals_created_at", "complaint_removals", ["created_at"])

    for t in ("chat_messages", "complaint_removals"):
        op.execute(f'ALTER TABLE public."{t}" ENABLE ROW LEVEL SECURITY')
        op.execute(f'REVOKE ALL ON public."{t}" FROM anon, authenticated')


def downgrade() -> None:
    op.drop_table("complaint_removals")
    op.drop_table("chat_messages")
