# OpenRouteService (ORS) — Triển khai Local Việt Nam & Web UI

**Ngôn ngữ:** [English](README.md) | **Tiếng Việt**

Dự án triển khai hệ thống định tuyến **openrouteservice v10.1.1** với dữ liệu bản đồ OpenStreetMap Việt Nam (`vietnam-latest.osm.pbf`), hỗ trợ 2 phương thức triển khai (**Docker Compose** và **Linux native không qua Docker**), kèm script kiểm thử CLI (`test_ors.py`) và **ORS Studio** (`ors_web_ui/`) — giao diện Web theo kiến trúc **MVC** tích hợp bản đồ **Leaflet** để test API trực quan.

---

## 1. Cấu trúc thư mục

```text
openrouteservice/
├── docker-compose.yml                # Cấu hình container ORS (v10.1.1, port 8082, JVM RAM)
├── test_ors.py                       # Script kiểm thử 5 endpoint chính của ORS API v2
├── .gitignore                        # Bỏ qua dữ liệu map, graph, cache, log và artifact build
├── README.md                         # Tài liệu hướng dẫn chính (tiếng Anh)
├── README.vi.md                      # Tài liệu hướng dẫn tiếng Việt
├── ors-docker/                       # Thư mục mount vào /home/ors trong Docker container
│   ├── config/
│   │   ├── ors-config.yml            # File cấu hình chính đang sử dụng (Docker)
│   │   ├── example-ors-config.yml    # File cấu hình tham khảo đầy đủ (YAML)
│   │   └── example-ors-config.env    # File cấu hình tham khảo (ENV)
│   ├── files/
│   │   └── vietnam-latest.osm.pbf    # Dữ liệu bản đồ Việt Nam (~335 MB)
│   ├── graphs/                       # Dữ liệu routing graph được build từ file PBF
│   ├── elevation_cache/              # Cache dữ liệu độ cao SRTM (khi bật elevation: true)
│   └── logs/
│       └── ors.log                   # Log vận hành của ứng dụng ORS
├── ors-linux/                        # Bộ script cài đặt & vận hành trực tiếp trên Ubuntu/Debian
│   ├── install.sh                    # Cài Temurin JDK 25, clone & build ORS v10.1.1, tải map, chạy service
│   ├── start.sh                      # Khởi chạy ORS JAR (tự tính Xmx theo RAM máy, port 8082)
│   ├── stop.sh                       # Dừng tiến trình ORS (SIGTERM -> SIGKILL) và dọn ors.pid
│   └── uninstall.sh                  # Gỡ cài đặt ORS, dữ liệu đã build và Temurin JDK 25
└── ors_web_ui/                       # ORS Studio — Web UI kiến trúc MVC + Leaflet Map (port 8000)
    ├── run.py                        # Entry point chạy FastAPI / Uvicorn
    ├── README.md                     # Tài liệu chi tiết của Web UI
    └── app/
        ├── config.py                 # Cấu hình mặc định (ORS URL 127.0.0.1:8082, Web UI port 8000)
        ├── main.py                   # Khởi tạo FastAPI, mount static & routers
        ├── models/                   # Pydantic schemas cho request/response
        ├── services/                 # HTTP proxy client gọi ORS (tránh lỗi CORS trên trình duyệt)
        ├── controllers/              # Web HTML controller & các endpoint /api/*
        └── views/                    # Jinja2 HTML, CSS (Sáng/Tối), Frontend MVC JS + Leaflet
```

---

## 2. Yêu cầu hệ thống

- **Triển khai bằng Docker:** Docker Desktop (hoặc Docker Engine + Docker Compose v2).
- **Triển khai trực tiếp trên Linux (không Docker):** Ubuntu / Debian (`apt-get`, quyền `root`/`sudo`, kết nối mạng để tải JDK 25, mã nguồn ORS và bản đồ).
- **RAM:** Tối thiểu **4 GB** khả dụng (khuyến nghị **8 GB – 16 GB RAM**).
  - Docker mặc định cấu hình `XMS: 2g`, `XMX: 4g` (khi tắt `elevation`). Nếu bật `elevation: true`, cần tăng `XMX` lên `6g` trở lên.
  - Linux native (`ors-linux/start.sh`) tự điều chỉnh `ORS_XMX` theo tổng RAM máy (`>= 16 GB` → `12g`, `>= 8 GB` → `RAM - 2g`, `< 8 GB` → `4g`).
