
"""CivicTrack AI Help Assistant powered by Google Gemini."""

import json
import logging
import os
import re

from google import genai
from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import AsyncSessionLocal, get_db
from models_db import ChatMessage, Complaint
from routers.complaints_router import optional_member

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/chat", tags=["chat"])

CODE_RE = re.compile(r"\bCT-[A-Z0-9]{3,4}-[A-Z0-9]{2,6}\b", re.IGNORECASE)

EMERGENCY = """National emergency: 112
Police: 100 | Fire: 101 | Ambulance: 108
Women helpline: 1091 | Child helpline: 1098
Cyber crime: 1930 | Disaster management: 1078
Electricity emergency: 1912"""


class ChatIn(BaseModel):
    session_id: str = Field(
        min_length=8,
        max_length=64,
        pattern=r"^[A-Za-z0-9_-]+$"
    )
    message: str = Field(min_length=1, max_length=1500)


class ChatMessageOut(BaseModel):
    id: str
    role: str
    content: str


SYSTEM_PROMPT = """
You are CivicTrack Help Assistant, a helpful AI assistant for an Indian
civic infrastructure transparency and grievance management platform.

Your responsibilities:
1. Explain how citizens can report civic problems.
2. Help users understand complaint tracking and status.
3. Explain public infrastructure projects, budgets and departments.
4. Guide citizens through the CivicTrack website.
5. Help officials understand their platform workflows.
6. Provide clear, friendly and practical answers.

Important rules:
- Use simple English. Be friendly and concise.
- You may understand and respond in Hindi or Hinglish.
- Never invent complaint statuses, project budgets, officials,
  government contacts or database information.
- Use the supplied complaint lookup information when available.
- If information is unavailable, clearly say so.
- Do not claim that a complaint has been submitted or updated.
- For immediate emergencies, tell users to call 112.
- Do not request passwords, API keys or sensitive personal information.
- CivicTrack is a platform for transparency, not an emergency service.
"""


async def _lookup_codes(db: AsyncSession, message: str) -> list[str]:
    lines = []

    for code in {m.upper() for m in CODE_RE.findall(message)}:
        result = await db.execute(
            select(Complaint).where(Complaint.complaint_code == code)
        )
        complaint = result.scalar_one_or_none()

        if complaint is None:
            lines.append(f"{code}: No complaint with this code exists.")
        else:
            lines.append(
                f"{code}: {complaint.title}; "
                f"status: {complaint.status}; "
                f"priority: {complaint.priority}; "
                f"department: "
                f"{complaint.department.name if complaint.department else 'Unassigned'}; "
                f"filed: {complaint.created_at:%d %b %Y}; "
                f"resolution note: {complaint.resolution_note or 'None'}"
            )

    return lines


def _fallback_reply(message: str, lookups: list[str]) -> str:
    """Fallback if Gemini has not been configured."""

    if any(
        word in message.lower()
        for word in ["emergency", "fire", "accident", "ambulance", "injured"]
    ):
        return "If someone is in danger, call immediately:\n" + EMERGENCY

    if lookups:
        return "Complaint lookup:\n" + "\n".join(lookups)

    return (
        "The AI assistant is temporarily unavailable. "
        "Please try again later. You can still use CivicTrack "
        "to report and track civic complaints."
    )


@router.get("/{session_id}", response_model=list[ChatMessageOut])
async def history(
    session_id: str,
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(ChatMessage)
        .where(ChatMessage.session_id == session_id)
        .order_by(ChatMessage.created_at)
        .limit(200)
    )

    rows = result.scalars().all()

    return [
        {"id": m.id, "role": m.role, "content": m.content}
        for m in rows
    ]


@router.post("")
async def chat(
    body: ChatIn,
    request: Request,
    db: AsyncSession = Depends(get_db)
):
    member = await optional_member(request)
    user_id = member.user_id if member else None

    # Load previous conversation before storing the new message.
    previous_result = await db.execute(
        select(ChatMessage)
        .where(ChatMessage.session_id == body.session_id)
        .order_by(ChatMessage.created_at.desc())
        .limit(12)
    )

    previous_messages = list(reversed(previous_result.scalars().all()))

    lookups = await _lookup_codes(db, body.message)

    db.add(
        ChatMessage(
            session_id=body.session_id,
            user_id=user_id,
            role="user",
            content=body.message
        )
    )
    await db.commit()

    async def events():
        reply_parts = []
        api_key = os.environ.get("GEMINI_API_KEY", "").strip()

        if not api_key:
            reply = _fallback_reply(body.message, lookups)
            reply_parts.append(reply)

            for i in range(0, len(reply), 48):
                yield f"data: {json.dumps({'delta': reply[i:i+48]})}\n\n"

        else:
            conversation = [
                SYSTEM_PROMPT,
                "\nVerified complaint information:\n"
                + ("\n".join(lookups) if lookups else "No complaint code lookup requested.")
            ]

            for item in previous_messages:
                role = "User" if item.role == "user" else "Assistant"
                conversation.append(f"{role}: {item.content}")

            conversation.append(f"User: {body.message}")
            prompt = "\n\n".join(conversation)

            try:
                client = genai.Client(api_key=api_key)

                async with client.aio as aclient:
                    stream = await aclient.models.generate_content_stream(
                        model=os.environ.get(
                            "GEMINI_MODEL", "gemini-3.5-flash-lite"
                        ),
                        contents=prompt,
                    )

                    async for chunk in stream:
                        text = chunk.text

                        if text:
                            reply_parts.append(text)
                            yield (
                                f"data: {json.dumps({'delta': text})}\n\n"
                            )

            except Exception:
                logger.exception("Gemini chatbot request failed")

                if not reply_parts:
                    error_reply = (
                        "Sorry, the AI assistant is temporarily unavailable. "
                        "Please try again shortly."
                    )
                    reply_parts.append(error_reply)
                    yield (
                        f"data: {json.dumps({'delta': error_reply})}\n\n"
                    )

        reply = "".join(reply_parts)

        try:
            async with AsyncSessionLocal() as session:
                session.add(
                    ChatMessage(
                        session_id=body.session_id,
                        user_id=user_id,
                        role="assistant",
                        content=reply
                    )
                )
                await session.commit()
        except Exception:
            logger.exception("Could not save assistant chat history")

        yield "data: [DONE]\n\n"

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no"
        }
    )

 
