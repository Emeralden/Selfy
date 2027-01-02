import asyncio
from collections import OrderedDict
import logging
import random

import google.genai as genai
from fastapi import BackgroundTasks
from google.genai import types
from sqlmodel import Session, select

from SelfyAPI import database
from SelfyAPI.config import settings
from SelfyAPI.models.flavor_cache import FlavorCache

logger = logging.getLogger(__name__)
client = genai.Client(api_key=settings.gemini_api_key)
model_name = settings.selfy_gemini_model

# Rotating variant slots per (event_id, tone); v1.0 preserves all existing cached rows.
FLAVOR_VARIANTS: tuple[str, ...] = ("1.0", "2.0", "3.0")
MAX_FLAVOR_CACHE_ENTRIES: int = 2048

# Bounded in-process LRU cache (0ms hit) backed persistently by Postgres FlavorCache table.
_FLAVOR_CACHE: OrderedDict[str, str] = OrderedDict()
_FLAVOR_PRELOADED: bool = False
_FLAVOR_CACHE_COMPLETE: bool = False
_INFLIGHT_FLAVORS: set[str] = set()


def _cache_put(cache_key: str, text: str) -> None:
    """Insert or refresh an entry in the bounded RAM LRU cache."""
    global _FLAVOR_CACHE_COMPLETE
    _FLAVOR_CACHE[cache_key] = text
    _FLAVOR_CACHE.move_to_end(cache_key)
    while len(_FLAVOR_CACHE) > MAX_FLAVOR_CACHE_ENTRIES:
        _FLAVOR_CACHE.popitem(last=False)
        _FLAVOR_CACHE_COMPLETE = False


def preload_flavor_cache() -> int:
    """Warm bounded _FLAVOR_CACHE once on startup so requests never hit Postgres per popup."""
    global _FLAVOR_PRELOADED, _FLAVOR_CACHE_COMPLETE
    try:
        with Session(database.engine) as s:
            rows = s.exec(select(FlavorCache).limit(MAX_FLAVOR_CACHE_ENTRIES + 1)).all()
            complete = len(rows) <= MAX_FLAVOR_CACHE_ENTRIES
            _FLAVOR_CACHE.clear()
            for row in rows[:MAX_FLAVOR_CACHE_ENTRIES]:
                if row.text:
                    _FLAVOR_CACHE[row.cache_key] = row.text
        _FLAVOR_PRELOADED = True
        _FLAVOR_CACHE_COMPLETE = complete
        return len(_FLAVOR_CACHE)
    except Exception as exc:
        logger.warning("FlavorCache preload failed (falling back to lazy DB lookup): %s", exc)
        return 0


async def generate_text(
    prompt: str,
    config: types.GenerateContentConfig | None = None,
) -> str:
    """Run Gemini text generation in the threadpool off the event loop."""
    loop = asyncio.get_running_loop()
    response = await loop.run_in_executor(
        None,
        lambda: client.models.generate_content(
            model=model_name,
            contents=prompt,
            config=config,
        ),
    )
    return response.text or ""


def get_cached_flavor(cache_key: str, session: Session) -> str | None:
    """Instant 0ms RAM LRU lookup (falls back to Postgres if cache wasn't preloaded or evicted)."""
    hit = _FLAVOR_CACHE.get(cache_key)
    if hit is not None:
        _FLAVOR_CACHE.move_to_end(cache_key)
        return hit
    if _FLAVOR_PRELOADED and _FLAVOR_CACHE_COMPLETE:
        return None
    try:
        row = session.get(FlavorCache, cache_key)
        if row and row.text:
            _cache_put(cache_key, row.text)
            return row.text
    except Exception as exc:
        logger.debug("FlavorCache lookup failed for %s: %s", cache_key, exc)
    return None


def resolve_flavor(
    event_id: str,
    base: str,
    tone: str,
    session: Session,
    bg_tasks: BackgroundTasks,
    generator=None,
) -> str:
    """Return a cached variant (0ms) and opportunistically warm the next missing slot in background."""
    hits: list[str] = []
    missing: list[str] = []
    for ver in FLAVOR_VARIANTS:
        key = f"event:{event_id}:{tone}:v{ver}"
        cached = get_cached_flavor(key, session)
        if cached:
            hits.append(cached)
        else:
            missing.append(ver)

    if missing:
        next_ver = missing[0]
        next_key = f"event:{event_id}:{tone}:v{next_ver}"
        if next_key not in _INFLIGHT_FLAVORS:
            _INFLIGHT_FLAVORS.add(next_key)
            bg_tasks.add_task(generator or generate_flavor, event_id, next_ver, base, tone, tuple(hits))

    return random.choice(hits) if hits else base


async def generate_flavor(
    event_id: str,
    version: str,
    base: str,
    tone: str,
    avoid: tuple[str, ...] = (),
) -> str:
    cache_key = f"event:{event_id}:{tone}:v{version}"
    avoid_clause = ""
    if avoid:
        joined = " | ".join(avoid)
        avoid_clause = f" Use a fresh angle and wording clearly different from: {joined}."
    prompt = (
        f"Rewrite this scenario event for a life simulation game. Make the tone {tone}. "
        f"Preserve every stated fact, identity, cause, and outcome. Do not invent details or change relationships. "
        f"Keep it crisp and under similar length of the original. Don't use em dash."
        f"{avoid_clause} "
        f"Original: {base} Return the text directly."
    )

    try:
        text = (await generate_text(prompt)).strip()
        if not text:
            return ""
        _cache_put(cache_key, text)
        try:
            from sqlalchemy.exc import IntegrityError
            with Session(database.engine) as s:
                s.merge(FlavorCache(cache_key=cache_key, text=text))
                try:
                    s.commit()
                except IntegrityError:
                    # Another worker won the race for this cache_key — safe to ignore
                    s.rollback()
        except Exception as db_exc:
            logger.warning("FlavorCache DB persist failed for %s: %s", cache_key, db_exc)
        return text
    except Exception as exc:
        logger.warning("generate_flavor failed for %s (%s): %s", event_id, tone, exc)
        return ""
    finally:
        _INFLIGHT_FLAVORS.discard(cache_key)