- **Ổ cứng trống:** Tối thiểu **3 GB** (Docker) hoặc **5+ GB** (Linux native gồm mã nguồn, Maven cache và file build).
- **Python 3.12+** (đã kiểm thử trên 3.12.10):
  - Để chạy `test_ors.py`: `requests`.
  - Để chạy `ors_web_ui/`: `fastapi`, `uvicorn`, `jinja2`, `requests`, `pydantic`.

---

## 3. Cách 1: Triển khai bằng Docker Compose (`ors-docker/`)

### Bước 1: Chuẩn bị thư mục dữ liệu (nếu chưa có)

**Windows (PowerShell):**

```powershell
New-Item -ItemType Directory -Force -Path "ors-docker/config", "ors-docker/elevation_cache", "ors-docker/files", "ors-docker/graphs", "ors-docker/logs"
```

**Linux / macOS:**

```bash
mkdir -p ors-docker/config ors-docker/elevation_cache ors-docker/files ors-docker/graphs ors-docker/logs
```

### Bước 2: Tải dữ liệu bản đồ Việt Nam

1. Tải file `vietnam-latest.osm.pbf` từ Geofabrik:
   - <https://download.geofabrik.de/asia/vietnam.html>
2. Đặt file vào thư mục:
   - `ors-docker/files/vietnam-latest.osm.pbf`

### Bước 3: Kiểm tra cấu hình ORS (`ors-docker/config/ors-config.yml`)

Cấu hình hiện tại của dự án:

```yaml
ors:
  endpoints:
    isochrones:
      maximum_locations: 10
      maximum_intervals: 3
  engine:
    profile_default:
      build:
        source_file: /home/ors/files/vietnam-latest.osm.pbf
        elevation: false
      service:
        maximum_snapping_radius: 2000
    profiles:
      driving-car:
        enabled: true
```

Ý nghĩa các thông số chính:

- `source_file`: Đường dẫn file `.osm.pbf` bên trong container (`/home/ors/files/...`).
- `elevation: false`: Tắt dữ liệu độ cao 3D (SRTM) để giảm RAM tiêu thụ khi build graph cho ô tô. Đổi thành `true` nếu dùng cho xe đạp/đi bộ cần tính độ dốc (nhớ tăng `XMX` trong `docker-compose.yml`).
- `maximum_snapping_radius: 2000`: Cho phép tìm điểm đường gần nhất trong bán kính tối đa `2000 m` (phù hợp với `radiuses: [2000, 2000]` trong `test_ors.py`).
- `isochrones.maximum_locations: 10`: Cho phép truyền tối đa 10 tâm điểm trong 1 request isochrones (mặc định của ORS là `2`).
- `isochrones.maximum_intervals: 3`: Cho phép trả về tối đa 3 vùng thời gian/khoảng cách trong 1 request isochrones (mặc định của ORS là `1`).
- `profiles.driving-car.enabled: true`: Kích hoạt profile ô tô (`driving-car`).

> *Quan trọng:* ORS chỉ đọc `ors-config.yml` một lần lúc khởi động. Sau khi sửa `ors-docker/config/ors-config.yml`, bạn cần chạy `docker compose restart ors-app` để cấu hình mới có hiệu lực.
> *Lưu ý:* ORS v10.1.1 không có profile tích hợp riêng cho xe máy (`motorcycle`).

### Bước 4: Kiểm tra cấu hình `docker-compose.yml`

Các thiết lập quan trọng trong `services.ors-app`:

- `image: openrouteservice/openrouteservice:v10.1.1`
- `ports: "8082:8082"` (API lắng nghe ở cổng `8082` trên máy host) và `"9001:9001"` (monitoring)
- `ORS_CONFIG_LOCATION: /home/ors/config/ors-config.yml`
- `XMS: 2g` / `XMX: 4g`: Bộ nhớ Java heap khởi tạo và tối đa.
- `REBUILD_GRAPHS`:
  - `False`: Chỉ build graph lần đầu khi chưa có dữ liệu trong `ors-docker/graphs/`; các lần restart sau sẽ nạp lại graph rất nhanh.
  - `True`: Xóa toàn bộ `ors-docker/graphs/*` và build lại từ đầu mỗi lần container khởi động (~10 phút với bản đồ Việt Nam). **Chỉ nên bật `True` khi đổi file `.osm.pbf` hoặc sửa cấu hình `build`**, sau đó đổi lại thành `False`.

### Bước 5: Khởi chạy, khởi động lại và dừng container

Chạy ở chế độ nền:

```bash
docker compose up -d
```

Theo dõi tiến trình build graph và khởi động:

```bash
docker compose logs -f ors-app
```

