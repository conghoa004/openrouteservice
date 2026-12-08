# OpenRouteService (ORS) — Vietnam Local Deployment & Web UI

**Language:** **English** | [Tiếng Việt](README.vi.md)

A ready-to-use local deployment of **openrouteservice v10.1.1** configured with OpenStreetMap data for Vietnam (`vietnam-latest.osm.pbf`). It supports two deployment options (**Docker Compose** and **native Linux without Docker**), a CLI API test suite (`test_ors.py`), and **ORS Studio** (`ors_web_ui/`) — an MVC Web UI integrated with **Leaflet Map** for interactive API testing.

---

## 1. Project Structure

```text
openrouteservice/
├── docker-compose.yml                # ORS container configuration (v10.1.1, port 8082, JVM heap)
├── test_ors.py                       # Python CLI test script for 5 core ORS API v2 endpoints
├── .gitignore                        # Ignores map files, graphs, cache, logs, and build artifacts
├── README.md                         # Main documentation (English)
├── README.vi.md                      # Vietnamese documentation
├── ors-docker/                       # Bind-mounted to /home/ors inside the Docker container
│   ├── config/
│   │   ├── ors-config.yml            # Active ORS configuration file (Docker)
│   │   ├── example-ors-config.yml    # Full reference configuration (YAML)
│   │   └── example-ors-config.env    # Full reference configuration (ENV)
│   ├── files/
│   │   └── vietnam-latest.osm.pbf    # Vietnam OSM extract (~335 MB)
│   ├── graphs/                       # Routing graphs built from the PBF file
│   ├── elevation_cache/              # Cached SRTM elevation tiles (when elevation: true)
│   └── logs/
│       └── ors.log                   # ORS runtime logs
├── ors-linux/                        # Native Ubuntu/Debian installation & management scripts
│   ├── install.sh                    # Installs Temurin JDK 25, clones/builds ORS v10.1.1, downloads map, starts ORS
│   ├── start.sh                      # Starts ORS JAR (auto-tunes Xmx by host RAM, port 8082)
│   ├── stop.sh                       # Gracefully stops ORS (SIGTERM -> SIGKILL) and cleans up ors.pid
│   └── uninstall.sh                  # Removes ORS source/build/data and purges Temurin JDK 25
└── ors_web_ui/                       # ORS Studio — MVC Web UI + Leaflet Map (port 8000)
    ├── run.py                        # FastAPI/Uvicorn entry point
    ├── README.md                     # Web UI architecture & quick start
    └── app/
        ├── config.py                 # Default ORS URL (http://127.0.0.1:8082/ors/v2) & UI port (8000)
        ├── main.py                   # FastAPI application factory & static/router mounting
        ├── models/                   # Pydantic request/response schemas
        ├── services/                 # HTTP proxy client to ORS (avoids browser CORS)
        ├── controllers/              # Web HTML controller & /api/* proxy endpoints
        └── views/                    # Jinja2 HTML, CSS (Light/Dark), Frontend MVC JS + Leaflet
```

---

## 2. System Requirements

- **Docker deployment:** Docker Desktop (or Docker Engine + Docker Compose v2).
- **Native Linux deployment (no Docker):** Ubuntu / Debian (`apt-get`, `root`/`sudo` privileges, internet access to fetch JDK 25, ORS source, and map data).
- **RAM:** Minimum **4 GB** available (**8 GB – 16 GB** host RAM recommended).
  - Docker defaults to `XMS: 2g` and `XMX: 4g` (with `elevation: false`). If you enable `elevation: true`, increase `XMX` to `6g` or higher.
  - Native Linux (`ors-linux/start.sh`) automatically sets `ORS_XMX` from total host RAM (`>= 16 GB` → `12g`, `>= 8 GB` → `RAM - 2g`, `< 8 GB` → `4g`).
- **Disk space:** At least **3 GB** free (Docker) or **5+ GB** free (native Linux including source code, Maven cache, and build artifacts).
- **Python 3.12+** (tested on 3.12.10):
  - For `test_ors.py`: `requests`.
  - For `ors_web_ui/`: `fastapi`, `uvicorn`, `jinja2`, `requests`, `pydantic`.

---

## 3. Option 1: Docker Compose Deployment (`ors-docker/`)

### Step 1: Create data directories (if missing)

**Windows (PowerShell):**

```powershell
New-Item -ItemType Directory -Force -Path "ors-docker/config", "ors-docker/elevation_cache", "ors-docker/files", "ors-docker/graphs", "ors-docker/logs"
```

**Linux / macOS:**

```bash
mkdir -p ors-docker/config ors-docker/elevation_cache ors-docker/files ors-docker/graphs ors-docker/logs
```

### Step 2: Download the Vietnam OSM extract

1. Download `vietnam-latest.osm.pbf` from Geofabrik:
   - <https://download.geofabrik.de/asia/vietnam.html>
