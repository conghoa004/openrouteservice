# OpenRouteService (ORS) — Vietnam Local Deployment

Dự án triển khai hệ thống định tuyến **openrouteservice v10.1.1** chạy bằng Docker Compose với dữ liệu bản đồ OpenStreetMap Việt Nam (`vietnam-latest.osm.pbf`), kèm cấu hình tối ưu cho `driving-car` và script kiểm thử API Python (`test_ors.py`).

---

## 1. Cấu trúc thư mục

```text
openrouteservice/
├── docker-compose.yml                # Cấu hình container ORS (v10.1.1, port 8080, JVM RAM)
├── test_ors.py                       # Script kiểm thử 5 endpoint chính của ORS API v2
├── REDME.md                          # Tài liệu hướng dẫn dự án
└── ors-docker/                       # Thư mục mount vào /home/ors trong container
    ├── config/
    │   ├── ors-config.yml            # File cấu hình chính đang sử dụng
    │   ├── example-ors-config.yml    # File cấu hình tham khảo đầy đủ (YAML)
    │   └── example-ors-config.env    # File cấu hình tham khảo (ENV)
    ├── files/
    │   └── vietnam-latest.osm.pbf    # Dữ liệu bản đồ Việt Nam (~335 MB)
    ├── graphs/                       # Dữ liệu routing graph được build từ file PBF
    ├── elevation_cache/              # Cache dữ liệu độ cao SRTM (khi bật elevation: true)
    └── logs/
        └── ors.log                   # Log vận hành của ứng dụng ORS
```

---

## 2. Yêu cầu hệ thống

- **Docker Desktop** (đã cài đặt và đang chạy).
- **RAM cấp cho Docker/WSL2:** Tối thiểu **4 GB** khả dụng (khuyến nghị máy từ **8 GB – 16 GB RAM**).
  - Cấu hình hiện tại dùng `XMS: 2g`, `XMX: 4g` (khi tắt `elevation`).
  - Nếu bật `elevation: true`, cần tăng `XMX` lên `6g` trở lên để tránh lỗi tràn bộ nhớ khi build graph Việt Nam.
- **Ổ cứng trống:** Tối thiểu **3 GB** cho file `.osm.pbf`, graph đã dựng và log.
- **Python 3** + thư viện `requests` (chỉ cần khi chạy script kiểm thử `test_ors.py`).

---

## 3. Hướng dẫn cài đặt và khởi chạy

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
- `maximum_snapping_radius: 2000`: Cho phép tìm điểm đường gần nhất trong bán kính tối đa `2000 m` (phù hợp với payload `radiuses: [2000, 2000]` trong `test_ors.py`).
- `isochrones.maximum_intervals: 3`: Cho phép trả về tối đa 3 vùng thời gian/khoảng cách trong 1 request isochrones (mặc định của ORS là `1`).
- `profiles.driving-car.enabled: true`: Kích hoạt profile ô tô (`driving-car`).

> Tham khảo danh sách đầy đủ các tham số và profile khác (`driving-hgv`, `cycling-regular`, `cycling-electric`, `foot-walking`, `wheelchair`, ...) trong phần chú thích ở nửa dưới file `ors-docker/config/ors-config.yml` hoặc `ors-docker/config/example-ors-config.yml`.
> *Lưu ý:* ORS v10.1.1 không có profile tích hợp riêng cho xe máy (`motorcycle`).

### Bước 4: Kiểm tra cấu hình `docker-compose.yml`

Các biến môi trường quan trọng trong `services.ors-app.environment`:

- `image: openrouteservice/openrouteservice:v10.1.1`
- `ports: "8080:8082"` (API lắng nghe ở cổng `8080` trên máy host)
- `ORS_CONFIG_LOCATION: /home/ors/config/ors-config.yml`
- `XMS: 2g` / `XMX: 4g`: Bộ nhớ Java heap khởi tạo và tối đa.
- `REBUILD_GRAPHS`:
  - `False`: Chỉ build graph lần đầu khi chưa có dữ liệu trong `ors-docker/graphs/`; các lần restart sau sẽ nạp lại graph rất nhanh.
  - `True`: Xóa toàn bộ `ors-docker/graphs/*` và build lại từ đầu mỗi lần container khởi động (~10 phút với bản đồ Việt Nam). **Chỉ nên bật `True` khi đổi file `.osm.pbf` hoặc sửa cấu hình `build`**, sau đó đổi lại thành `False`.

