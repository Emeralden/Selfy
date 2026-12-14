import asyncio
import logging
import google.genai as genai
from google.genai import types

from ..config import settings
from SelfyAPI.dependencies import RedisDep

logger = logging.getLogger(__name__)
client = genai.Client(api_key=settings.gemini_api_key)
model_name = settings.selfy_gemini_model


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


async def generate_flavor(event_id: str, version: str, base: str, tone: str, redis: RedisDep):
    prompt = f"Rewrite this scenario event for a life simulation game. Make the tone {tone}. Keep it crisp and under similar length of the original. Don't use em dash. Original: {base} Return the text directly."

    try:
        text = (await generate_text(prompt)).strip()
        if not text:
            return ""
        cache_key = f"event:{event_id}:{tone}:v{version}"
        await redis.set(cache_key, text)
        return text
    except Exception as exc:
        logger.warning("generate_flavor failed for %s (%s): %s", event_id, tone, exc)
        return ""