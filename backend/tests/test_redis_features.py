import asyncio
from unittest.mock import AsyncMock, patch
from types import SimpleNamespace
from redis.exceptions import RedisError
from app.services.cache import RedisCache
from app.services.rate_limit import check_rate_limit
from app.core.config import settings

def test_cache_hit_miss_and_fallback():
    async def run():
        cache = RedisCache()
        cache.client = AsyncMock()
        cache.client.get.side_effect = [None, '{"member_count": 2}', RedisError()]
        assert await cache.get("key") == (None, "MISS")
        await cache.set("key", {"member_count": 2})
        cache.client.set.assert_awaited_once()
        assert await cache.get("key") == ({"member_count": 2}, "HIT")
        assert await cache.get("key") == (None, "BYPASS")
    asyncio.run(run())

def test_invalidation_changes_generation():
    async def run():
        with patch.object(settings, "ENABLE_REDIS_CACHE", True):
            cache = RedisCache()
            cache.client = AsyncMock()
            await cache.invalidate_dashboard()
            first = cache.client.set.call_args.args[1]
            await cache.invalidate_dashboard()
            assert first != cache.client.set.call_args.args[1]
    asyncio.run(run())

def test_rate_limit_rejection():
    async def run():
        with patch.object(settings, "ENABLE_RATE_LIMIT", True), patch.object(settings, "RATE_LIMIT_AUTH_REQUESTS", 2):
            client = AsyncMock()
            client.eval.side_effect = [(1, 60), (2, 59), (3, 58), RedisError()]
            req = SimpleNamespace(url=SimpleNamespace(path="/api/v2/auth/login"), method="POST",
                client=SimpleNamespace(host="127.0.0.1"), app=SimpleNamespace(state=SimpleNamespace(cache=SimpleNamespace(client=client))))
            assert (await check_rate_limit(req))[0] is None
            assert (await check_rate_limit(req))[0] is None
            assert (await check_rate_limit(req))[0].status_code == 429
            assert (await check_rate_limit(req))[0].status_code == 503
    asyncio.run(run())
