from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from psycopg import IntegrityError
from .config import ORIGINS
from .db import pool, transaction
from .auth import router as auth_router
from .workflows import router as workflow_router
from .views import router as views_router
from .learner import router as learner_router
from .assessments import router as assessment_router


@asynccontextmanager
async def lifespan(app):
    if pool.closed:
        pool.open()
    stop = None
    thread = None
    import os
    if not os.getenv("VERCEL"):
        from threading import Event, Thread
        from .ai_guidance import worker
        stop = Event()
        thread = Thread(target=worker, args=(stop,), daemon=True, name="guidance-recovery")
        thread.start()
    try:
        yield
    finally:
        if stop and thread:
            stop.set()
            thread.join(timeout=2)
        if not os.getenv("VERCEL"):
            pool.close()


app = FastAPI(title="CELTM V2", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ORIGINS,
    allow_origin_regex=r"https://.*(\.vercel\.app|\.celtm\.com)$",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


@app.middleware("http")
async def origin_guard(request: Request, call_next):
    # Browser writes (including login) must originate from the approved frontend.
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        origin = request.headers.get("origin")
        has_bearer = request.headers.get("authorization", "").startswith("Bearer ")
        has_seb_ticket = bool(request.headers.get("x-seb-ticket") or request.query_params.get("seb_ticket"))
        is_trusted = False
        if origin:
            if origin in ORIGINS or origin.endswith(".vercel.app") or origin.endswith(".celtm.com"):
                is_trusted = True
        elif not origin:
            # Same-origin serverless proxy or direct script
            is_trusted = True

        if not is_trusted and not has_bearer and not has_seb_ticket:
            return JSONResponse(
                {"detail": "Untrusted request origin."}, status_code=403
            )
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(IntegrityError)
async def integrity_error(request, exc):
    return JSONResponse(
        {
            "detail": "This record conflicts with existing data or has an invalid relationship."
        },
        status_code=409,
    )


@app.get("/api/health")
def health():
    with transaction() as c:
        migrations = c.execute(
            "SELECT name FROM schema_migrations ORDER BY name"
        ).fetchall()
    return {
        "status": "ok",
        "database": "connected",
        "migrations": [r["name"] for r in migrations],
    }


app.include_router(auth_router)
app.include_router(workflow_router)
app.include_router(views_router)

app.include_router(learner_router)
app.include_router(assessment_router)

from .staff_portal import router as staff_portal_router

app.include_router(staff_portal_router)

from .platform import router as platform_router
app.include_router(platform_router)

from .ai_guidance import router as ai_router
app.include_router(ai_router)

from .seb import router as seb_router
app.include_router(seb_router)

from .abl import router as abl_router
app.include_router(abl_router)
