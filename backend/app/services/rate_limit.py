import hashlib
from redis.exceptions import RedisError
from starlette.responses import JSONResponse
from app.core.config import settings

# Atomic counter and expiry; window starts with first request.
SCRIPT = """
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return {n, redis.call('TTL', KEYS[1])}
"""

async def check_rate_limit(request):
    path = request.url.path
    if not settings.ENABLE_RATE_LIMIT or not path.startswith("/api/v2/") or request.method == "OPTIONS":
        return None, {}
    auth = request.method == "POST" and path.rstrip("/") in {
        "/api/v2/auth/login", "/api/v2/auth/register-from-invitation", "/api/v2/auth/refresh"}
    limit = max(1, settings.RATE_LIMIT_AUTH_REQUESTS if auth else settings.RATE_LIMIT_REQUESTS)
    window = max(1, settings.RATE_LIMIT_WINDOW_SECONDS)
    ip = request.client.host if request.client else "unknown"
    identity = hashlib.sha256(ip.encode()).hexdigest()
    key = f"nexus:rate:{'auth' if auth else 'general'}:{identity}"
    client = request.app.state.cache.client
    try:
        if client is None:
            raise RedisError("Redis unavailable")
        count, ttl = await client.eval(SCRIPT, 1, key, window)
    except (RedisError, OSError):
        return JSONResponse({"detail": "Rate limiter unavailable"}, status_code=503), {}
    headers = {"X-RateLimit-Limit": str(limit), "X-RateLimit-Remaining": str(max(0, limit-count))}
    if count > limit:
        headers["Retry-After"] = str(max(1, ttl))
        return JSONResponse({"detail": "Too many requests"}, status_code=429, headers=headers), headers
    return None, headers
