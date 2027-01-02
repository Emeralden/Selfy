import asyncio
import logging
from uuid import UUID

from sqlmodel import select

from ..models.event import LifeEvent
from .llm import generate_text

logger = logging.getLogger(__name__)

_SKIP_EMBED_PREFIXES: tuple[str, ...] = (
    "I am now ",
    "Received your annual salary",
    "Received your pension",
    "Parents gave you an annual allowance",
    "Collected ₹",
    "Paid ₹",
)

_HIGH_SIGNAL_EMBED_TONES: frozenset[str] = frozenset({
    "dramatic", "triumphant", "melancholic", "chaotic", "anxious",
})

_HIGH_SIGNAL_EMBED_KEYWORDS: tuple[str, ...] = (
    "achievement unlocked", "passed away", "married", "wedding", "divorced", "broke up",
    "graduated", "graduation", "expelled", "dropped out", "hired", "resigned", "retired",
    "promoted", "central jail", "prison", "arrested", "fugitive", "convicted", "baby",
    "grandchild", "sibling", "startup", "bankrupt", "elected", "prime minister",
    "chief minister", "visa", "emigrated", "jackpot", "nobel", "diagnosed", "critical illness",
    "born as", "gen ",
)


def should_embed_life_event(text: str, tone: str = "neutral") -> bool:
    """Return True only for narrative/milestone memories worth highlighting."""
    clean = (text or "").strip()
    if len(clean) < 16:
        return False
    if clean.startswith(_SKIP_EMBED_PREFIXES):
        return False
    if tone in _HIGH_SIGNAL_EMBED_TONES:
        return True
    low = clean.lower()
    return any(kw in low for kw in _HIGH_SIGNAL_EMBED_KEYWORDS)


def _eulogy_prompt(name: str, age: int, context: str) -> str:
    return f"""You are the epitaph writer at the funeral of {name}, who died at age {age}.
Write a brutal, honest, yet beautifully poetic 2-paragraph eulogy. Keep it short and concise.

LIFETIME MEMORIES: {context}

INSTRUCTIONS:
1. Weave their past memories into the speech. Call out their specific failures and successes.
2. If they lived a boring life, roast them for playing it too safe.
3. Output plain text. NO JSON.
"""


def select_milestone_memories(char_id: UUID, session, *, limit: int = 20) -> str:
    """Select key narrative milestones directly via SQL."""
    rows = session.exec(
        select(LifeEvent)
        .where(LifeEvent.char_id == char_id)
        .order_by(LifeEvent.age, LifeEvent.created_at)
    ).all()
    if not rows:
        return ""
    milestones = [f"Age {e.age}: {e.text}" for e in rows if should_embed_life_event(e.text, "neutral")]
    if not milestones:
        milestones = [f"Age {e.age}: {e.text}" for e in rows[-limit:]]
    elif len(milestones) > limit:
        half = limit // 2
        milestones = milestones[:half] + milestones[-(limit - half):]
    return "\n".join(milestones)


async def generate_eulogy_from_context(name: str, age: int, milestones: str) -> str:
    """Pool-free LLM eulogy generation with strict timeout and graceful fallback."""
    prompt = _eulogy_prompt(name, age, milestones or "They did literally nothing of note.")
    try:
        text = await asyncio.wait_for(generate_text(prompt), timeout=8.0)
        return (text or "").strip()
    except Exception as exc:
        logger.warning("Eulogy generation skipped for %s: %s", name, exc)
        return ""


async def generate_eulogy(char_id: UUID, name: str, age: int, session) -> str:
    context = select_milestone_memories(char_id, session, limit=20)
    return await generate_eulogy_from_context(name, age, context)
