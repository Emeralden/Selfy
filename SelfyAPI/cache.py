from .config import settings

# Support both standard TCP Redis (Railway/local) and Upstash HTTP Redis.
if settings.redis_url.startswith(("redis://", "rediss://")):
    from redis.asyncio import from_url

    redis_client = from_url(settings.redis_url, decode_responses=True)
else:
    from upstash_redis.asyncio import Redis

    redis_client = Redis(
        url=settings.redis_url,
        token=settings.redis_token,
    )

async def get_redis():
    yield redis_client