import { translate } from "../models/I18n.js";

/**
 * AppController (Frontend Controller)
 * Coordinates AppState, OrsApiModel, MapView, SidebarView, and InspectorView.
 */
export class AppController {
  constructor(state, apiModel, mapView, sidebarView, inspectorView) {
    this.state = state;
    this.api = apiModel;
    this.mapView = mapView;
    this.sidebarView = sidebarView;
    this.inspectorView = inspectorView;
    this.lastHealthResult = null;
  }

  t(key, vars = {}) {
    return translate(this.state.lang, key, vars);
  }

  async init() {
    this._applyTheme(this.state.theme);
    this._applyLanguage(this.state.lang, false);
    this._bindStateSubscribers();
    this._bindDomEvents();
    this._bindMapEvents();

    // Initial render
    this.state.notify("init");

    // Load sample presets & ping ORS health
    try {
      const data = await this.api.fetchPresets();
      this.state.presets = data.presets || [];
      this.sidebarView.renderPresets(this.state.presets, this.state.lang);
    } catch (err) {
      this._toast(this.t("toast.presetErr"), "error");
    }

    this.checkServerHealth(false);
  }

  _bindStateSubscribers() {
    this.state.subscribe((state, reason) => {
      if (["init", "tab"].includes(reason)) {
        this.sidebarView.renderTabs(state.activeTab);
      }
      if (["init", "tab", "points", "lang"].includes(reason)) {
        this.sidebarView.renderPoints(state.points, state.activeTab, {
          onChangePoint: (idx, lng, lat) => state.updatePoint(idx, lng, lat),
          onRemovePoint: (idx) => state.removePoint(idx),
          lang: state.lang,
        });
        this.mapView.renderMarkers(state.points, state.activeTab, state.lang);
      }
      if (["result", "history", "lang"].includes(reason)) {
        this.inspectorView.renderHistory(
          state.history,
          (entry) => this._replayHistory(entry),
          state.lang
        );
      }
      if (reason === "lang") {
        this._applyLanguage(state.lang, true);
      }
    });
  }

  _bindMapEvents() {
    this.mapView.onMapClick((lng, lat) => {
      if (!this.state.clickToAdd || this.state.activeTab === "raw") return;
      this.state.addPoint(lng, lat);
    });

    this.mapView.onMarkerDrag((idx, lng, lat) => {
      this.state.updatePoint(idx, lng, lat);
    });
  }

