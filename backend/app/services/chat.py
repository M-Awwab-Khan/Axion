import uuid

from fastapi import HTTPException
from models.canvas import Canvas
from models.chat_session import ChatMessage, ChatSession
from schemas.chat import ChatMessageCreate, ChatSessionCreate, ChatSessionPatch
from sqlalchemy.orm import Session


class ChatService:
    def __init__(self, db: Session):
        self.db = db

    def _canvas(self, canvas_id: uuid.UUID, user_id: str) -> Canvas:
        canvas = self.db.query(Canvas).filter_by(id=canvas_id, user_id=user_id).first()
        if not canvas:
            raise HTTPException(status_code=404, detail="Canvas not found")
        return canvas

    def _session(self, session_id: uuid.UUID, user_id: str) -> ChatSession:
        session = self.db.query(ChatSession).filter_by(id=session_id, user_id=user_id).first()
        if not session:
            raise HTTPException(status_code=404, detail="Chat session not found")
        return session

    def list_sessions(self, canvas_id: uuid.UUID, user_id: str) -> list[ChatSession]:
        self._canvas(canvas_id, user_id)
        return (
            self.db.query(ChatSession)
            .filter_by(canvas_id=canvas_id, user_id=user_id)
            .order_by(ChatSession.updated_at.desc())
            .all()
        )

    def create_session(
        self, canvas_id: uuid.UUID, body: ChatSessionCreate, user_id: str
    ) -> ChatSession:
        self._canvas(canvas_id, user_id)
        session = ChatSession(canvas_id=canvas_id, user_id=user_id, title=body.title)
        self.db.add(session)
        self.db.commit()
        self.db.refresh(session)
        return session

    def patch_session(
        self, session_id: uuid.UUID, body: ChatSessionPatch, user_id: str
    ) -> ChatSession:
        session = self._session(session_id, user_id)
        session.title = body.title
        self.db.commit()
        self.db.refresh(session)
        return session

    def delete_session(self, session_id: uuid.UUID, user_id: str) -> None:
        self.db.delete(self._session(session_id, user_id))
        self.db.commit()

    def list_messages(self, session_id: uuid.UUID, user_id: str, limit: int) -> list[ChatMessage]:
        self._session(session_id, user_id)
        return list(
            reversed(
                self.db.query(ChatMessage)
                .filter_by(session_id=session_id)
                .order_by(ChatMessage.created_at.desc())
                .limit(limit)
                .all()
            )
        )

    def create_message(
        self, session_id: uuid.UUID, body: ChatMessageCreate, user_id: str
    ) -> ChatMessage:
        session = self._session(session_id, user_id)
        message = ChatMessage(
            session_id=session.id,
            role=body.role,
            content=body.content,
            follow_ups=body.follow_ups,
            citations=[c.model_dump() for c in body.citations] if body.citations else None,
        )
        self.db.add(message)
        self.db.commit()
        self.db.refresh(message)
        return message
