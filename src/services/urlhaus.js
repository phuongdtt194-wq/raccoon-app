const config = require("../config");
const { fetchWithTimeout } = require("../util");

// URLhaus (abuse.ch). API hiện yêu cầu Auth-Key (tài khoản abuse.ch miễn phí).
// Docs: https://urlhaus-api.abuse.ch/

function authHeaders() {
  const h = { "content-type": "application/x-www-form-urlencoded" };
  if (config.urlhausKey) h["Auth-Key"] = config.urlhausKey;
  return h;
}

// Tra theo host (tên miền)
async function urlhausHost(host) {
  if (!config.has.urlhaus) return { enabled: false, reason: "Chưa cấu hình URLHAUS_AUTH_KEY" };
  try {
    const res = await fetchWithTimeout("https://urlhaus-api.abuse.ch/v1/host/", {
      method: "POST", headers: authHeaders(), body: new URLSearchParams({ host }).toString(),
    });
    if (!res.ok) return { enabled: true, error: "urlhaus_http_" + res.status };
    const j = await res.json();
    if (j.query_status !== "ok") return { enabled: true, found: false, status: j.query_status };
    const urls = j.urls || [];
    return {
      enabled: true, found: true,
      total: urls.length,
      online: urls.filter((u) => u.url_status === "online").length,
      tags: [...new Set(urls.flatMap((u) => u.tags || []))].slice(0, 12),
      urls: urls.slice(0, 20).map((u) => ({ url: u.url, status: u.url_status, threat: u.threat, added: u.date_added })),
    };
  } catch (e) {
    return { enabled: true, error: String(e && e.message || e) };
  }
}

// Gửi 1 URL độc hại vào URLhaus (có người duyệt trước — không gọi hàng loạt tự động).
async function urlhausSubmit({ url, threat = "malware_download", tags = [], anonymous = false }) {
  if (!config.has.urlhaus) return { ok: false, reason: "Chưa cấu hình URLHAUS_AUTH_KEY" };
  try {
    const payload = {
      token: config.urlhausKey,
      anonymous: anonymous ? "1" : "0",
      submission: JSON.stringify([{ url, threat, tags }]),
    };
    const res = await fetchWithTimeout("https://urlhaus.abuse.ch/api/", {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(payload).toString(),
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, response: text.slice(0, 500) };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

module.exports = { urlhausHost, urlhausSubmit };
