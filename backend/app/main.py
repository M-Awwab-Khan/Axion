import os

from core.database import Base, engine
from core.logger import logger
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from routers import (
    agent_router,
    canvas_router,
    chat_router,
    documents_router,
    item_router,
    upload_router,
    video_jobs_router,
    widget_router,
)

app = FastAPI(
    title="Axion API",
    version="1.0",
    description="Axion learning canvas backend",
    docs_url="/",
)

CORS_ORIGIN = os.getenv("CORS_ORIGIN", "http://localhost:3001")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[CORS_ORIGIN],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

Base.metadata.create_all(bind=engine)
logger.info("Database tables created.")

app.include_router(item_router)
app.include_router(canvas_router)
app.include_router(chat_router)
app.include_router(documents_router)
app.include_router(upload_router)
app.include_router(agent_router)
app.include_router(video_jobs_router)
app.include_router(widget_router)
logger.info("API routers registered.")


@app.get("/", include_in_schema=False)
def redirect_to_docs():
    return RedirectResponse(url="/docs")
