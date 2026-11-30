import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.router import api_router
from app.core.config import settings
from app.api.v2.router import api_router as v2_router
from app.messaging.broker import Broker
from app.services.cache import RedisCache
from app.services.rate_limit import check_rate_limit
from fastapi import Request
from app.db.session import engine, get_db
from app.models import Membership, Organization, Team, User  # noqa: F401

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.rabbitmq = Broker()
    app.state.cache = RedisCache()
    try:
        yield
    finally:
        await app.state.cache.close()
        await app.state.rabbitmq.close()
        await engine.dispose()


app = FastAPI(title=settings.APP_NAME, version=settings.APP_VERSION, description="Nexus User and Workspace Management Platform", lifespan=lifespan)
@app.middleware("http")
async def redis_features(request: Request, call_next):
    blocked, headers = await check_rate_limit(request)
    if blocked is not None:
        return blocked
    response = await call_next(request)
    if request.method in {"POST", "PUT", "PATCH", "DELETE"} and 200 <= response.status_code < 300:
        # Both API versions share the database. Conservative global invalidation.
        path = request.url.path
        if path.startswith((settings.API_V1_PREFIX + "/", "/api/v2/")) and not path.rstrip("/").endswith(("/auth/login", "/auth/refresh", "/auth/logout", "/auth/me")):
            await request.app.state.cache.invalidate_dashboard()
    response.headers.update(headers)
    return response

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_ORIGIN],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Cache", "X-RateLimit-Limit", "X-RateLimit-Remaining", "Retry-After"],
)
app.include_router(api_router, prefix=settings.API_V1_PREFIX)
if settings.ENABLE_API_V2:
    app.include_router(v2_router, prefix="/api/v2")


@app.get("/", tags=["Health"])
async def root():
    return {"application": "Nexus", "message": "Welcome to Nexus API", "status": "running"}


@app.get("/health", tags=["Health"])
async def health():
    return {"status": "healthy", "database": "not_checked"}


@app.get("/health/database", tags=["Health"])
async def database_health(db: AsyncSession = Depends(get_db)):
    try:
        result = await db.execute(text("SELECT 1"))
        return {"status": "healthy", "database": "connected", "test_query": result.scalar_one()}
    except Exception as exc:
        logger.exception("Database health check failed")
        raise HTTPException(status_code=503, detail="Database connection failed. Check the server logs and database configuration.") from exc
