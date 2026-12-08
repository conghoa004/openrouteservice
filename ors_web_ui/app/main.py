"""FastAPI application entry point and static/router wiring."""

from pathlib import Path
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.controllers.api_controller import router as api_router
from app.controllers.web_controller import router as web_router

STATIC_DIR = Path(__file__).resolve().parent / "views" / "static"


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    application = FastAPI(
        title=settings.APP_TITLE,
        version=settings.APP_VERSION,
    )
    application.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
    application.include_router(web_router)
    application.include_router(api_router)
    return application


app = create_app()
