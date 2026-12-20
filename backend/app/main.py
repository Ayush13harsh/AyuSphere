from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pymongo.errors import PyMongoError
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from app.api import auth, contacts, profile, sos, hospitals, symptoms, chatbot
from app.core.config import settings
from app.core.limiter import limiter
from app.db.mongodb import StorageUnavailable, db


# HTTP clients log complete request URLs at INFO, including directory coordinates and provider keys.
for lib in ("httpx", "httpcore", "pymongo"):
    logging.getLogger(lib).setLevel(logging.WARNING)
# Uvicorn access logs contain the raw directory query string.
logging.getLogger("uvicorn.access").disabled = True


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Start even while storage is down, so the service can report it and recover by itself.
    await db.ensure()
    try:
        yield
    finally:
        await db.disconnect()


# The interactive API docs list every route; keep them to local development.
_docs = settings.ENVIRONMENT in {"development", "test"}
app = FastAPI(title="AyuSphere API", version="3.0.0", lifespan=lifespan,
              docs_url="/docs" if _docs else None, redoc_url=None, openapi_url="/openapi.json" if _docs else None)
app.state.limiter = limiter
app.add_middleware(SlowAPIMiddleware)
origins = ["https://ayu-sphere-jade.vercel.app", "https://ayusphere.vercel.app"]
if settings.ENVIRONMENT in {"test", "development"}:
    origins.extend(["http://localhost:3000", "http://127.0.0.1:3000"])
origins.extend(origin.strip() for origin in settings.CORS_ORIGINS.split(",") if origin.strip().startswith("https://"))
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST", "PUT", "DELETE"], allow_headers=["Authorization", "Content-Type"])


@app.middleware("http")
async def prevent_caching_private_data(request: Request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RateLimitExceeded)
async def too_many_requests(request, exc):
    return JSONResponse({"detail": "Too many requests. Please try again later."}, status_code=429)


@app.exception_handler(RequestValidationError)
async def invalid_request(request, exc):
    # FastAPI's default validation details include the submitted input, potentially a password or health history.
    return JSONResponse({"detail": [{"loc": e["loc"], "msg": e["msg"]} for e in exc.errors()]}, status_code=422)


@app.exception_handler(PyMongoError)
@app.exception_handler(StorageUnavailable)
async def unavailable_database(request, exc):
    return JSONResponse({"detail": "Storage is temporarily unavailable. Please try again shortly."},
                        status_code=503, headers={"Retry-After": "30"})


@app.middleware("http")
async def reconnect_storage(request: Request, call_next):
    if not db.ready and request.url.path.startswith("/api/"):
        await db.ensure()
    return await call_next(request)


app.include_router(auth.router, prefix="/api/v1/auth", tags=["Accounts"])
app.include_router(contacts.router, prefix="/api/v1/contacts", tags=["Contacts"])
app.include_router(profile.router, prefix="/api/v1/profile", tags=["Profile"])
app.include_router(sos.router, prefix="/api/v1/sos", tags=["Contact alerts"])
app.include_router(symptoms.router, prefix="/api/v1/symptoms", tags=["Symptom navigation"])
app.include_router(chatbot.router, prefix="/api/v1/chatbot", tags=["Health chat"])
app.include_router(hospitals.router, prefix="/api/v1", tags=["Directory"])


@app.get("/")
async def root():
    return {"service": "AyuSphere", "version": app.version}


@app.get("/health")
async def health():
    if not await db.ensure():
        return JSONResponse({"status": "degraded", "storage": "unavailable", "version": app.version},
                            status_code=503, headers={"Cache-Control": "no-store"})
    await db.db.command("ping")
    return {"status": "healthy", "storage": "mongodb", "version": app.version, "care_tools": "private-v1"}
