/**
 * OrsApiModel (Frontend Model / Data Gateway)
 * Communicates with FastAPI MVC backend and builds ORS request payloads + cURL snippets.
 */
export class OrsApiModel {
  async fetchPresets() {
    const res = await fetch("/api/presets");
    if (!res.ok) throw new Error("Failed to load sample presets.");
    return res.json();
  }

  async searchPlaces(query, lang = "en") {
    const params = new URLSearchParams({ q: query, lang });
    const res = await fetch(`/api/geocode?${params.toString()}`);
    return res.json();
  }

  async checkHealth(baseUrl) {
    const params = new URLSearchParams({ base_url: baseUrl });
    const res = await fetch(`/api/health?${params.toString()}`);
    return res.json();
  }

  async checkStatus(baseUrl) {
    const params = new URLSearchParams({ base_url: baseUrl });
    const res = await fetch(`/api/status?${params.toString()}`);
    return res.json();
  }

  async executeDirections(baseUrl, profile, responseFormat, payload) {
    const res = await fetch("/api/directions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ base_url: baseUrl, profile, response_format: responseFormat, payload }),
    });
    return res.json();
  }

  async executeMatrix(baseUrl, profile, payload) {
    const res = await fetch("/api/matrix", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ base_url: baseUrl, profile, payload }),
    });
    return res.json();
  }

  async executeIsochrones(baseUrl, profile, payload) {
    const res = await fetch("/api/isochrones", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ base_url: baseUrl, profile, payload }),
    });
    return res.json();
  }

  async executeSnap(baseUrl, profile, responseFormat, payload) {
    const res = await fetch("/api/snap", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ base_url: baseUrl, profile, response_format: responseFormat, payload }),
    });
    return res.json();
  }

  async executeRaw(baseUrl, method, endpoint, payload) {
    const res = await fetch("/api/raw", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ base_url: baseUrl, method, endpoint, payload }),
    });
    return res.json();
  }

  buildCurlCommand(result) {
    if (!result) return "";
    if (result.method === "GET") {
      return `curl -X GET "${result.url}"`;
    }
    const body = JSON.stringify(result.request_payload || {}, null, 2);
    return `curl -X POST "${result.url}" \\\n  -H "Content-Type: application/json" \\\n  -d '${body}'`;
  }
}