Hoặc xem trực tiếp file log tại `ors-docker/logs/ors.log`. Lần đầu dựng graph Việt Nam mất khoảng **10–12 phút**. Khi `health` trả về `ready` là hệ thống đã sẵn sàng phục vụ tại cổng `8082`.

Khởi động lại sau khi chỉnh sửa `ors-config.yml`:

```bash
docker compose restart ors-app
```

Dừng container:

```bash
docker compose down
```

---

## 4. Cách 2: Cài đặt trực tiếp trên Linux (`ors-linux/`)

Phù hợp khi triển khai trực tiếp trên máy chủ **Ubuntu / Debian** (không dùng Docker). Bộ script trong `ors-linux/` sẽ tự động cài **Temurin Java 25**, clone mã nguồn `openrouteservice v10.1.1`, build file `ors-api/target/ors.jar`, tải bản đồ Việt Nam và tạo cấu hình mặc định (cổng `8082`, `isochrones.maximum_locations: 10`, `maximum_intervals: 3`).

### Bước 1: Cấp quyền thực thi và chạy cài đặt

```bash
chmod +x ors-linux/*.sh
sudo bash ors-linux/install.sh
```

> *Lưu ý:* `start.sh` chạy ở foreground (chiếm terminal hiện tại). Nếu muốn chạy nền trên server, hãy dùng `nohup` hoặc `systemd`:
> ```bash
> nohup bash ors-linux/start.sh > ors-linux/logs/console.log 2>&1 &
> ```

### Bước 2: Khởi động, dừng và gỡ cài đặt

- **Khởi động lại sau khi đã cài:**
  ```bash
  bash ors-linux/start.sh
  ```
  Ghi đè RAM JVM bằng biến môi trường nếu cần:
  ```bash
  ORS_XMS=2g ORS_XMX=6g bash ors-linux/start.sh
  ```
- **Dừng service:**
  ```bash
  bash ors-linux/stop.sh
  ```
- **Gỡ cài đặt hoàn toàn** (dừng ORS, xóa mã nguồn/build/dữ liệu trong `ors-linux/` và giữ lại 4 file `.sh`, gỡ `temurin-25-jdk`):
  ```bash
  sudo bash ors-linux/uninstall.sh
  ```

---

## 5. Kiểm thử trực quan với ORS Studio Web UI (`ors_web_ui/`)

**ORS Studio** là ứng dụng Web theo kiến trúc **MVC** (Backend **FastAPI + Jinja2**, Frontend **ES Modules + Leaflet + Google Fonts + Font Awesome 6**) giúp test các API của OpenRouteService trực tiếp trên bản đồ.

### Khởi chạy Web UI

```powershell
cd ors_web_ui
python run.py
```

Mở trình duyệt tại: **<http://127.0.0.1:8000>**

### Tính năng chính

- **Bản đồ Leaflet tương tác:** Click lên bản đồ để đặt điểm, kéo thả marker để đổi tọa độ, hiển thị tọa độ con trỏ `[lng, lat]`, chuyển đổi 4 nền bản đồ (mặc định **Esri Satellite**, cùng OpenStreetMap, Carto Positron, Carto Dark).
- **5 chế độ kiểm thử API:**
  - **Directions** (`POST /directions/{profile}` & `/geojson`): Vẽ lộ trình (hỗ trợ cả GeoJSON và Polyline5 JSON), tuyến thay thế, thống kê km/phút và chỉ dẫn từng bước (click để zoom tới bước đó).
  - **Matrix** (`POST /matrix/{profile}`): Bảng ma trận thời gian & khoảng cách kèm đường nối trên bản đồ.
  - **Isochrones** (`POST /isochrones/{profile}`): Vẽ đa giác vùng tiếp cận cho một hoặc nhiều tâm điểm (theo giới hạn `maximum_locations` của server) kèm chú giải và diện tích (`km²`).
  - **Snap** (`POST /snap/{profile}`): Chiếu tọa độ bất kỳ lên điểm đường hợp lệ gần nhất trong bán kính `radius` và hiển thị khoảng cách dịch chuyển (`m`).
  - **Health & Raw** (`GET /health`, `GET /status`, `GET`/`POST` tùy biến): Test mọi endpoint hoặc JSON payload nâng cao (`avoid_polygons`, `avoid_features`, `round_trip`, `/export`).
- **Tiện ích Developer & Giao diện:** Chỉnh sửa Request JSON và chạy lại trực tiếp, tự sinh lệnh `cURL`, xem Response JSON, lưu lịch sử test trong phiên, 5 kịch bản mẫu tại TP.HCM & Hà Nội, chuyển đổi **Sáng / Tối** và nút chuyển ngôn ngữ **EN / VI** (mặc định tiếng Anh).

