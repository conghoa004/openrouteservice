/**
 * AppState (Frontend Model)
 * Holds reactive UI state and notifies registered listeners on mutation.
 */
export class AppState {
  constructor(initialBaseUrl) {
    this.baseUrl = initialBaseUrl;
    this.activeTab = "directions"; // directions | matrix | isochrones | snap | raw
    this.profile = "driving-car";
    this.clickToAdd = true;
    this.theme = localStorage.getItem("ors_studio_theme") || "light";
    this.lang = localStorage.getItem("ors_studio_lang") || "en";

    // Default HCM points matching test_ors.py
    this.points = [
      { lng: 106.7009, lat: 10.7769, label: "Start (District 1)" },
      { lng: 106.6817, lat: 10.7626, label: "End (District 3)" },
    ];

    this.presets = [];
    this.lastResult = null;
    this.history = [];
    this._listeners = new Set();
  }

  subscribe(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  notify(reason = "update") {
    for (const listener of this._listeners) {
      listener(this, reason);
    }
  }

  setBaseUrl(url) {
    this.baseUrl = url.trim();
    this.notify("baseUrl");
  }

  setActiveTab(tab) {
    this.activeTab = tab;
    this.notify("tab");
  }

  setProfile(profile) {
    this.profile = profile;
    this.notify("profile");
  }

  setLang(lang) {
    this.lang = lang === "vi" ? "vi" : "en";
    localStorage.setItem("ors_studio_lang", this.lang);
    this.notify("lang");
  }

  setPoints(points) {
    this.points = points.map((p) => ({
      lng: Number(Number(p.lng).toFixed(6)),
      lat: Number(Number(p.lat).toFixed(6)),
      label: p.label || "",
    }));
    this.notify("points");
  }

  addPoint(lng, lat, label = "") {
    this.points.push({
      lng: Number(Number(lng).toFixed(6)),
      lat: Number(Number(lat).toFixed(6)),
      label,
    });
    this.notify("points");
  }

  updatePoint(index, lng, lat) {
    if (!this.points[index]) return;
    this.points[index].lng = Number(Number(lng).toFixed(6));
    this.points[index].lat = Number(Number(lat).toFixed(6));
    this.notify("points");
  }

  removePoint(index) {
    this.points.splice(index, 1);
    this.notify("points");
  }

  reversePoints() {
    this.points.reverse();
    this.notify("points");
  }

  clearPoints() {
    this.points = [];
    this.notify("points");
  }

  setResult(result) {
    this.lastResult = result;
    this.history.unshift({
      id: Date.now(),
      timestamp: new Date().toLocaleTimeString("en-US"),
      tab: this.activeTab,
      profile: this.profile,
      result,
    });
    if (this.history.length > 30) {
      this.history.pop();
    }
    this.notify("result");
  }

  clearHistory() {
    this.history = [];
    this.notify("history");
  }
}
