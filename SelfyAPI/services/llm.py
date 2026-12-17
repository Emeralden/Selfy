import asyncio
import logging

import google.genai as genai
from google.genai import types
from sqlmodel import Session

from SelfyAPI import database
from SelfyAPI.config import settings
from SelfyAPI.models.flavor_cache import FlavorCache

logger = logging.getLogger(__name__)
client = genai.Client(api_key=settings.gemini_api_key)
model_name = settings.selfy_gemini_model

# Hot in-process cache (0ms hit) backed persistently by Postgres FlavorCache table.
_FLAVOR_CACHE: dict[str, str] = {}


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
    """Instant RAM lookup with Postgres FlavorCache fallback."""
    if cache_key in _FLAVOR_CACHE:
        return _FLAVOR_CACHE[cache_key]
    try:
        row = session.get(FlavorCache, cache_key)
        if row and row.text:
            _FLAVOR_CACHE[cache_key] = row.text
            return row.text
    except Exception as exc:
        logger.debug("FlavorCache lookup failed for %s: %s", cache_key, exc)
    return None


async def generate_flavor(event_id: str, version: str, base: str, tone: str) -> str:
    prompt = (
        f"Rewrite this scenario event for a life simulation game. Make the tone {tone}. "
        f"Keep it crisp and under similar length of the original. Don't use em dash. "
        f"Original: {base} Return the text directly."
    )

    try:
        text = (await generate_text(prompt)).strip()
        if not text:
            return ""
        cache_key = f"event:{event_id}:{tone}:v{version}"
        _FLAVOR_CACHE[cache_key] = text
        try:
            with Session(database.engine) as s:
                s.merge(FlavorCache(cache_key=cache_key, text=text))
                s.commit()
        except Exception as db_exc:
            logger.warning("FlavorCache DB persist failed for %s: %s", cache_key, db_exc)
        return text
    except Exception as exc:
        logger.warning("generate_flavor failed for %s (%s): %s", event_id, tone, exc)
        return ""
