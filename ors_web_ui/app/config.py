"""Application configuration for the OpenRouteService Web UI."""

import os


class Settings:
    """Centralized settings loaded from environment variables with sensible defaults."""

    APP_TITLE: str = "ORS Studio — OpenRouteService API Tester"
    APP_VERSION: str = "1.0.0"
    DEFAULT_ORS_BASE_URL: str = os.getenv("ORS_BASE_URL", "http://127.0.0.1:8082/ors/v2")
    REQUEST_TIMEOUT_SECONDS: int = int(os.getenv("ORS_TIMEOUT", "60"))
    HOST: str = os.getenv("WEB_UI_HOST", "127.0.0.1")
    PORT: int = int(os.getenv("WEB_UI_PORT", "8007"))


settings = Settings()
