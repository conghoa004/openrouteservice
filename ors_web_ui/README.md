# ORS Studio — OpenRouteService Web UI (MVC + Leaflet)

Giao diện Web hiện đại theo kiến trúc **MVC (Model – View – Controller)** giúp kiểm thử trực quan các API của **OpenRouteService (ORS)** trên bản đồ **Leaflet** (hỗ trợ song ngữ **EN / VI**, mặc định tiếng Anh, giao diện Sáng / Tối, nền bản đồ mặc định **Esri Satellite**).

## Kiến trúc MVC

```text
ors_web_ui/
├── run.py                                  # Entry point khởi chạy server FastAPI (port 8000)
└── app/
    ├── config.py                           # Cấu hình mặc định (ORS URL 127.0.0.1:8082, port 8000, timeout)
    ├── main.py                             # Khởi tạo FastAPI, mount static & routers
    ├── models/
    │   └── ors_models.py                   # [Backend Model] Pydantic schemas (Directions, Matrix, Isochrones, Snap, Raw)
    ├── services/
    │   └── ors_client.py                   # [Service] Proxy HTTP requests tới OpenRouteService (tránh CORS)
    ├── controllers/
    │   ├── web_controller.py               # [Backend Controller] Render giao diện HTML (Jinja2)
    │   └── api_controller.py               # [Backend Controller] REST endpoints /api/* & 5 presets Việt Nam
    └── views/
        ├── templates/index.html            # [View] HTML layout chính + Leaflet + Google Fonts + Font Awesome 6
        └── static/
            ├── css/styles.css              # [View] Design system Light/Dark & Glassmorphism
            └── js/
                ├── app.js                  # Bootstrap Frontend MVC
                ├── models/
                │   ├── AppState.js         # [Frontend Model] Reactive state (tab, profile, points, lang, theme, history)
                │   ├── OrsApiModel.js      # [Frontend Model] Giao tiếp /api/* & tạo lệnh cURL
                │   └── I18n.js             # [Frontend Model] Từ điển song ngữ EN / VI
                ├── views/
                │   ├── MapView.js          # [Frontend View] Leaflet map, Esri Satellite default, markers, Polyline5/GeoJSON
                │   ├── SidebarView.js      # [Frontend View] Request builder, waypoints & presets
                │   └── InspectorView.js    # [Frontend View] Summary KPIs, Matrix table, Request/Response JSON, History
                └── controllers/
                    └── AppController.js    # [Frontend Controller] Điều phối Model, Views, ngôn ngữ & sự kiện
```

## Cách chạy

1. Đảm bảo OpenRouteService đang chạy (mặc định tại `http://127.0.0.1:8082/ors/v2`, hoặc đổi trực tiếp trên thanh `ORS Server` của giao diện).
2. Chạy Web UI:

```powershell
cd ors_web_ui
python run.py
```

3. Mở trình duyệt tại: **<http://127.0.0.1:8000>**

## Các API & Tính năng hỗ trợ
- `GET /health`, `GET /status`
- `POST /directions/{profile}` (hỗ trợ cả GeoJSON và JSON encoded Polyline5, tuyến thay thế, chỉ dẫn từng bước tương tác)
- `POST /matrix/{profile}` (bảng ma trận thời gian/khoảng cách + đường nối trên bản đồ)
- `POST /isochrones/{profile}` (vẽ vùng tiếp cận cho 1 hoặc nhiều tâm điểm theo `maximum_locations` của server + diện tích km²)
- `POST /snap/{profile}` (so sánh điểm gốc và điểm đã snap lên mạng lưới đường + khoảng cách dịch chuyển m)
- **Raw API & Request JSON Editor**: Cho phép chỉnh sửa trực tiếp JSON payload hoặc gửi mọi `GET`/`POST` tùy biến (ví dụ `avoid_polygons`, `avoid_features`, `round_trip`, `/export`).
- **Tùy biến giao diện**: Nút chuyển ngôn ngữ **EN / VI** (mặc định `EN`), nút đổi **Light / Dark**, và 4 lớp bản đồ (**Esri Satellite** mặc định, OpenStreetMap, Carto Positron, Carto Dark).