> *Phạm vi ORS standalone:* Container `ors-app` v10.1.1 cung cấp các endpoint định tuyến cốt lõi (`directions`, `matrix`, `isochrones`, `snap`, `export`, `health`, `status`). Các dịch vụ tách rời như Geocoding (Pelias), POIs hay tối ưu đội xe (VROOM) không nằm trong container này.

---

## 6. Kiểm thử API bằng CLI (`test_ors.py`)

Cài đặt thư viện cần thiết (nếu chưa có):

```bash
pip install requests
```

Chạy script kiểm thử (gọi tới `http://127.0.0.1:8082/ors/v2`):

```bash
python test_ors.py
```

Script gửi lần lượt 5 request với tọa độ mẫu tại TP.HCM (`[lon, lat]`):

| Test | Method & Endpoint | Mục đích |
| :--- | :--- | :--- |
| `HEALTH` | `GET /ors/v2/health` | Kiểm tra trạng thái sẵn sàng (`"status": "ready"`) |
| `STATUS` | `GET /ors/v2/status` | Xem phiên bản engine, ngày dữ liệu OSM, profile đang bật |
| `DIRECTIONS` | `POST /ors/v2/directions/driving-car` | Tìm đường đi ô tô giữa 2 điểm (`radiuses: [2000, 2000]`) |
| `MATRIX` | `POST /ors/v2/matrix/driving-car` | Tính ma trận khoảng cách (`km`) và thời gian |
| `ISOCHRONES` | `POST /ors/v2/isochrones/driving-car` | Vùng tiếp cận trong `300s`, `600s`, `900s` |

---

## 7. Danh sách Endpoint chính

Sau khi ORS khởi động trên cổng `8082`:

- Health check: `http://localhost:8082/ors/v2/health`
- Engine status: `http://localhost:8082/ors/v2/status`
- Directions: `http://localhost:8082/ors/v2/directions/{profile}`
- Isochrones: `http://localhost:8082/ors/v2/isochrones/{profile}`
- Matrix: `http://localhost:8082/ors/v2/matrix/{profile}`
- Snap: `http://localhost:8082/ors/v2/snap/{profile}`
- Export: `http://localhost:8082/ors/v2/export/{profile}`
- Swagger UI: `http://localhost:8082/ors/swagger-ui`

---

## 8. Xử lý sự cố thường gặp

### Lỗi `Parameter 'locations=N' is out of range. Maximum possible value is 2.`
- **Nguyên nhân:** Mặc định của ORS giới hạn `isochrones.maximum_locations` là `2`, hoặc bạn mới sửa `ors-config.yml` nhưng chưa khởi động lại ORS.
- **Cách khắc phục:** Đặt `maximum_locations: 10` (hoặc cao hơn) trong `ors-docker/config/ors-config.yml` (hoặc `ors-linux/ors-config.yml`) rồi chạy `docker compose restart ors-app`.

### Lỗi `java.lang.OutOfMemoryError: Java heap space`
- **Nguyên nhân:** `XMX` quá thấp so với dung lượng file PBF (đặc biệt khi bật `elevation: true` hoặc nhiều profile).
- **Cách khắc phục:**
  1. Tăng `XMX` trong `docker-compose.yml` (ví dụ `6g` hoặc `8g`), hoặc đặt `elevation: false` trong `ors-docker/config/ors-config.yml`.
  2. Xóa thư mục graph bị lỗi dở (ví dụ `ors-docker/graphs/driving-car` chứa file `gh.lock`) hoặc bật tạm `REBUILD_GRAPHS: True` cho lần chạy kế tiếp.
  3. Chạy lại `docker compose up -d --force-recreate`.

### `test_ors.py` hoặc `ors_web_ui` báo lỗi kết nối (`Connection refused` / `Timeout`)
- Kiểm tra container có đang chạy không bằng `docker ps`.
- Nếu container vừa mới khởi động và đang build graph Việt Nam, cổng `8082` có thể chưa sẵn sàng nhận routing request; theo dõi `ors-docker/logs/ors.log` cho đến khi quá trình build hoàn tất.

### File `example-heidelberg.test.pbf` tự xuất hiện lại trong `ors-docker/files/`
- Đây là hành vi mặc định trong `/entrypoint.sh` của Docker image `openrouteservice`: mỗi lần container khởi động, nếu thiếu file mẫu này, entrypoint sẽ tự copy từ image vào `/home/ors/files/`.
- File này chỉ nặng ~2.4 MB và **không ảnh hưởng** đến việc ORS đọc `vietnam-latest.osm.pbf`.
