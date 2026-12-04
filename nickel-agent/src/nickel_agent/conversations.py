from __future__ import annotations

import psycopg
from psycopg.rows import dict_row


class ConversationStore:
    def __init__(self, database_url: str) -> None:
        if not database_url:
            raise ValueError("Set NICKIE_DATABASE_URL to persist tenant conversations")
        self.database_url = database_url

    def save_turn(
        self,
        tenant_id: str,
        conversation_id: str,
        user_message: str,
        assistant_message: str,
    ) -> None:
        title = " ".join(user_message.split())[:42] or "New chat"
        with psycopg.connect(self.database_url, row_factory=dict_row) as connection:
            connection.execute("SET LOCAL search_path TO nickie")
            connection.execute(
                "SELECT set_config('app.current_tenant', %s, true)",
                (tenant_id,),
            )
            connection.execute(
                """
                INSERT INTO conversations (tenant_id, id, title)
                VALUES (%s, %s, %s)
                ON CONFLICT (tenant_id, id) DO UPDATE
                SET title = CASE
                    WHEN conversations.title = 'New chat' THEN EXCLUDED.title
                    ELSE conversations.title
                END,
                updated_at = now()
                """,
                (tenant_id, conversation_id, title),
            )
            connection.execute(
                """
                INSERT INTO messages (tenant_id, conversation_id, role, content)
                VALUES (%s, %s, 'user', %s), (%s, %s, 'assistant', %s)
                """,
                (tenant_id, conversation_id, user_message, tenant_id, conversation_id, assistant_message),
            )

    def list_conversations(self, tenant_id: str) -> list[dict[str, object]]:
        with psycopg.connect(self.database_url, row_factory=dict_row) as connection:
            connection.execute("SET LOCAL search_path TO nickie")
            connection.execute(
                "SELECT set_config('app.current_tenant', %s, true)",
                (tenant_id,),
            )
            rows = connection.execute(
                """
                SELECT id, title, updated_at
                FROM conversations
                ORDER BY updated_at DESC
                LIMIT 100
                """
            ).fetchall()
        return [
            {
                "id": row["id"],
                "title": row["title"],
                "updated_at": row["updated_at"].isoformat(),
            }
            for row in rows
        ]

    def get_conversation(self, tenant_id: str, conversation_id: str) -> dict[str, object] | None:
        with psycopg.connect(self.database_url, row_factory=dict_row) as connection:
            connection.execute("SET LOCAL search_path TO nickie")
            connection.execute(
                "SELECT set_config('app.current_tenant', %s, true)",
                (tenant_id,),
            )
            conversation = connection.execute(
                "SELECT id, title, updated_at FROM conversations WHERE id = %s",
                (conversation_id,),
            ).fetchone()
            if conversation is None:
                return None
            messages = connection.execute(
                """
                SELECT role, content, created_at
                FROM messages
                WHERE conversation_id = %s
                ORDER BY id
                """,
                (conversation_id,),
            ).fetchall()
        return {
            "id": conversation["id"],
            "title": conversation["title"],
            "updated_at": conversation["updated_at"].isoformat(),
            "messages": [
                {"role": message["role"], "content": message["content"]}
                for message in messages
            ],
        }
