"""API Controller handling ORS proxy requests and presets."""

from typing import Optional
from fastapi import APIRouter, Query
from fastapi.concurrency import run_in_threadpool

from app.models.ors_models import (
    ApiTestResult,
    DirectionsRequest,
    IsochronesRequest,
    MatrixRequest,
    RawProxyRequest,
    SnapRequest,
)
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


@router.get("/presets")
async def get_presets():
    """Return built-in Vietnam / Ho Chi Minh City & Hanoi sample presets matching test_ors.py."""
    return {
        "presets": [
            {
                "id": "hcm-center",
                "name": "TP.HCM: Quận 1 → Quận 3 (test_ors.py)",
                "description": "Tọa độ mẫu từ test_ors.py (Bến Thành → Cao Thắng)",
                "tab": "directions",
                "profile": "driving-car",
                "points": [
                    {"lng": 106.7009, "lat": 10.7769, "label": "Start (Quận 1)"},
                    {"lng": 106.6817, "lat": 10.7626, "label": "End (Quận 3)"},
                ],
                "options": {"radiuses": [2000, 2000]},
            },
            {
                "id": "hcm-multi",
                "name": "TP.HCM: Tuyến đa điểm (3 điểm)",
                "description": "Nhà thờ Đức Bà → Chợ Bến Thành → Landmark 81",
                "tab": "directions",
                "profile": "driving-car",
                "points": [
                    {"lng": 106.6990, "lat": 10.7798, "label": "Nhà thờ Đức Bà"},
                    {"lng": 106.6980, "lat": 10.7725, "label": "Chợ Bến Thành"},
                    {"lng": 106.7218, "lat": 10.7950, "label": "Landmark 81"},
                ],
                "options": {"radiuses": [2000, 2000, 2000]},
            },
            {
                "id": "hcm-matrix",
                "name": "TP.HCM: Ma trận khoảng cách 3x3",
                "description": "Tính ma trận thời gian & khoảng cách giữa 3 điểm trung tâm",
                "tab": "matrix",
                "profile": "driving-car",
                "points": [
                    {"lng": 106.7009, "lat": 10.7769, "label": "Điểm A"},
                    {"lng": 106.6817, "lat": 10.7626, "label": "Điểm B"},
                    {"lng": 106.7218, "lat": 10.7950, "label": "Điểm C"},
                ],
            },
            {
                "id": "hcm-isochrone",
                "name": "TP.HCM: Vùng tiếp cận 5 / 10 / 15 phút",
                "description": "Isochrones từ trung tâm Quận 1 (300s, 600s, 900s)",
                "tab": "isochrones",
                "profile": "driving-car",
                "points": [{"lng": 106.7009, "lat": 10.7769, "label": "Tâm Isochrone"}],
                "options": {"range": [300, 600, 900], "range_type": "time"},
            },
            {
                "id": "hanoi-center",
                "name": "Hà Nội: Hồ Hoàn Kiếm → Văn Miếu",
                "description": "Thử tuyến đường tại khu vực Hà Nội",
                "tab": "directions",
                "profile": "driving-car",
                "points": [
                    {"lng": 105.8525, "lat": 21.0285, "label": "Hồ Hoàn Kiếm"},
                    {"lng": 105.8357, "lat": 21.0278, "label": "Văn Miếu"},
                ],
                "options": {"radiuses": [2000, 2000]},
            },
        ]
    }