2. Place the file at:
   - `ors-docker/files/vietnam-latest.osm.pbf`

### Step 3: Review ORS configuration (`ors-docker/config/ors-config.yml`)

Current active configuration:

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

Key settings:

- `source_file`: Path to the `.osm.pbf` file inside the container (`/home/ors/files/...`).
- `elevation: false`: Disables 3D SRTM elevation data to save heap memory when building car routing graphs. Set to `true` for cycling/pedestrian slope calculations (and raise `XMX` in `docker-compose.yml`).
- `maximum_snapping_radius: 2000`: Allows snapping coordinates up to `2000 m` from the road network (matches `radiuses: [2000, 2000]` in `test_ors.py`).
- `isochrones.maximum_locations: 10`: Allows up to 10 center locations per isochrones request (ORS default is `2`).
- `isochrones.maximum_intervals: 3`: Allows up to 3 range intervals per isochrones request (ORS default is `1`).
- `profiles.driving-car.enabled: true`: Enables the `driving-car` profile.

> *Important:* ORS reads `ors-config.yml` only on startup. Whenever you edit `ors-docker/config/ors-config.yml`, restart the container (`docker compose restart ors-app`) for changes to take effect.
> *Note:* ORS v10.1.1 does not include a built-in `motorcycle` profile.

### Step 4: Review `docker-compose.yml`

Key settings under `services.ors-app`:

- `image: openrouteservice/openrouteservice:v10.1.1`
- `ports: "8082:8082"` (exposes the ORS API on host port `8082`) and `"9001:9001"` (monitoring)
- `ORS_CONFIG_LOCATION: /home/ors/config/ors-config.yml`
- `XMS: 2g` / `XMX: 4g`: Initial and maximum JVM heap size.
- `REBUILD_GRAPHS`:
  - `False`: Builds the graph only on first startup when `ors-docker/graphs/` is empty; subsequent restarts reload the existing graph quickly.
  - `True`: Deletes `ors-docker/graphs/*` and rebuilds from scratch on every container start (~10 minutes for Vietnam). **Only set to `True` when changing the `.osm.pbf` file or `build` settings**, then switch back to `False`.

### Step 5: Start, restart, and stop the container

Start in detached mode:

```bash
docker compose up -d
```

Follow graph build and startup logs:

```bash
docker compose logs -f ors-app
```

You can also inspect `ors-docker/logs/ors.log` directly. Building the Vietnam graph on the first run takes roughly **10–12 minutes**. Once `/health` returns `ready`, the API is ready to serve requests on port `8082`.

Restart after changing `ors-config.yml`:

```bash
docker compose restart ors-app
```

Stop the container:

```bash
docker compose down
```

---

## 4. Option 2: Native Linux Installation (`ors-linux/`)

Use this option to run ORS directly on an **Ubuntu / Debian** host without Docker. The scripts in `ors-linux/` install **Temurin Java 25**, clone `openrouteservice v10.1.1`, build `ors-api/target/ors.jar`, download the Vietnam map, and generate a default config (`port: 8082`, `isochrones.maximum_locations: 10`, `maximum_intervals: 3`).

### Step 1: Make scripts executable and run the installer

```bash
chmod +x ors-linux/*.sh
sudo bash ors-linux/install.sh
```

> *Note:* `start.sh` runs in the foreground. To run it in the background on a server, use `nohup` or a `systemd` unit:
> ```bash
> nohup bash ors-linux/start.sh > ors-linux/logs/console.log 2>&1 &
> ```

### Step 2: Start, stop, and uninstall

- **Start ORS again after installation:**
  ```bash
  bash ors-linux/start.sh
  ```
  Override JVM heap settings via environment variables if needed:
  ```bash
  ORS_XMS=2g ORS_XMX=6g bash ors-linux/start.sh
  ```
- **Stop ORS:**
  ```bash
  bash ors-linux/stop.sh
  ```
- **Uninstall completely** (stops ORS, removes cloned source/build/data in `ors-linux/` while preserving the 4 `.sh` scripts, and purges `temurin-25-jdk`):
  ```bash
  sudo bash ors-linux/uninstall.sh
  ```

---

## 5. Testing with ORS Studio Web UI (`ors_web_ui/`)

**ORS Studio** is a modern **MVC** web application built with **FastAPI + Jinja2** (backend) and **ES Modules + Leaflet + Google Fonts + Font Awesome 6** (frontend) to test ORS APIs visually on a map.

### Run the Web UI

```powershell
cd ors_web_ui
python run.py
```

Open in your browser: **<http://127.0.0.1:8000>**

### Key Features

