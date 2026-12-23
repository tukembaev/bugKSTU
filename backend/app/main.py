from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.db import SessionLocal, create_tables, wait_for_db
from app.routes import router
from app.seed import seed_if_empty

CORS_ORIGIN_REGEX = (
    r"https://(unet|uadmin|uportal|dom|qr|abiturient|test)\.kstu\.kg"
    r"|https?://localhost(:\d+)?"
    r"|https?://127\.0\.0\.1(:\d+)?"
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    wait_for_db()
    create_tables()
    db = SessionLocal()
    try:
        seed_if_empty(db)
    finally:
        db.close()
    yield


app = FastAPI(title="bugKSTU", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(router, prefix="/bugs")


@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError):
    if request.url.path.endswith("/events"):
        return JSONResponse({"detail": "invalid"}, status_code=400)
    return JSONResponse({"detail": exc.errors()}, status_code=422)
