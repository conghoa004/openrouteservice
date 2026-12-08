"""API Controller handling ORS proxy requests and presets."""

from typing import Optional
from fastapi import APIRouter, Query
from fastapi.concurrency import run_in_threadpool

from app.models.ors_models import (
    ApiTestResult,
    DirectionsRequest,
    GeocodeResponse,
    IsochronesRequest,
    MatrixRequest,
    RawProxyRequest,
    SnapRequest,
)
from app.services.geocode_service import geocode_service
from app.services.ors_client import ors_client

router = APIRouter(prefix="/api", tags=["ORS API Proxy"])


@router.get("/health", response_model=ApiTestResult)
async def check_health(base_url: Optional[str] = Query(default=None)) -> ApiTestResult:
    """Proxy GET /health to check if ORS engine is ready."""
    return await run_in_threadpool(ors_client.execute, "GET", "/health", None, base_url)


@router.get("/status", response_model=ApiTestResult)
async def check_status(base_url: Optional[str] = Query(default=None)) -> ApiTestResult:
    """Proxy GET /status to inspect enabled profiles and engine metadata."""
    return await run_in_threadpool(ors_client.execute, "GET", "/status", None, base_url)


@router.post("/directions", response_model=ApiTestResult)
async def test_directions(req: DirectionsRequest) -> ApiTestResult:
    """Proxy POST /directions/{profile}[/geojson]."""
    suffix = "/geojson" if req.response_format == "geojson" else ""
    endpoint = f"/directions/{req.profile}{suffix}"
    return await run_in_threadpool(ors_client.execute, "POST", endpoint, req.payload, req.base_url)


@router.post("/matrix", response_model=ApiTestResult)
async def test_matrix(req: MatrixRequest) -> ApiTestResult:
    """Proxy POST /matrix/{profile}."""
    endpoint = f"/matrix/{req.profile}"
    return await run_in_threadpool(ors_client.execute, "POST", endpoint, req.payload, req.base_url)


@router.post("/isochrones", response_model=ApiTestResult)
async def test_isochrones(req: IsochronesRequest) -> ApiTestResult:
    """Proxy POST /isochrones/{profile}."""
    endpoint = f"/isochrones/{req.profile}"
    return await run_in_threadpool(ors_client.execute, "POST", endpoint, req.payload, req.base_url)


@router.post("/snap", response_model=ApiTestResult)
async def test_snap(req: SnapRequest) -> ApiTestResult:
    """Proxy POST /snap/{profile}[/geojson]."""
    suffix = "/geojson" if req.response_format == "geojson" else ""
    endpoint = f"/snap/{req.profile}{suffix}"
    return await run_in_threadpool(ors_client.execute, "POST", endpoint, req.payload, req.base_url)


@router.post("/raw", response_model=ApiTestResult)
async def test_raw(req: RawProxyRequest) -> ApiTestResult:
    """Proxy any custom GET/POST request against ORS."""
    return await run_in_threadpool(
        ors_client.execute,
        req.method,
        req.endpoint,
        req.payload,
        req.base_url,
    )


@router.get("/geocode", response_model=GeocodeResponse)
async def search_places(
    q: str = Query(..., min_length=2, description="Place name or address query"),
    lang: str = Query(default="en", description="Preferred result language"),
) -> GeocodeResponse:
    """Search places via OpenStreetMap Nominatim."""
    return await run_in_threadpool(geocode_service.search, q, lang)


@router.get("/presets")
async def get_presets():
    """Return built-in Vietnam / Ho Chi Minh City & Hanoi sample presets matching test_ors.py."""
    return {
        "presets": [
            {
                "id": "hcm-center",
                "name": "HCMC: District 1 -> District 3 (test_ors.py)",
                "description": "Sample coordinates from test_ors.py (Ben Thanh -> Cao Thang)",
                "tab": "directions",
                "profile": "driving-car",
                "points": [
                    {"lng": 106.7009, "lat": 10.7769, "label": "Start (District 1)"},
                    {"lng": 106.6817, "lat": 10.7626, "label": "End (District 3)"},
                ],
                "options": {"radiuses": [2000, 2000]},
            },
            {
                "id": "hcm-multi",
                "name": "HCMC: Multi-stop Route (3 points)",
                "description": "Notre Dame Cathedral -> Ben Thanh Market -> Landmark 81",
                "tab": "directions",
                "profile": "driving-car",
                "points": [
                    {"lng": 106.6990, "lat": 10.7798, "label": "Notre Dame Cathedral"},
                    {"lng": 106.6980, "lat": 10.7725, "label": "Ben Thanh Market"},
                    {"lng": 106.7218, "lat": 10.7950, "label": "Landmark 81"},
                ],
                "options": {"radiuses": [2000, 2000, 2000]},
            },
            {
                "id": "hcm-matrix",
                "name": "HCMC: 3x3 Distance & Duration Matrix",
                "description": "Compute distance and duration matrix across 3 central locations",
                "tab": "matrix",
                "profile": "driving-car",
                "points": [
                    {"lng": 106.7009, "lat": 10.7769, "label": "Point A"},
                    {"lng": 106.6817, "lat": 10.7626, "label": "Point B"},
                    {"lng": 106.7218, "lat": 10.7950, "label": "Point C"},
                ],
            },
            {
                "id": "hcm-isochrone",
                "name": "HCMC: 5 / 10 / 15 min Isochrones",
                "description": "Reachability polygons from District 1 center (300s, 600s, 900s)",
                "tab": "isochrones",
                "profile": "driving-car",
                "points": [{"lng": 106.7009, "lat": 10.7769, "label": "Isochrone Center"}],
                "options": {"range": [300, 600, 900], "range_type": "time"},
            },
            {
                "id": "hanoi-center",
                "name": "Hanoi: Hoan Kiem Lake -> Temple of Literature",
                "description": "Sample route in central Hanoi",
                "tab": "directions",
                "profile": "driving-car",
                "points": [
                    {"lng": 105.8525, "lat": 21.0285, "label": "Hoan Kiem Lake"},
                    {"lng": 105.8357, "lat": 21.0278, "label": "Temple of Literature"},
                ],
                "options": {"radiuses": [2000, 2000]},
            },
        ]
    }