  _bindDomEvents() {
    // Base URL input
    const baseUrlInput = document.getElementById("ors-base-url");
    baseUrlInput.addEventListener("change", () => {
      this.state.setBaseUrl(baseUrlInput.value);
      this.checkServerHealth(true);
    });

    // Check health button
    document.getElementById("btn-check-health").addEventListener("click", () => {
      this.state.setBaseUrl(baseUrlInput.value);
      this.checkServerHealth(true);
    });

    // API Tabs
    this.sidebarView.tabButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        this.state.setActiveTab(btn.dataset.tab);
        this.mapView.clearResults();
      });
    });

    // Profile selector
    this.sidebarView.profileSelect.addEventListener("change", (e) => {
      this.state.setProfile(e.target.value);
    });

    // Points management
    document.getElementById("btn-reverse-points").addEventListener("click", () => this.state.reversePoints());
    document.getElementById("btn-clear-points").addEventListener("click", () => {
      this.state.clearPoints();
      this.mapView.clearResults();
    });

    document.getElementById("btn-add-manual-point").addEventListener("click", () => this._addManualPoint());
    document.getElementById("manual-coord-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") this._addManualPoint();
    });

    // Map toolbar controls
    document.getElementById("chk-map-click-add").addEventListener("change", (e) => {
      this.state.clickToAdd = e.target.checked;
    });
    document.getElementById("map-baselayer").addEventListener("change", (e) => {
      this.mapView.setBaseLayer(e.target.value);
    });
    document.getElementById("btn-fit-bounds").addEventListener("click", () => {
      this.mapView.fitAll(this.state.points);
    });

    // Presets
    this.sidebarView.presetSelect.addEventListener("change", (e) => {
      const preset = this.state.presets.find((p) => p.id === e.target.value);
      if (!preset) return;
      this._applyPreset(preset);
    });

    // Quick Health & Status buttons
    document.getElementById("btn-quick-health").addEventListener("click", () => this._runRawDirect("GET", "/health", null));
    document.getElementById("btn-quick-status").addEventListener("click", () => this._runRawDirect("GET", "/status", null));

    // Primary Run button + Ctrl+Enter shortcut
    document.getElementById("btn-run-test").addEventListener("click", () => this.runActiveTest());
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        this.runActiveTest();
      }
    });

    // Inspector actions
    document.getElementById("btn-toggle-inspector").addEventListener("click", () => {
      this.inspectorView.toggleVisibility();
      setTimeout(() => this.mapView.map.invalidateSize(), 150);
    });

    // Language toggle (EN <-> VI)
    document.getElementById("btn-lang-toggle").addEventListener("click", () => {
      const nextLang = this.state.lang === "en" ? "vi" : "en";
      this.state.setLang(nextLang);
      const dirLangSelect = document.getElementById("dir-language");
      if (dirLangSelect) dirLangSelect.value = nextLang;
      this._toast(this.t("toast.langChanged"), "success");
    });

    // Theme toggle
    document.getElementById("btn-theme-toggle").addEventListener("click", () => {
      const next = this.state.theme === "light" ? "dark" : "light";
      this.state.theme = next;
      localStorage.setItem("ors_studio_theme", next);
      this._applyTheme(next);
    });

    document.getElementById("btn-copy-curl").addEventListener("click", () => {
      const text = this.inspectorView.curlPreviewEl.textContent;
      navigator.clipboard.writeText(text);
      this._toast(this.t("toast.copiedCurl"), "success");
    });

    document.getElementById("btn-copy-response").addEventListener("click", () => {
      const text = this.inspectorView.responseJsonEl.textContent;
      navigator.clipboard.writeText(text);
      this._toast(this.t("toast.copiedJson"), "success");
    });

    document.getElementById("btn-run-edited-json").addEventListener("click", () => this._runEditedRequestJson());
    document.getElementById("btn-clear-history").addEventListener("click", () => this.state.clearHistory());

    // Place Search on Map
    this._bindSearchEvents();
  }

  _bindSearchEvents() {
    const input = document.getElementById("map-search-input");
    const btnSearch = document.getElementById("btn-map-search");
    const btnClear = document.getElementById("btn-map-search-clear");
    const resultsEl = document.getElementById("map-search-results");
    const wrapEl = document.getElementById("map-search-wrap");

    input.addEventListener("input", () => {
      btnClear.classList.toggle("hidden", input.value.trim().length === 0);
    });

    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        this._performPlaceSearch();
      } else if (e.key === "Escape") {
        resultsEl.classList.add("hidden");
      }
    });

    btnSearch.addEventListener("click", () => this._performPlaceSearch());

    btnClear.addEventListener("click", () => {
      input.value = "";
      btnClear.classList.add("hidden");
      resultsEl.classList.add("hidden");
      resultsEl.innerHTML = "";
      this.mapView.clearSearchMarker();
    });

    document.addEventListener("click", (e) => {
      if (!wrapEl.contains(e.target)) {
        resultsEl.classList.add("hidden");
      }
    });
  }

  async _performPlaceSearch() {
    const input = document.getElementById("map-search-input");
    const resultsEl = document.getElementById("map-search-results");
    const query = input.value.trim();
    if (query.length < 2) return;

    resultsEl.classList.remove("hidden");
    resultsEl.innerHTML = `<div class="search-empty"><i class="fa-solid fa-spinner fa-spin"></i> ${this.t("search.searching")}</div>`;

    try {
      const data = await this.api.searchPlaces(query, this.state.lang);
      if (!data.ok) {
        resultsEl.innerHTML = `<div class="search-empty danger-text">${this.t("search.error", { err: data.error || "Error" })}</div>`;
        return;
      }

      const items = data.results || [];
      if (items.length === 0) {
        resultsEl.innerHTML = `<div class="search-empty">${this.t("search.empty")}</div>`;
        return;
      }

      resultsEl.innerHTML = "";
      items.forEach((place) => {
        const row = document.createElement("div");
        row.className = "search-result-item";
        row.innerHTML = `
          <div class="search-result-main">
            <div class="search-result-title"></div>
            <div class="search-result-sub"></div>
          </div>
          <button type="button" class="btn btn-secondary btn-xs" title="${this.t("search.addWaypoint")}">
            <i class="fa-solid fa-plus"></i>
          </button>
        `;
        row.querySelector(".search-result-title").textContent = place.short_name;
        row.querySelector(".search-result-sub").textContent = place.display_name;

        const addWaypoint = (p) => {
          if (this.state.activeTab === "raw") {
            this.state.setActiveTab("directions");
          }
          this.state.addPoint(p.lng, p.lat, p.short_name);
          this.mapView.fitAll(this.state.points);
          this._toast(this.t("search.added", { name: p.short_name }), "success");
        };

        row.querySelector(".search-result-main").addEventListener("click", () => {
          resultsEl.classList.add("hidden");
          this.mapView.focusSearchedPlace(place, this.state.lang, addWaypoint);
        });

        row.querySelector("button").addEventListener("click", (e) => {
          e.stopPropagation();
          resultsEl.classList.add("hidden");
          addWaypoint(place);
        });

        resultsEl.appendChild(row);
      });
    } catch (err) {
      resultsEl.innerHTML = `<div class="search-empty danger-text">${this.t("search.error", { err: err.message })}</div>`;
    }
  }

  _applyLanguage(lang, rerenderDynamic = true) {
    document.documentElement.lang = lang;
    const langLabel = document.getElementById("lang-label");
    if (langLabel) langLabel.textContent = lang.toUpperCase();

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = translate(lang, el.dataset.i18n);
    });
    document.querySelectorAll("[data-i18n-html]").forEach((el) => {
      el.innerHTML = translate(lang, el.dataset.i18nHtml);
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      el.placeholder = translate(lang, el.dataset.i18nPlaceholder);
    });
    document.querySelectorAll("[data-i18n-title]").forEach((el) => {
      el.title = translate(lang, el.dataset.i18nTitle);
    });

    const dirLangSelect = document.getElementById("dir-language");
    if (dirLangSelect && !rerenderDynamic) {
      dirLangSelect.value = lang;
    }

    if (rerenderDynamic) {
      if (this.lastHealthResult) {
        this.inspectorView.renderHealthStatus(this.lastHealthResult, lang);
      }
      if (this.state.lastResult) {
        const curl = this.api.buildCurlCommand(this.state.lastResult);
        this.inspectorView.renderResult(this.state.activeTab, this.state.lastResult, curl, {
          onStepClick: (lat, lng) => this.mapView.highlightCoordinates(lat, lng),
          lang,
        });
        this.mapView.renderApiResult(this.state.activeTab, this.state.lastResult, this.state.points, lang);
      }
    }
  }

  async checkServerHealth(showToast = true) {
    try {
      const res = await this.api.checkHealth(this.state.baseUrl);
      this.lastHealthResult = res;
      this.inspectorView.renderHealthStatus(res, this.state.lang);
      if (showToast) {
        this._toast(
          res.ok ? this.t("toast.healthOk", { ms: res.elapsed_ms }) : this.t("toast.healthErr", { err: res.error }),
          res.ok ? "success" : "error"
        );
      }
    } catch (err) {
      this.lastHealthResult = { ok: false };
      this.inspectorView.renderHealthStatus({ ok: false }, this.state.lang);
      if (showToast) this._toast(this.t("toast.healthCheckErr"), "error");
    }
  }

  async runActiveTest() {
    let config;
    try {
      config = this.sidebarView.collectRequestConfig(this.state);
    } catch (err) {
      this._toast(this.t("toast.invalidJson", { err: err.message }), "error");
      return;
    }

    if (config.tab === "directions" && this.state.points.length < 2) {
      this._toast(this.t("toast.need2Dir"), "error");
      return;
    }
    if (config.tab === "matrix" && this.state.points.length < 2) {
      this._toast(this.t("toast.need2Mat"), "error");
      return;
    }
    if (["isochrones", "snap"].includes(config.tab) && this.state.points.length < 1) {
      this._toast(this.t("toast.need1Pt"), "error");
      return;
    }

    this.sidebarView.setLoading(true, this.state.lang);
    try {
      let result;
      if (config.tab === "directions") {
        result = await this.api.executeDirections(this.state.baseUrl, this.state.profile, config.format, config.payload);
      } else if (config.tab === "matrix") {
        result = await this.api.executeMatrix(this.state.baseUrl, this.state.profile, config.payload);
      } else if (config.tab === "isochrones") {
        result = await this.api.executeIsochrones(this.state.baseUrl, this.state.profile, config.payload);
      } else if (config.tab === "snap") {
        result = await this.api.executeSnap(this.state.baseUrl, this.state.profile, config.format, config.payload);
      } else {
        result = await this.api.executeRaw(this.state.baseUrl, config.method, config.endpoint, config.payload);
      }

      this._handleApiResult(config.tab, result);
    } catch (err) {
      this._toast(this.t("toast.execErr", { err: err.message }), "error");
    } finally {
      this.sidebarView.setLoading(false, this.state.lang);
    }
  }

  async _runEditedRequestJson() {
    let customPayload;
    try {
      customPayload = JSON.parse(this.inspectorView.editableRequestEl.value);
    } catch (err) {
      this._toast(this.t("toast.invalidEditedJson", { err: err.message }), "error");
      return;
    }

    const tab = this.state.activeTab;
    this.sidebarView.setLoading(true, this.state.lang);
    try {
      let result;
      if (tab === "directions") {
        const format = document.getElementById("dir-format").value;
        result = await this.api.executeDirections(this.state.baseUrl, this.state.profile, format, customPayload);
      } else if (tab === "matrix") {
        result = await this.api.executeMatrix(this.state.baseUrl, this.state.profile, customPayload);
      } else if (tab === "isochrones") {
        result = await this.api.executeIsochrones(this.state.baseUrl, this.state.profile, customPayload);
      } else if (tab === "snap") {
        const format = document.getElementById("snap-format").value;
        result = await this.api.executeSnap(this.state.baseUrl, this.state.profile, format, customPayload);
      } else {
        const method = document.getElementById("raw-method").value;
        const endpoint = document.getElementById("raw-endpoint").value;
        result = await this.api.executeRaw(this.state.baseUrl, method, endpoint, customPayload);
      }
      this._handleApiResult(tab, result);
      this.inspectorView.switchTab("summary");
    } finally {
      this.sidebarView.setLoading(false, this.state.lang);
    }
  }

  async _runRawDirect(method, endpoint, payload) {
    document.getElementById("raw-method").value = method;
    document.getElementById("raw-endpoint").value = endpoint;
    this.sidebarView.setLoading(true, this.state.lang);
    try {
      const result = await this.api.executeRaw(this.state.baseUrl, method, endpoint, payload);
      this._handleApiResult("raw", result);
    } finally {
      this.sidebarView.setLoading(false, this.state.lang);
    }
  }

  _handleApiResult(tab, result) {
    this.state.setResult(result);
    const curl = this.api.buildCurlCommand(result);
    this.inspectorView.renderResult(tab, result, curl, {
      onStepClick: (lat, lng) => this.mapView.highlightCoordinates(lat, lng),
      lang: this.state.lang,
    });
    this.mapView.renderApiResult(tab, result, this.state.points, this.state.lang);
    if (!result.ok) {
      this._toast(this.t("toast.apiHttpErr", { code: result.status_code }), "error");
    }
  }

  _applyPreset(preset) {
    this.state.setActiveTab(preset.tab);
    this.state.setProfile(preset.profile || "driving-car");
    this.sidebarView.profileSelect.value = this.state.profile;

    if (preset.options?.range) {
      document.getElementById("iso-range").value = preset.options.range.join(", ");
    }
    if (preset.options?.range_type) {
      document.getElementById("iso-range-type").value = preset.options.range_type;
    }

    this.state.setPoints(preset.points || []);
    this.mapView.clearResults();
    this.mapView.fitAll(this.state.points);
    this._toast(this.t("toast.loadedPreset", { name: preset.name }), "success");
  }

  _replayHistory(entry) {
    this.state.setActiveTab(entry.tab);
    this.state.setProfile(entry.profile);
    this.sidebarView.profileSelect.value = entry.profile;
    const curl = this.api.buildCurlCommand(entry.result);
    this.inspectorView.renderResult(entry.tab, entry.result, curl, {
      onStepClick: (lat, lng) => this.mapView.highlightCoordinates(lat, lng),
      lang: this.state.lang,
    });
    this.mapView.renderApiResult(entry.tab, entry.result, this.state.points, this.state.lang);
    this.inspectorView.switchTab("summary");
  }

  _addManualPoint() {
    const input = document.getElementById("manual-coord-input");
    const parts = input.value.split(",").map((s) => Number(s.trim()));
    if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
      this._toast(this.t("toast.badCoord"), "error");
      return;
    }
    this.state.addPoint(parts[0], parts[1]);
    input.value = "";
    this.mapView.fitAll(this.state.points);
  }

  _applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const btn = document.getElementById("btn-theme-toggle");
    btn.innerHTML = theme === "dark" ? `<i class="fa-solid fa-sun"></i>` : `<i class="fa-solid fa-moon"></i>`;
  }

  _toast(message, type = "info") {
    const container = document.getElementById("toast-container");
    const el = document.createElement("div");
    el.className = `toast toast-${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3500);
  }
}
