import { translate } from "../models/I18n.js";

/**
 * InspectorView (Frontend View)
 * Renders response KPIs, Turn-by-turn directions, Matrix table, Isochrones summary,
 * Snap distances, editable Request JSON, cURL command, Response JSON, and History.
 */
export class InspectorView {
  constructor() {
    this.panelEl = document.getElementById("inspector-panel");
    this.metaEl = document.getElementById("response-meta");
    this.tabButtons = document.querySelectorAll("#inspector-tabs .ins-tab");
    this.panes = {
      summary: document.getElementById("ins-summary"),
      request: document.getElementById("ins-request"),
      response: document.getElementById("ins-response"),
      history: document.getElementById("ins-history"),
    };

    this.editableRequestEl = document.getElementById("editable-request-json");
    this.curlPreviewEl = document.getElementById("curl-preview");
    this.responseJsonEl = document.getElementById("response-json-view");
    this.historyListEl = document.getElementById("history-list");
    this.historyCountEl = document.getElementById("history-count");

    this._bindInspectorTabs();
  }

  _bindInspectorTabs() {
    this.tabButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        this.switchTab(btn.dataset.insTab);
      });
    });
  }

  switchTab(tabKey) {
    this.tabButtons.forEach((b) => b.classList.toggle("active", b.dataset.insTab === tabKey));
    Object.entries(this.panes).forEach(([k, el]) => el.classList.toggle("hidden", k !== tabKey));
  }

  toggleVisibility() {
    this.panelEl.classList.toggle("hidden");
  }

  renderHealthStatus(result, lang = "en") {
    const dot = document.getElementById("health-dot");
    const text = document.getElementById("health-text");
    if (result?.ok) {
      dot.className = "status-dot status-ok";
      text.textContent = translate(lang, "status.ready", { ms: result.elapsed_ms });
    } else {
      dot.className = "status-dot status-err";
      text.textContent = translate(lang, "status.disconnected");
    }
  }

  renderResult(tab, result, curlCommand, { onStepClick, lang = "en" }) {
    if (!result) return;

    const badgeClass = result.ok ? "badge-success" : "badge-danger";
    const statusText = result.ok
      ? `${result.status_code} OK`
      : translate(lang, "status.error", { code: result.status_code });
    this.metaEl.innerHTML = `
      <span class="badge ${badgeClass}">${statusText}</span>
      <span class="badge badge-neutral">${result.elapsed_ms} ms</span>
      <span class="meta-text mono">${result.method} ${this._shortUrl(result.url)}</span>
    `;

    this.editableRequestEl.value = JSON.stringify(result.request_payload || {}, null, 2);
    this.curlPreviewEl.textContent = curlCommand;
    this.responseJsonEl.textContent = JSON.stringify(result.response_data ?? { error: result.error }, null, 2);

    this._renderSummary(tab, result, onStepClick, lang);
  }

  renderHistory(history, onReplay, lang = "en") {
    this.historyCountEl.textContent = String(history.length);
    if (history.length === 0) {
      this.historyListEl.innerHTML = `<div class="empty-state"><p>${translate(lang, "ins.histEmpty")}</p></div>`;
      return;
    }

    this.historyListEl.innerHTML = "";
    history.forEach((entry) => {
      const { result } = entry;
      const item = document.createElement("div");
      item.className = "history-item";
      item.innerHTML = `
        <div class="history-top">
          <span class="badge ${result.ok ? "badge-success" : "badge-danger"}">${result.status_code}</span>
          <span class="mono" style="font-size:11px; flex:1">${result.method} ${this._shortUrl(result.url)}</span>
          <span class="meta-text">${result.elapsed_ms} ms</span>
        </div>
        <div class="meta-text">${entry.timestamp} • ${entry.tab.toUpperCase()} (${entry.profile})</div>
      `;
      item.addEventListener("click", () => onReplay(entry));
      this.historyListEl.appendChild(item);
    });
  }

  _renderSummary(tab, result, onStepClick, lang = "en") {
    const pane = this.panes.summary;
    if (!result.ok) {
      const errDetail = result.response_data?.error?.message || result.error || translate(lang, "sum.reqFailed");
      pane.innerHTML = `
        <div class="panel-block" style="border-color: var(--danger)">
          <h4 class="danger-text" style="margin:0 0 6px 0"><i class="fa-solid fa-circle-xmark"></i> ${translate(lang, "sum.apiError")}</h4>
          <p style="margin:0">${this._escapeHtml(String(errDetail))}</p>
        </div>
        <pre class="code-block mono">${this._escapeHtml(JSON.stringify(result.response_data, null, 2))}</pre>
      `;
      return;
    }

    const data = result.response_data;

    if (tab === "directions") {
      this._renderDirectionsSummary(pane, data, onStepClick, lang);
    } else if (tab === "matrix") {
      this._renderMatrixSummary(pane, data, lang);
    } else if (tab === "isochrones") {
      this._renderIsochronesSummary(pane, data, lang);
    } else if (tab === "snap") {
      this._renderSnapSummary(pane, data, lang);
    } else {
      pane.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-icon green"><i class="fa-solid fa-check"></i></div>
            <div><div class="kpi-label">HTTP Status</div><div class="kpi-value">${result.status_code}</div></div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon blue"><i class="fa-solid fa-bolt"></i></div>
            <div><div class="kpi-label">Latency</div><div class="kpi-value">${result.elapsed_ms} ms</div></div>
          </div>
        </div>
        <pre class="code-block mono">${this._escapeHtml(JSON.stringify(data, null, 2))}</pre>
      `;
    }
  }

  _renderDirectionsSummary(pane, data, onStepClick, lang = "en") {
    let summary = null;
    let segments = [];
    let coords = [];

    if (data.type === "FeatureCollection" && data.features?.[0]) {
      const feat = data.features[0];
      summary = feat.properties?.summary;
      segments = feat.properties?.segments || [];
      coords = feat.geometry?.coordinates || [];
    } else if (data.routes?.[0]) {
      summary = data.routes[0].summary;
      segments = data.routes[0].segments || [];
    }

    if (!summary) {
      pane.innerHTML = `<pre class="code-block mono">${this._escapeHtml(JSON.stringify(data, null, 2))}</pre>`;
      return;
    }

    const distKm = summary.distance > 100 ? (summary.distance / 1000).toFixed(2) : summary.distance;
    const durationMin = (summary.duration / 60).toFixed(1);

    let html = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-icon blue"><i class="fa-solid fa-road"></i></div>
          <div>
            <div class="kpi-label">${translate(lang, "sum.distance")}</div>
            <div class="kpi-value">${distKm} km</div>
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon green"><i class="fa-solid fa-stopwatch"></i></div>
          <div>
            <div class="kpi-label">${translate(lang, "sum.estDuration")}</div>
            <div class="kpi-value">${durationMin} ${translate(lang, "map.min")}</div>
          </div>
        </div>
      </div>
      <div class="code-title"><i class="fa-solid fa-signs-post"></i> ${translate(lang, "sum.stepsTitle")}</div>
      <div class="steps-list" id="dir-steps-list"></div>
    `;
    pane.innerHTML = html;

    const stepsContainer = pane.querySelector("#dir-steps-list");
    const steps = segments.flatMap((s) => s.steps || []);
    if (steps.length === 0) {
      stepsContainer.innerHTML = `<div class="meta-text">${translate(lang, "sum.noSteps")}</div>`;
      return;
    }

    steps.forEach((step, idx) => {
      const card = document.createElement("div");
      card.className = "step-card";
      card.innerHTML = `
        <div class="step-left">
          <span class="step-num">${idx + 1}</span>
          <span>${this._escapeHtml(step.instruction || translate(lang, "sum.continue"))}</span>
        </div>
        <div class="step-dist">${step.distance != null ? `${Math.round(step.distance)} m` : ""}</div>
      `;
      card.addEventListener("click", () => {
        const wpIdx = step.way_points?.[0];
        if (wpIdx != null && coords[wpIdx] && onStepClick) {
          onStepClick(coords[wpIdx][1], coords[wpIdx][0]);
        }
      });
      stepsContainer.appendChild(card);
    });
  }

  _renderMatrixSummary(pane, data, lang = "en") {
    const durations = data.durations || [];
    const distances = data.distances || [];
    const units = data.metadata?.query?.units || "km";

    const renderTable = (title, matrix, formatter) => {
      if (!matrix.length) return "";
      const headers = matrix[0].map((_, j) => `<th>${translate(lang, "sum.dest")} ${j + 1}</th>`).join("");
      const rows = matrix
        .map(
          (row, i) =>
            `<tr><th>${translate(lang, "sum.source")} ${i + 1}</th>${row.map((val, j) => `<td class="${i === j ? "diag" : ""}">${formatter(val)}</td>`).join("")}</tr>`
        )
        .join("");
      return `
        <div class="code-title">${title}</div>
        <div class="matrix-table-wrap">
          <table class="matrix-table">
            <thead><tr><th>#</th>${headers}</tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;
    };

    const minUnit = lang === "vi" ? "p" : "m";
    pane.innerHTML =
      renderTable(`<i class="fa-regular fa-clock"></i> ${translate(lang, "sum.travelDuration")}`, durations, (v) => (v == null ? "—" : `${(v / 60).toFixed(1)}${minUnit}`)) +
      renderTable(`<i class="fa-solid fa-ruler-horizontal"></i> ${translate(lang, "map.distance")} (${units})`, distances, (v) => (v == null ? "—" : `${Number(v).toFixed(2)}`));
  }

  _renderIsochronesSummary(pane, data, lang = "en") {
    const features = data.features || [];
    if (!features.length) {
      pane.innerHTML = `<div class="meta-text">${translate(lang, "sum.noIso")}</div>`;
      return;
    }
    const cards = features
      .map((f) => {
        const val = f.properties?.value;
        const areaKm2 = f.properties?.area ? (f.properties.area / 1_000_000).toFixed(2) : "—";
        const reach = f.properties?.reachfactor != null ? f.properties.reachfactor.toFixed(2) : "—";
        const label = val >= 60 ? `${Math.round(val / 60)} ${translate(lang, "map.min")} (${val}s)` : `${val}`;
        return `
          <div class="kpi-card">
            <div class="kpi-icon violet"><i class="fa-solid fa-draw-polygon"></i></div>
            <div>
              <div class="kpi-label">${translate(lang, "sum.range")} ${label}</div>
              <div class="kpi-value">${areaKm2} km²</div>
              <div class="meta-text">Reach: ${reach}</div>
            </div>
          </div>
        `;
      })
      .join("");
    pane.innerHTML = `<div class="kpi-grid">${cards}</div>`;
  }

  _renderSnapSummary(pane, data, lang = "en") {
    const locations = data.locations || data.features || [];
    const items = locations
      .map((loc, idx) => {
        const coord = loc?.location || loc?.geometry?.coordinates;
        const dist = loc?.snapped_distance ?? loc?.properties?.snapped_distance;
        return `
          <div class="step-card">
            <div>
              <strong>${translate(lang, "map.point")} #${idx + 1}</strong><br/>
              <span class="mono" style="font-size:11.5px">${coord ? `[${coord[0].toFixed(6)}, ${coord[1].toFixed(6)}]` : translate(lang, "sum.noRoad")}</span>
            </div>
            <div class="step-dist">${dist != null ? `${dist.toFixed(1)} m` : "—"}</div>
          </div>
        `;
      })
      .join("");
    pane.innerHTML = `<div class="code-title">${translate(lang, "sum.snapTitle")}</div><div class="steps-list">${items}</div>`;
  }

  _shortUrl(url) {
    return String(url || "").replace(/^https?:\/\/[^/]+/, "");
  }

  _escapeHtml(str) {
    return str
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  }
}
