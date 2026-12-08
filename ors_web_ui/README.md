# ORS Studio — OpenRouteService Web UI (MVC + Leaflet)

Giao diện Web hiện đại theo kiến trúc **MVC (Model – View – Controller)** giúp kiểm thử trực quan các API của **OpenRouteService (ORS)** trên bản đồ **Leaflet**.

## Kiến trúc MVC

```text
ors_web_ui/
├── run.py                                  # Entry point khởi chạy server FastAPI
└── app/
    ├── config.py                           # Cấu hình mặc định (ORS URL, port, timeout)
    ├── main.py                             # Khởi tạo FastAPI, mount static & routers
    ├── models/
    │   └── ors_models.py                   # [Backend Model] Pydantic schemas (Directions, Matrix, Isochrones, Snap, Raw)
    ├── services/
    │   └── ors_client.py                   # [Service] Proxy HTTP requests tới OpenRouteService
    ├── controllers/
    │   ├── web_controller.py               # [Backend Controller] Render giao diện HTML (Jinja2)
    │   └── api_controller.py               # [Backend Controller] REST endpoints /api/* & presets
    └── views/
        ├── templates/index.html            # [View] HTML layout chính + Leaflet CDN
        └── static/
            ├── css/styles.css              # [View] Design system Light/Dark
            └── js/
                ├── app.js                  # Bootstrap Frontend MVC
                ├── models/
                │   ├── AppState.js         # [Frontend Model] Reactive state
                │   └── OrsApiModel.js      # [Frontend Model] Giao tiếp /api/* & tạo cURL
                ├── views/
                │   ├── MapView.js          # [Frontend View] Leaflet map, markers, Polyline/GeoJSON
                │   ├── SidebarView.js      # [Frontend View] Request builder & presets
                │   └── InspectorView.js    # [Frontend View] Summary KPIs, Matrix table, JSON, History
                └── controllers/
                    └── AppController.js    # [Frontend Controller] Điều phối Model & Views
```

## Cách chạy

1. Đảm bảo OpenRouteService đang chạy (mặc định tại `http://127.0.0.1:8082/ors/v2`).
2. Chạy Web UI:

```powershell
cd ors_web_ui
python run.py
```

3. Mở trình duyệt tại: **http://127.0.0.1:8000**

## Các API được hỗ trợ
- `GET /health`, `GET /status`
- `POST /directions/{profile}` (JSON encoded polyline & GeoJSON)
- `POST /matrix/{profile}` (hiển thị bảng ma trận thời gian/khoảng cách + đường nối trên bản đồ)
- `POST /isochrones/{profile}` (vẽ vùng tiếp cận kèm diện tích km²)
- `POST /snap/{profile}` (so sánh tọa độ gốc và điểm snap lên đường)
- **Raw API**: cho phép nhập method, endpoint và JSON tùy ý.