### Bước 5: Khởi chạy container

Chạy ở chế độ nền:

```bash
docker compose up -d
```

Theo dõi tiến trình build graph và khởi động:

```bash
docker compose logs -f ors-app
```

Hoặc xem trực tiếp file log tại `ors-docker/logs/ors.log`. Lần đầu dựng graph Việt Nam mất khoảng **10–12 phút**. Khi log hiển thị thống kê bộ nhớ profile và `health` trả về `ready` là hệ thống đã sẵn sàng.

Dừng container:

```bash
docker compose down
```

---

## 4. Kiểm thử API với `test_ors.py`

Cài đặt thư viện cần thiết (nếu chưa có):

```bash
pip install requests
```

Chạy script kiểm thử:

```bash
python test_ors.py
```

Script gửi lần lượt 5 request tới `http://127.0.0.1:8080/ors/v2` (tọa độ mẫu tại TP.HCM `[lon, lat]`):

| Test | Method & Endpoint | Mục đích |
| :--- | :--- | :--- |
| `HEALTH` | `GET /ors/v2/health` | Kiểm tra trạng thái sẵn sàng (`"status": "ready"`) |
| `STATUS` | `GET /ors/v2/status` | Xem phiên bản engine, ngày dữ liệu OSM, profile đang bật |
| `DIRECTIONS` | `POST /ors/v2/directions/driving-car` | Tìm đường đi ô tô giữa 2 điểm (`radiuses: [2000, 2000]`) |
| `MATRIX` | `POST /ors/v2/matrix/driving-car` | Tính ma trận khoảng cách (`km`) và thời gian |
| `ISOCHRONES` | `POST /ors/v2/isochrones/driving-car` | Vùng tiếp cận trong `300s`, `600s`, `900s` |

---

## 5. Danh sách Endpoint chính

Sau khi container chạy thành công trên cổng `8080`:

- Health check: `http://localhost:8080/ors/v2/health`
- Engine status: `http://localhost:8080/ors/v2/status`
- Directions: `http://localhost:8080/ors/v2/directions/{profile}`
- Isochrones: `http://localhost:8080/ors/v2/isochrones/{profile}`
- Matrix: `http://localhost:8080/ors/v2/matrix/{profile}`
- Snap: `http://localhost:8080/ors/v2/snap/{profile}`
- Export: `http://localhost:8080/ors/v2/export/{profile}`
- Swagger UI: `http://localhost:8080/ors/swagger-ui`

---

## 6. Xử lý sự cố thường gặp

### Lỗi `java.lang.OutOfMemoryError: Java heap space`
- **Nguyên nhân:** `XMX` quá thấp so với dung lượng file PBF (đặc biệt khi bật `elevation: true` hoặc nhiều profile).
- **Cách khắc phục:**
  1. Tăng `XMX` trong `docker-compose.yml` (ví dụ `6g` hoặc `8g`), hoặc đặt `elevation: false` trong `ors-docker/config/ors-config.yml`.
  2. Xóa thư mục graph bị lỗi dở (ví dụ `ors-docker/graphs/driving-car` chứa file `gh.lock`) hoặc bật tạm `REBUILD_GRAPHS: True` cho lần chạy kế tiếp.
  3. Chạy lại `docker compose up -d --force-recreate`.

### `test_ors.py` báo lỗi kết nối (`Connection refused` / `Timeout`)
- Kiểm tra container có đang chạy không bằng `docker ps`.
- Nếu container vừa mới khởi động và đang build graph Việt Nam, cổng `8080` có thể chưa sẵn sàng nhận routing request; theo dõi `ors-docker/logs/ors.log` cho đến khi quá trình build hoàn tất.

### File `example-heidelberg.test.pbf` tự xuất hiện lại trong `ors-docker/files/`
- Đây là hành vi mặc định trong `/entrypoint.sh` của Docker image `openrouteservice`: mỗi lần container khởi động, nếu thiếu file mẫu này, entrypoint sẽ tự copy từ image vào `/home/ors/files/`.
- File này chỉ nặng ~2.4 MB và **không ảnh hưởng** đến việc ORS đọc `vietnam-latest.osm.pbf`.
