# OpenRouteService (ORS) — Vietnam Local Deployment

**Ngôn ngữ:** [English](README.md) | **Tiếng Việt**

Dự án triển khai hệ thống định tuyến **openrouteservice v10.1.1** với dữ liệu bản đồ OpenStreetMap Việt Nam (`vietnam-latest.osm.pbf`), hỗ trợ 2 phương thức triển khai (**Docker Compose** và **Linux native không qua Docker**), kèm script kiểm thử API Python (`test_ors.py`).

---

## 1. Cấu trúc thư mục

```text
openrouteservice/
├── docker-compose.yml                # Cấu hình container ORS (v10.1.1, port 8080, JVM RAM)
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
└── ors-linux/                        # Bộ script cài đặt & vận hành trực tiếp trên Ubuntu/Debian
    ├── install.sh                    # Cài Temurin JDK 25, clone & build ORS v10.1.1, tải map, chạy service
    ├── start.sh                      # Khởi chạy ORS JAR (tự tính Xmx theo RAM máy, port 8082)
    ├── stop.sh                       # Dừng tiến trình ORS (SIGTERM -> SIGKILL) và dọn ors.pid
    └── uninstall.sh                  # Gỡ cài đặt ORS, dữ liệu đã build và Temurin JDK 25
```

---

## 2. Yêu cầu hệ thống

- **Triển khai bằng Docker:** Docker Desktop (hoặc Docker Engine + Docker Compose v2).
- **Triển khai trực tiếp trên Linux (không Docker):** Ubuntu / Debian (`apt-get`, quyền `root`/`sudo`, kết nối mạng để tải JDK 25, mã nguồn ORS và bản đồ).
- **RAM:** Tối thiểu **4 GB** khả dụng (khuyến nghị **8 GB – 16 GB RAM**).
  - Docker mặc định cấu hình `XMS: 2g`, `XMX: 4g` (khi tắt `elevation`). Nếu bật `elevation: true`, cần tăng `XMX` lên `6g` trở lên.
  - Linux native (`ors-linux/start.sh`) tự điều chỉnh `ORS_XMX` theo tổng RAM máy (`>= 16 GB` → `12g`, `>= 8 GB` → `RAM - 2g`, `< 8 GB` → `4g`).
- **Ổ cứng trống:** Tối thiểu **3 GB** (Docker) hoặc **5+ GB** (Linux native gồm mã nguồn, Maven cache và file build).
- **Python 3** + thư viện `requests` (chỉ cần khi chạy script kiểm thử `test_ors.py`).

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

## 4. Cách 2: Cài đặt trực tiếp trên Linux (`ors-linux/`)

Phù hợp khi triển khai trực tiếp trên máy chủ **Ubuntu / Debian** (không dùng Docker). Bộ script trong `ors-linux/` sẽ tự động cài **Temurin Java 25**, clone mã nguồn `openrouteservice v10.1.1`, build file `ors-api/target/ors.jar`, tải bản đồ Việt Nam và tạo cấu hình mặc định.

### Bước 1: Cấp quyền thực thi (nếu cần) và chạy cài đặt

```bash
chmod +x ors-linux/*.sh
sudo bash ors-linux/install.sh
```

Quá trình `install.sh` thực hiện tự động 5 bước:
1. Cài các gói phụ thuộc (`git`, `curl`, `wget`, `unzip`, `ca-certificates`, `gnupg`).
2. Cài đặt **Temurin JDK 25** từ Adoptium apt repository.
3. Clone mã nguồn `GIScience/openrouteservice` nhánh `v10.1.1` vào ngay trong `ors-linux/` và build `./mvnw clean package -DskipTests`.
4. Tạo các thư mục `files/`, `graphs/`, `logs/`, `elevation_cache/`, tải `vietnam-latest.osm.pbf` và sinh file `ors-linux/ors-config.yml` (cổng `8082`, context-path `/ors`, bật `driving-car`, log tại `ors-linux/logs/ors.log`) nếu chưa tồn tại.
5. Tự động gọi `ors-linux/start.sh` để khởi chạy ORS.

> *Lưu ý:* `start.sh` chạy ở foreground (chiếm terminal hiện tại). Nếu muốn chạy nền trên server, có thể dừng lại rồi chạy qua `nohup` hoặc `systemd`:
> ```bash
> nohup bash ors-linux/start.sh > ors-linux/logs/console.log 2>&1 &
> ```

### Bước 2: Khởi động, dừng và gỡ cài đặt

- **Khởi động lại sau khi đã cài:**
  ```bash
  bash ors-linux/start.sh
  ```
  Có thể ghi đè RAM JVM bằng biến môi trường trước khi chạy, ví dụ:
  ```bash
  ORS_XMS=2g ORS_XMX=6g bash ors-linux/start.sh
  ```
- **Dừng service:**
  ```bash
  bash ors-linux/stop.sh
  ```
- **Gỡ cài đặt hoàn toàn** (dừng ORS, xóa toàn bộ mã nguồn/build/dữ liệu trong `ors-linux/` và giữ lại 4 file `.sh`, gỡ `temurin-25-jdk`):
  ```bash
  sudo bash ors-linux/uninstall.sh
  ```

---

## 5. Kiểm thử API với `test_ors.py`

Cài đặt thư viện cần thiết (nếu chưa có):

```bash
pip install requests
```

Chạy script kiểm thử:

```bash
python test_ors.py
```

> *Lưu ý cổng kết nối:* `test_ors.py` mặc định gọi `http://127.0.0.1:8080/ors/v2` (khớp với Docker). Nếu bạn chạy bằng **Cách 2 (`ors-linux/`)**, ORS mặc định lắng nghe ở cổng **`8082`** (`http://127.0.0.1:8082/ors/v2`), hãy sửa `BASE_URL` trong `test_ors.py` hoặc chỉnh `server.port: 8080` trong `ors-linux/ors-config.yml`.

Script gửi lần lượt 5 request tới `http://127.0.0.1:8080/ors/v2` (tọa độ mẫu tại TP.HCM `[lon, lat]`):

| Test | Method & Endpoint | Mục đích |
| :--- | :--- | :--- |
| `HEALTH` | `GET /ors/v2/health` | Kiểm tra trạng thái sẵn sàng (`"status": "ready"`) |
| `STATUS` | `GET /ors/v2/status` | Xem phiên bản engine, ngày dữ liệu OSM, profile đang bật |
| `DIRECTIONS` | `POST /ors/v2/directions/driving-car` | Tìm đường đi ô tô giữa 2 điểm (`radiuses: [2000, 2000]`) |
| `MATRIX` | `POST /ors/v2/matrix/driving-car` | Tính ma trận khoảng cách (`km`) và thời gian |
| `ISOCHRONES` | `POST /ors/v2/isochrones/driving-car` | Vùng tiếp cận trong `300s`, `600s`, `900s` |

---

## 6. Danh sách Endpoint chính

Sau khi hệ thống chạy thành công (thay `8080` bằng `8082` nếu dùng bản Linux native):

- Health check: `http://localhost:8080/ors/v2/health`
- Engine status: `http://localhost:8080/ors/v2/status`
- Directions: `http://localhost:8080/ors/v2/directions/{profile}`
- Isochrones: `http://localhost:8080/ors/v2/isochrones/{profile}`
- Matrix: `http://localhost:8080/ors/v2/matrix/{profile}`
- Snap: `http://localhost:8080/ors/v2/snap/{profile}`
- Export: `http://localhost:8080/ors/v2/export/{profile}`
- Swagger UI: `http://localhost:8080/ors/swagger-ui`

---

## 7. Xử lý sự cố thường gặp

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