- **Interactive Leaflet Map:** Click on the map to add waypoints, drag markers to adjust coordinates, read live `[lng, lat]` coordinates, switch basemaps (**Esri Satellite** default, OpenStreetMap, Carto Positron, Carto Dark).
- **5 API Modes:**
  - **Directions** (`POST /directions/{profile}` & `/geojson`): Route line rendering (supports both GeoJSON and Polyline5 JSON), alternative routes, distance/duration KPIs, and clickable turn-by-turn instructions.
  - **Matrix** (`POST /matrix/{profile}`): Distance & duration matrix tables + map connection lines.
  - **Isochrones** (`POST /isochrones/{profile}`): Multi-center reachability polygons with interval color legend and area (`km²`).
  - **Snap** (`POST /snap/{profile}`): Snaps arbitrary coordinates onto the nearest road segment and displays snap distance (`m`).
  - **Health & Raw** (`GET /health`, `GET /status`, custom `GET`/`POST`): Test any ORS endpoint or custom JSON payload (e.g., `avoid_polygons`, `avoid_features`, `round_trip`, `/export`).
- **Developer & UX Tools:** Editable Request JSON (edit & re-run), auto-generated `cURL` commands, Response JSON inspector, session request history, 5 Vietnam presets (Ho Chi Minh City & Hanoi), **Light / Dark** theme toggle, and **EN / VI** language switcher (defaults to English).

> *Note on ORS scope:* Standalone `ors-app` v10.1.1 provides `directions`, `matrix`, `isochrones`, `snap`, `export`, `health`, and `status`. Separate microservices such as Geocoding (Pelias), POIs, and VROOM Optimization are not part of the `ors-app` container.

---

## 6. Testing the API via CLI (`test_ors.py`)

Install the dependency (if not already installed):

```bash
pip install requests
```

Run the test script (targets `http://127.0.0.1:8082/ors/v2`):

```bash
python test_ors.py
```

The script sends 5 requests using sample coordinates in Ho Chi Minh City (`[lon, lat]`):

| Test | Method & Endpoint | Purpose |
| :--- | :--- | :--- |
| `HEALTH` | `GET /ors/v2/health` | Verifies service readiness (`"status": "ready"`) |
| `STATUS` | `GET /ors/v2/status` | Displays engine version, OSM date, and enabled profiles |
| `DIRECTIONS` | `POST /ors/v2/directions/driving-car` | Computes a car route between two points (`radiuses: [2000, 2000]`) |
| `MATRIX` | `POST /ors/v2/matrix/driving-car` | Computes a distance (`km`) and duration matrix |
| `ISOCHRONES` | `POST /ors/v2/isochrones/driving-car` | Computes `300s`, `600s`, and `900s` reachability polygons |

---

## 7. Main Endpoints

Once ORS is running on port `8082`:

- Health check: `http://localhost:8082/ors/v2/health`
- Engine status: `http://localhost:8082/ors/v2/status`
- Directions: `http://localhost:8082/ors/v2/directions/{profile}`
- Isochrones: `http://localhost:8082/ors/v2/isochrones/{profile}`
- Matrix: `http://localhost:8082/ors/v2/matrix/{profile}`
- Snap: `http://localhost:8082/ors/v2/snap/{profile}`
- Export: `http://localhost:8082/ors/v2/export/{profile}`
- Swagger UI: `http://localhost:8082/ors/swagger-ui`

---

## 8. Troubleshooting

### `Parameter 'locations=N' is out of range. Maximum possible value is 2.`
- **Cause:** `ors.endpoints.isochrones.maximum_locations` defaults to `2` in ORS, or `ors-config.yml` was edited without restarting ORS.
- **Fix:** Set `maximum_locations: 10` (or higher) in `ors-docker/config/ors-config.yml` (or `ors-linux/ors-config.yml`) and restart ORS (`docker compose restart ors-app`).

### `java.lang.OutOfMemoryError: Java heap space`
- **Cause:** `XMX` is too small for the PBF size (especially when `elevation: true` or multiple profiles are enabled).
- **Fix:**
  1. Increase `XMX` in `docker-compose.yml` (e.g., `6g` or `8g`), or keep `elevation: false` in `ors-docker/config/ors-config.yml`.
  2. Delete the incomplete graph directory (e.g., `ors-docker/graphs/driving-car` containing `gh.lock`) or temporarily set `REBUILD_GRAPHS: True` for the next startup.
  3. Recreate the container: `docker compose up -d --force-recreate`.

### `Connection refused` or `Timeout` when running `test_ors.py` or `ors_web_ui`
- Verify the container is running with `docker ps`.
- If the container just started and is still building the Vietnam graph, port `8082` will not serve routing requests until graph building finishes; monitor `ors-docker/logs/ors.log`.

### `example-heidelberg.test.pbf` reappears in `ors-docker/files/`
- This is default behavior in the `openrouteservice` Docker image `/entrypoint.sh`: on startup, if the sample file is missing, it copies it from inside the image into `/home/ors/files/`.
- It is only ~2.4 MB and **does not affect** ORS loading `vietnam-latest.osm.pbf`.
