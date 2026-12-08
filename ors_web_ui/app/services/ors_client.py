"""Service layer for communicating with OpenRouteService HTTP API."""

import time
from typing import Any, Dict, Optional
from urllib.parse import urlparse

import requests

from app.config import settings
from app.models.ors_models import ApiTestResult


class OrsClient:
    """HTTP client wrapper that proxies API requests to OpenRouteService."""

    def __init__(self, timeout: int = settings.REQUEST_TIMEOUT_SECONDS) -> None:
        self.timeout = timeout
        self.headers = {"Content-Type": "application/json", "Accept": "application/json, application/geo+json"}

    @staticmethod
    def normalize_base_url(base_url: Optional[str]) -> str:
        """Sanitize and validate the target ORS base URL."""
        raw = (base_url or settings.DEFAULT_ORS_BASE_URL).strip().rstrip("/")
        parsed = urlparse(raw)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise ValueError(f"Invalid ORS base URL: {raw!r}. Must start with http:// or https://")
        return raw

    @staticmethod
    def normalize_endpoint(endpoint: str) -> str:
        """Ensure endpoint begins with a single forward slash."""
        cleaned = endpoint.strip()
        if not cleaned.startswith("/"):
            cleaned = f"/{cleaned}"
        return cleaned

    def execute(
        self,
        method: str,
        endpoint: str,
        payload: Optional[Dict[str, Any]] = None,
        base_url: Optional[str] = None,
    ) -> ApiTestResult:
        """Execute an HTTP call to ORS and return a structured ApiTestResult."""
        try:
            resolved_base = self.normalize_base_url(base_url)
        except ValueError as exc:
            return ApiTestResult(
                ok=False,
                status_code=400,
                elapsed_ms=0.0,
                method=method,
                url=str(base_url or ""),
                request_payload=payload,
                response_data=None,
                error=str(exc),
            )

        resolved_endpoint = self.normalize_endpoint(endpoint)
        target_url = f"{resolved_base}{resolved_endpoint}"

        started = time.perf_counter()
        try:
            if method.upper() == "GET":
                response = requests.get(target_url, headers=self.headers, timeout=self.timeout)
            else:
                response = requests.post(
                    target_url,
                    headers=self.headers,
                    json=payload or {},
                    timeout=self.timeout,
                )
            elapsed_ms = round((time.perf_counter() - started) * 1000, 2)

            try:
                data: Any = response.json()
            except ValueError:
                data = {"raw_text": response.text}

            return ApiTestResult(
                ok=200 <= response.status_code < 400,
                status_code=response.status_code,
                elapsed_ms=elapsed_ms,
                method=method.upper(),
                url=target_url,
                request_payload=payload,
                response_data=data,
                error=None if response.ok else f"HTTP {response.status_code}",
            )
        except requests.RequestException as exc:
            elapsed_ms = round((time.perf_counter() - started) * 1000, 2)
            return ApiTestResult(
                ok=False,
                status_code=502,
                elapsed_ms=elapsed_ms,
                method=method.upper(),
                url=target_url,
                request_payload=payload,
                response_data=None,
                error=f"Cannot connect to ORS server: {exc}",
            )


ors_client = OrsClient()
