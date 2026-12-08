"""Geocoding service backed by OpenStreetMap Nominatim for map place search."""

import requests

from app.models.ors_models import GeocodeResponse, GeocodeResultItem


class GeocodeService:
    """Queries OpenStreetMap Nominatim to resolve place names into [lng, lat] coordinates."""

    NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"

    def __init__(self, timeout: int = 10) -> None:
        self.timeout = timeout
        self.headers = {
            "User-Agent": "ORS-Studio-WebUI/1.0 (local-dev)",
        }

    def search(self, query: str, lang: str = "en", limit: int = 6) -> GeocodeResponse:
        """Search places matching `query` and return normalized GeocodeResponse."""
        cleaned = query.strip()
        if len(cleaned) < 2:
            return GeocodeResponse(ok=True, results=[])

        params = {
            "q": cleaned,
            "format": "jsonv2",
            "limit": max(1, min(limit, 10)),
            "addressdetails": 1,
            "accept-language": "vi,en" if lang == "vi" else "en,vi",
        }
        try:
            response = requests.get(
                self.NOMINATIM_URL,
                params=params,
                headers=self.headers,
                timeout=self.timeout,
            )
            response.raise_for_status()
            raw_items = response.json()
            results = []
            for item in raw_items:
                display_name = item.get("display_name", "")
                short_name = item.get("name") or display_name.split(",")[0].strip()
                results.append(
                    GeocodeResultItem(
                        display_name=display_name,
                        short_name=short_name,
                        lng=round(float(item["lon"]), 6),
                        lat=round(float(item["lat"]), 6),
                        place_type=item.get("type") or item.get("class") or "place",
                    )
                )
            return GeocodeResponse(ok=True, results=results)
        except (requests.RequestException, ValueError, KeyError) as exc:
            return GeocodeResponse(ok=False, results=[], error=str(exc))


geocode_service = GeocodeService()
