"""Web Controller responsible for rendering HTML views."""

from pathlib import Path
from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse
from fastapi.templating import Jinja2Templates

from app.config import settings

TEMPLATES_DIR = Path(__file__).resolve().parent.parent / "views" / "templates"
templates = Jinja2Templates(directory=str(TEMPLATES_DIR))

router = APIRouter(tags=["Web Views"])


@router.get("/", response_class=HTMLResponse)
async def index(request: Request) -> HTMLResponse:
    """Render the main ORS Studio MVC Web UI."""
    return templates.TemplateResponse(
        request=request,
        name="index.html",
        context={
            "app_title": settings.APP_TITLE,
            "default_base_url": settings.DEFAULT_ORS_BASE_URL,
            "app_version": settings.APP_VERSION,
        },
    )
