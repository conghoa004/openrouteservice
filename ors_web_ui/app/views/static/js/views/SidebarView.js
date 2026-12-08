import { translate } from "../models/I18n.js";

/**
 * SidebarView (Frontend View)
 * Manages the left-hand request builder panel, API tabs, coordinates list, and presets.
 */
export class SidebarView {
  constructor() {
    this.tabButtons = document.querySelectorAll("#api-tabs .tab-btn");
    this.profileSection = document.getElementById("profile-section");
    this.pointsSection = document.getElementById("points-section");
    this.pointsListEl = document.getElementById("points-list");
    this.pointsCountEl = document.getElementById("points-count");
    this.profileSelect = document.getElementById("ors-profile");
    this.presetSelect = document.getElementById("preset-select");
    this.runButton = document.getElementById("btn-run-test");
    this.runSpinner = document.getElementById("run-spinner");
    this.runLabel = document.getElementById("run-btn-label");

    this.optionPanes = {
      directions: document.getElementById("options-directions"),
      matrix: document.getElementById("options-matrix"),
      isochrones: document.getElementById("options-isochrones"),
      snap: document.getElementById("options-snap"),
      raw: document.getElementById("options-raw"),
    };
  }

  renderTabs(activeTab) {
    this.tabButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === activeTab);
    });

    Object.entries(this.optionPanes).forEach(([key, el]) => {
      el.classList.toggle("hidden", key !== activeTab);
    });

    const isRaw = activeTab === "raw";
    this.profileSection.classList.toggle("hidden", isRaw);
    this.pointsSection.classList.toggle("hidden", isRaw);
  }

  renderPoints(points, activeTab, { onChangePoint, onRemovePoint, lang = "en" }) {
    this.pointsCountEl.textContent = String(points.length);
    if (points.length === 0) {
      this.pointsListEl.innerHTML = `<div class="block-hint">${translate(lang, "points.empty")}</div>`;
      return;
    }

    this.pointsListEl.innerHTML = "";
    points.forEach((pt, idx) => {
      let badgeColor = "#2563eb";
      let badgeText = String(idx + 1);
      if (activeTab === "directions") {
        if (idx === 0) {
          badgeColor = "#10b981";
          badgeText = "S";
        } else if (idx === points.length - 1 && points.length > 1) {
          badgeColor = "#ef4444";
          badgeText = "E";
        }
      } else if (activeTab === "isochrones") {
        badgeColor = "#8b5cf6";
        badgeText = `<i class="fa-solid fa-bullseye"></i>`;
      } else if (activeTab === "matrix") {
        badgeColor = "#f59e0b";
      } else if (activeTab === "snap") {
        badgeColor = "#06b6d4";
      }

      const row = document.createElement("div");
      row.className = "point-item";
      row.innerHTML = `
        <div class="point-badge" style="background:${badgeColor}">${badgeText}</div>
        <div class="point-inputs">
          <input type="number" step="0.00001" class="point-coord-input" data-axis="lng" value="${pt.lng}" title="Longitude (Kinh độ)" />
          <input type="number" step="0.00001" class="point-coord-input" data-axis="lat" value="${pt.lat}" title="Latitude (Vĩ độ)" />
        </div>
        <button type="button" class="btn btn-ghost btn-xs danger-text" title="${translate(lang, "title.removePoint")}"><i class="fa-solid fa-xmark"></i></button>
      `;

      const lngInput = row.querySelector('[data-axis="lng"]');
      const latInput = row.querySelector('[data-axis="lat"]');
      const removeBtn = row.querySelector("button");

      const emitChange = () => {
        const lng = parseFloat(lngInput.value);
        const lat = parseFloat(latInput.value);
        if (!Number.isNaN(lng) && !Number.isNaN(lat)) {
          onChangePoint(idx, lng, lat);
        }
      };

      lngInput.addEventListener("change", emitChange);
      latInput.addEventListener("change", emitChange);
      removeBtn.addEventListener("click", () => onRemovePoint(idx));

      this.pointsListEl.appendChild(row);
    });
  }

  renderPresets(presets, lang = "en") {
    this.presetSelect.innerHTML = `<option value="">${translate(lang, "preset.placeholder")}</option>`;
    presets.forEach((p) => {
      const opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = p.name;
      this.presetSelect.appendChild(opt);
    });
  }

  setLoading(isLoading, lang = "en") {
    this.runButton.disabled = isLoading;
    this.runSpinner.classList.toggle("hidden", !isLoading);
    this.runLabel.innerHTML = isLoading
      ? translate(lang, "btn.calling")
      : `<i class="fa-solid fa-play"></i> <span>${translate(lang, "btn.run")}</span>`;
  }

  /**
   * Read form options and assemble request metadata + payload for current active tab.
   */
  collectRequestConfig(state) {
    const coords = state.points.map((p) => [p.lng, p.lat]);

    if (state.activeTab === "directions") {
      const format = document.getElementById("dir-format").value;
      const radius = Number(document.getElementById("dir-radius").value) || 2000;
      const alternatives = Number(document.getElementById("dir-alternatives").value) || 0;
      const payload = {
        coordinates: coords,
        radiuses: coords.map(() => radius),
        preference: document.getElementById("dir-preference").value,
        units: document.getElementById("dir-units").value,
        instructions: document.getElementById("dir-instructions").checked,
        language: document.getElementById("dir-language").value,
      };
      if (alternatives > 0 && coords.length === 2) {
        payload.alternative_routes = { target_count: alternatives };
      }
      return { tab: "directions", format, payload };
    }

    if (state.activeTab === "matrix") {
      const metrics = [];
      if (document.getElementById("mat-metric-distance").checked) metrics.push("distance");
      if (document.getElementById("mat-metric-duration").checked) metrics.push("duration");
      if (metrics.length === 0) metrics.push("duration");
      return {
        tab: "matrix",
        payload: {
          locations: coords,
          metrics,
          units: document.getElementById("mat-units").value,
          resolve_locations: document.getElementById("mat-resolve").value === "true",
        },
      };
    }

    if (state.activeTab === "isochrones") {
      const rawRange = document.getElementById("iso-range").value;
      const range = rawRange
        .split(",")
        .map((v) => Number(v.trim()))
        .filter((v) => !Number.isNaN(v) && v > 0);
      return {
        tab: "isochrones",
        payload: {
          locations: coords,
          range: range.length ? range : [300, 600, 900],
          range_type: document.getElementById("iso-range-type").value,
          smoothing: Number(document.getElementById("iso-smoothing").value) || 25,
          attributes: ["area", "reachfactor"],
        },
      };
    }

    if (state.activeTab === "snap") {
      return {
        tab: "snap",
        format: document.getElementById("snap-format").value,
        payload: {
          locations: coords,
          radius: Number(document.getElementById("snap-radius").value) || 2000,
        },
      };
    }

    // Raw tab
    const method = document.getElementById("raw-method").value;
    const endpoint = document.getElementById("raw-endpoint").value.trim() || "/health";
    let payload = null;
    if (method === "POST") {
      const rawText = document.getElementById("raw-body").value.trim();
      payload = rawText ? JSON.parse(rawText) : {};
    }
    return { tab: "raw", method, endpoint, payload };
  }
}
