import { translate } from "../models/I18n.js";

/**
 * MapView (Frontend View)
 * Encapsulates all Leaflet map rendering, tile layers, interactive markers,
 * Polyline5 decoding, GeoJSON routes, Isochrones, Matrix lines, and Snap overlays.
 */
export class MapView {
  constructor(containerId) {
    this.map = L.map(containerId, { zoomControl: true }).setView([10.771, 106.695], 14);

    this.baseLayers = {
      osm: L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap contributors",
      }),
      "carto-light": L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap &copy; CARTO",
      }),
      "carto-dark": L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap &copy; CARTO",
      }),
      "esri-sat": L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 19, attribution: "Tiles &copy; Esri" }
      ),
    };

    this.currentBaseLayerKey = "esri-sat";
    this.baseLayers["esri-sat"].addTo(this.map);

    this.markersLayer = L.layerGroup().addTo(this.map);
    this.resultsLayer = L.layerGroup().addTo(this.map);
    this.highlightLayer = L.layerGroup().addTo(this.map);
    this.searchLayer = L.layerGroup().addTo(this.map);

    this.legendEl = document.getElementById("map-legend");
    this.cursorCoordsEl = document.getElementById("cursor-coords");
    this.onMapClickCallback = null;
    this.onMarkerDragCallback = null;

    document.querySelectorAll(".map-overlay, .map-search-wrap, .map-toolbar").forEach((el) => {
      L.DomEvent.disableClickPropagation(el);
      L.DomEvent.disableScrollPropagation(el);
    });

    this._bindMapEvents();
  }

  _bindMapEvents() {
    this.map.on("mousemove", (e) => {
      const lng = e.latlng.lng.toFixed(5);
      const lat = e.latlng.lat.toFixed(5);
      this.cursorCoordsEl.textContent = `ORS [lng, lat]: ${lng}, ${lat}`;
    });

    this.map.on("click", (e) => {
      if (this.onMapClickCallback) {
        this.onMapClickCallback(e.latlng.lng, e.latlng.lat);
      }
    });
  }

  onMapClick(cb) {
    this.onMapClickCallback = cb;
  }

  onMarkerDrag(cb) {
    this.onMarkerDragCallback = cb;
  }

  setBaseLayer(key) {
    if (!this.baseLayers[key] || key === this.currentBaseLayerKey) return;
    this.map.removeLayer(this.baseLayers[this.currentBaseLayerKey]);
    this.baseLayers[key].addTo(this.map);
    this.currentBaseLayerKey = key;
  }

  renderMarkers(points, activeTab, lang = "en") {
    this.markersLayer.clearLayers();
    points.forEach((pt, idx) => {
      let color = "#2563eb";
      let text = String(idx + 1);
      if (activeTab === "directions") {
        if (idx === 0) {
          color = "#10b981";
          text = "S";
        } else if (idx === points.length - 1 && points.length > 1) {
          color = "#ef4444";
          text = "E";
        }
      } else if (activeTab === "isochrones") {
        color = "#8b5cf6";
        text = `<i class="fa-solid fa-bullseye"></i>`;
      } else if (activeTab === "matrix") {
        color = "#f59e0b";
      } else if (activeTab === "snap") {
        color = "#06b6d4";
      }

      const icon = L.divIcon({
        className: "ors-custom-icon",
        html: `<div class="ors-marker-pin" style="background:${color}"><span>${text}</span></div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 28],
        popupAnchor: [0, -28],
      });

      const marker = L.marker([pt.lat, pt.lng], { icon, draggable: true });
      marker.bindPopup(
        `<strong>${pt.label || `${translate(lang, "map.point")} ${idx + 1}`}</strong><br/><code>[${pt.lng}, ${pt.lat}]</code>`
      );
      marker.on("dragend", (ev) => {
        const pos = ev.target.getLatLng();
        if (this.onMarkerDragCallback) {
          this.onMarkerDragCallback(idx, pos.lng, pos.lat);
        }
      });
      marker.addTo(this.markersLayer);
    });
  }

  clearResults() {
    this.resultsLayer.clearLayers();
    this.highlightLayer.clearLayers();
    this.legendEl.classList.add("hidden");
    this.legendEl.innerHTML = "";
  }

  /**
   * Render ORS response onto Leaflet based on active tab / response structure.
   */
  renderApiResult(tab, result, points, lang = "en") {
    this.clearResults();
    if (!result || !result.ok || !result.response_data) return;

    const data = result.response_data;

    if (tab === "directions") {
      this._renderDirections(data, lang);
    } else if (tab === "isochrones") {
      this._renderIsochrones(data, lang);
    } else if (tab === "matrix") {
      this._renderMatrix(data, points, lang);
    } else if (tab === "snap") {
      this._renderSnap(data, points, lang);
    } else if (data.type === "FeatureCollection") {
      const layer = L.geoJSON(data, {
        style: { color: "#2563eb", weight: 5, opacity: 0.85 },
      }).addTo(this.resultsLayer);
      this._safeFitBounds(layer.getBounds());
    }
  }

  _renderDirections(data, lang = "en") {
    const palette = ["#2563eb", "#0ea5e9", "#8b5cf6"];

    // GeoJSON FeatureCollection (/directions/{profile}/geojson)
    if (data.type === "FeatureCollection" && Array.isArray(data.features)) {
      const group = L.featureGroup();
      data.features.forEach((feature, idx) => {
        const color = palette[idx % palette.length];
        const isPrimary = idx === 0;
        const layer = L.geoJSON(feature, {
          style: {
            color,
            weight: isPrimary ? 6 : 4,
            opacity: isPrimary ? 0.9 : 0.65,
            dashArray: isPrimary ? null : "8 6",
          },
        });
        const summary = feature.properties?.summary;
        if (summary) {
          layer.bindPopup(
            `<strong>${translate(lang, "map.route")} ${idx + 1}</strong><br/>${translate(lang, "map.distance")}: ${(summary.distance / 1000).toFixed(2)} km<br/>${translate(lang, "map.duration")}: ${(summary.duration / 60).toFixed(1)} ${translate(lang, "map.min")}`
          );
        }
        layer.addTo(group);
      });
      group.addTo(this.resultsLayer);
      this._safeFitBounds(group.getBounds());
      return;
    }

    // Standard JSON (/directions/{profile}) with encoded polyline5
    if (Array.isArray(data.routes)) {
      const group = L.featureGroup();
      data.routes.forEach((route, idx) => {
        if (!route.geometry) return;
        const latlngs = this.decodePolyline(route.geometry, 5);
        const isPrimary = idx === 0;
        const line = L.polyline(latlngs, {
          color: palette[idx % palette.length],
          weight: isPrimary ? 6 : 4,
          opacity: isPrimary ? 0.9 : 0.65,
          dashArray: isPrimary ? null : "8 6",
        });
        line.addTo(group);
      });
      group.addTo(this.resultsLayer);
      this._safeFitBounds(group.getBounds());
    }
  }

  _renderIsochrones(data, lang = "en") {
    if (data.type !== "FeatureCollection" || !Array.isArray(data.features)) return;
    const colors = ["#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4"];
    const featuresSorted = [...data.features].sort(
      (a, b) => (b.properties?.value || 0) - (a.properties?.value || 0)
    );
    const uniqueValues = [...new Set(featuresSorted.map((f) => f.properties?.value))].sort((a, b) => (b || 0) - (a || 0));

    const legendSeen = new Set();
    const legendRows = [];
    const layer = L.geoJSON(
      { type: "FeatureCollection", features: featuresSorted },
      {
        style: (feature) => {
          const valIdx = uniqueValues.indexOf(feature.properties?.value);
          const color = colors[(valIdx >= 0 ? valIdx : 0) % colors.length];
          return {
            color,
            weight: 2,
            fillColor: color,
            fillOpacity: 0.24,
          };
        },
        onEachFeature: (feature, fLayer) => {
          const val = feature.properties?.value;
          const groupIdx = feature.properties?.group_index;
          const area = feature.properties?.area;
          const label = val >= 60 ? `${Math.round(val / 60)} ${translate(lang, "map.min")} (${val}s)` : `${val}`;
          const areaText = area ? `${(area / 1_000_000).toFixed(2)} km²` : "—";
          const centerTag = groupIdx != null ? ` (#${groupIdx + 1})` : "";
          fLayer.bindPopup(`<strong>Isochrone${centerTag}: ${label}</strong><br/>${translate(lang, "map.area")}: ${areaText}`);
          const valIdx = uniqueValues.indexOf(val);
          const color = colors[(valIdx >= 0 ? valIdx : 0) % colors.length];
          if (!legendSeen.has(val)) {
            legendSeen.add(val);
            legendRows.push(
              `<div class="legend-row"><span class="legend-swatch" style="background:${color}"></span><span>${label}</span></div>`
            );
          }
        },
      }
    ).addTo(this.resultsLayer);

    if (legendRows.length > 0) {
      this.legendEl.innerHTML = `<strong>${translate(lang, "map.isochrones")}</strong>${legendRows.join("")}`;
      this.legendEl.classList.remove("hidden");
    }
    this._safeFitBounds(layer.getBounds());
  }

  _renderMatrix(data, points, lang = "en") {
    const sources = data.sources || points.map((p) => ({ location: [p.lng, p.lat] }));
    const destinations = data.destinations || sources;
    const group = L.featureGroup();

    sources.forEach((src, i) => {
      if (!src?.location) return;
      destinations.forEach((dst, j) => {
        if (i === j || !dst?.location) return;
        const line = L.polyline(
          [
            [src.location[1], src.location[0]],
            [dst.location[1], dst.location[0]],
          ],
          { color: "#f59e0b", weight: 2.5, opacity: 0.7, dashArray: "6 6" }
        );
        const dist = data.distances?.[i]?.[j];
        const dur = data.durations?.[i]?.[j];
        line.bindPopup(
          `<strong>${translate(lang, "map.from")} #${i + 1} → #${j + 1}</strong><br/>${translate(lang, "map.distance")}: ${dist ?? "—"}<br/>${translate(lang, "map.duration")}: ${dur != null ? `${(dur / 60).toFixed(1)} ${translate(lang, "map.min")} (${dur}s)` : "—"}`
        );
        line.addTo(group);
      });
    });

    group.addTo(this.resultsLayer);
    this._safeFitBounds(group.getBounds());
  }

  _renderSnap(data, points, lang = "en") {
    const locations = data.locations || (Array.isArray(data.features) ? data.features : []);
    const group = L.featureGroup();

    locations.forEach((loc, idx) => {
      const snappedCoord = loc?.location || loc?.geometry?.coordinates;
      const dist = loc?.snapped_distance ?? loc?.properties?.snapped_distance;
      const orig = points[idx];
      if (!snappedCoord) return;

      const snappedLatLng = [snappedCoord[1], snappedCoord[0]];
      const snapMarker = L.circleMarker(snappedLatLng, {
        radius: 7,
        color: "#ffffff",
        weight: 2,
        fillColor: "#10b981",
        fillOpacity: 1,
      }).bindPopup(
        `<strong>Snapped #${idx + 1}</strong><br/><code>[${snappedCoord[0].toFixed(6)}, ${snappedCoord[1].toFixed(6)}]</code><br/>${translate(lang, "map.snapDist")}: ${dist != null ? `${dist.toFixed(1)} m` : "—"}`
      );
      snapMarker.addTo(group);

      if (orig) {
        L.polyline([[orig.lat, orig.lng], snappedLatLng], {
          color: "#06b6d4",
          weight: 2.5,
          dashArray: "4 4",
        }).addTo(group);
      }
    });

    group.addTo(this.resultsLayer);
    this._safeFitBounds(group.getBounds());
  }

  highlightCoordinates(lat, lng) {
    this.highlightLayer.clearLayers();
    const ring = L.circleMarker([lat, lng], {
      radius: 10,
      color: "#ef4444",
      weight: 3,
      fillColor: "#fde047",
      fillOpacity: 0.7,
    }).addTo(this.highlightLayer);
    this.map.panTo([lat, lng], { animate: true });
    return ring;
  }

  focusSearchedPlace(place, lang = "en", onAddWaypoint = null) {
    this.searchLayer.clearLayers();
    this.map.flyTo([place.lat, place.lng], 16, { duration: 0.7 });

    const marker = L.circleMarker([place.lat, place.lng], {
      radius: 9,
      color: "#ffffff",
      weight: 2.5,
      fillColor: "#0ea5e9",
      fillOpacity: 0.95,
    }).addTo(this.searchLayer);

    const wrap = document.createElement("div");
    wrap.innerHTML = `
      <strong>${place.short_name}</strong><br/>
      <span style="font-size:11px;opacity:0.8">${place.display_name}</span><br/>
      <code style="font-size:11px">[${place.lng}, ${place.lat}]</code>
      <div style="margin-top:8px">
        <button type="button" class="btn btn-primary btn-xs" id="popup-add-wp">
          <i class="fa-solid fa-plus"></i> ${translate(lang, "search.addWaypoint")}
        </button>
      </div>
    `;
    const btn = wrap.querySelector("#popup-add-wp");
    if (btn && onAddWaypoint) {
      btn.addEventListener("click", () => {
        onAddWaypoint(place);
        marker.closePopup();
        this.searchLayer.clearLayers();
      });
    }
    marker.bindPopup(wrap).openPopup();
  }

  clearSearchMarker() {
    this.searchLayer.clearLayers();
  }

  fitAll(points) {
    const bounds = L.latLngBounds();
    points.forEach((p) => bounds.extend([p.lat, p.lng]));
    this.resultsLayer.eachLayer((layer) => {
      if (typeof layer.getBounds === "function") {
        const b = layer.getBounds();
        if (b && b.isValid()) bounds.extend(b);
      }
    });
    this._safeFitBounds(bounds);
  }

  _safeFitBounds(bounds) {
    if (bounds && bounds.isValid()) {
      this.map.fitBounds(bounds, { padding: [45, 45], maxZoom: 16 });
    }
  }

  /**
   * Standard Google / ORS Encoded Polyline decoder.
   */
  decodePolyline(encoded, precision = 5) {
    const points = [];
    let index = 0;
    let lat = 0;
    let lng = 0;
    const factor = Math.pow(10, precision);

    while (index < encoded.length) {
      let b;
      let shift = 0;
      let result = 0;
      do {
        b = encoded.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const dlat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
      lat += dlat;

      shift = 0;
      result = 0;
      do {
        b = encoded.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const dlng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
      lng += dlng;

      points.push([lat / factor, lng / factor]);
    }
    return points;
  }
}
