"""Pydantic models for OpenRouteService Web UI (Model layer)."""

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class BaseOrsRequest(BaseModel):
    """Base request containing target ORS server URL."""

    base_url: Optional[str] = Field(
        default=None,
        description="Override default ORS v2 base URL (e.g. http://127.0.0.1:8082/ors/v2)",
    )


class DirectionsRequest(BaseOrsRequest):
    """Request model for /directions/{profile}."""

    profile: str = Field(default="driving-car")
    response_format: Literal["json", "geojson"] = Field(default="geojson")
    payload: Dict[str, Any] = Field(
        default_factory=lambda: {
            "coordinates": [[106.7009, 10.7769], [106.6817, 10.7626]],
            "radiuses": [2000, 2000],
            "instructions": True,
            "language": "en",
        }
    )


class MatrixRequest(BaseOrsRequest):
    """Request model for /matrix/{profile}."""

    profile: str = Field(default="driving-car")
    payload: Dict[str, Any] = Field(
        default_factory=lambda: {
            "locations": [
                [106.7009, 10.7769],
                [106.6817, 10.7626],
                [106.6952, 10.7884],
            ],
            "metrics": ["distance", "duration"],
            "units": "km",
        }
    )


class IsochronesRequest(BaseOrsRequest):
    """Request model for /isochrones/{profile}."""

    profile: str = Field(default="driving-car")
    payload: Dict[str, Any] = Field(
        default_factory=lambda: {
            "locations": [[106.7009, 10.7769]],
            "range": [300, 600, 900],
            "range_type": "time",
            "attributes": ["area", "reachfactor"],
        }
    )


class SnapRequest(BaseOrsRequest):
    """Request model for /snap/{profile}."""

    profile: str = Field(default="driving-car")
    response_format: Literal["json", "geojson"] = Field(default="json")
    payload: Dict[str, Any] = Field(
        default_factory=lambda: {
            "locations": [[106.7009, 10.7769], [106.6817, 10.7626]],
            "radius": 2000,
        }
    )


class RawProxyRequest(BaseOrsRequest):
    """Generic request model to test any ORS endpoint with custom HTTP method and payload."""

    method: Literal["GET", "POST"] = Field(default="GET")
    endpoint: str = Field(default="/health")
    payload: Optional[Dict[str, Any]] = Field(default=None)


class ApiTestResult(BaseModel):
    """Unified response envelope returned to the Frontend View/Controller."""

    ok: bool
    status_code: int
    elapsed_ms: float
    method: str
    url: str
    request_payload: Optional[Dict[str, Any]] = None
    response_data: Any = None
    error: Optional[str] = None


class GeocodeResultItem(BaseModel):
    """Single place search candidate returned by Nominatim geocoding."""

    display_name: str
    short_name: str
    lng: float
    lat: float
    place_type: str = "place"


class GeocodeResponse(BaseModel):
    """Response envelope for place search requests."""

    ok: bool
    results: List[GeocodeResultItem] = Field(default_factory=list)
    error: Optional[str] = None
