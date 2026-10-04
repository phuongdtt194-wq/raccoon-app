const config = require("../config");
const { fetchWithTimeout } = require("../util");

// Triage sandbox qua urlscan.io — nộp URL để quét, chờ kết quả, trả về hành vi quan sát được.
// Docs: https://urlscan.io/docs/api/   (cần URLSCAN_API_KEY, bậc free có sẵn)
//
// Lưu ý: urlscan quét công khai/không công khai tuỳ visibility. Ở đây dùng "unlisted"
// để không public kết quả. Quét mất ~10-30s nên ta nộp rồi chờ có giới hạn.
async function triageUrl(url) {
  if (!config.has.urlscan) return { enabled: false, reason: "Chưa cấu hình URLSCAN_API_KEY" };
  try {
    // 1) Nộp URL
    const subRes = await fetchWithTimeout("https://urlscan.io/api/v1/scan/", {
      method: "POST",
      headers: { "API-Key": config.urlscanKey, "content-type": "application/json" },
      body: JSON.stringify({ url: url, visibility: "unlisted" }),
    });
    if (subRes.status === 429) return { enabled: true, error: "rate_limited", message: "urlscan giới hạn tần suất, thử lại sau." };
    if (!subRes.ok) {
      let msg = "urlscan_http_" + subRes.status;
      try { const e = await subRes.json(); if (e && e.message) msg = e.message; } catch (_) {}
      return { enabled: true, error: msg };
    }
    const sub = await subRes.json();
    const uuid = sub.uuid;
    const resultApi = sub.api; // https://urlscan.io/api/v1/result/<uuid>/
    const resultUi = sub.result; // trang người xem

    // 2) Chờ kết quả (poll tối đa ~25s)
    let result = null;
    for (let i = 0; i < 9; i++) {
      await sleep(3000);
      const r = await fetchWithTimeout(resultApi, { headers: { "API-Key": config.urlscanKey } });
      if (r.status === 200) { result = await r.json(); break; }
      // 404 = chưa xong, tiếp tục chờ
    }
    if (!result) {
      return { enabled: true, pending: true, uuid: uuid, resultUrl: resultUi,
        message: "Đang quét, chưa có kết quả — mở link để xem khi xong." };
    }

    // 3) Rút gọn tín hiệu
    const verdicts = result.verdicts || {};
    const overall = verdicts.overall || {};
    const page = (result.page) || {};
    const lists = result.lists || {};
    const stats = result.stats || {};
    const data = result.data || {};
    const requests = Array.isArray(data.requests) ? data.requests : [];

    const score = typeof overall.score === "number" ? overall.score : 0;
    const malicious = !!overall.malicious;
    return {
      enabled: true,
      uuid: uuid,
      resultUrl: resultUi,
      score: score,                       // -100..100+ (urlscan)
      malicious: malicious,
      categories: overall.categories || [],
      brands: (overall.brands || []).map((b) => b.name || b).filter(Boolean),
      finalUrl: page.url || url,
      ip: page.ip || null,
      server: page.server || null,
      country: page.country || null,
      domainsContacted: (lists.domains || []).length,
      ipsContacted: (lists.ips || []).length,
      requestCount: requests.length || stats.uniqCountries || 0,
      tlsIssuer: page.tlsIssuer || null,
    };
  } catch (e) {
    return { enabled: true, error: String(e && e.message || e) };
  }
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

// ===== Ảnh chụp trang chủ làm BẰNG CHỨNG =====
// Nộp URL lên urlscan (public để bên nhận báo cáo mở xem được), chờ chụp xong, trả link ảnh PNG.
// Cache theo domain 6 giờ để không chụp lại liên tục.
const shotCache = new Map();
async function screenshot(url, opts) {
  opts = opts || {};
  if (!config.has.urlscan) return { ok: false, reason: "Chưa cấu hình URLSCAN_API_KEY" };
  let host = "";
  try { host = new URL(url).hostname.replace(/^www\./, ""); } catch (_) { return { ok: false, reason: "URL không hợp lệ" }; }
  const hit = shotCache.get(host);
  if (hit && Date.now() - hit.at < 6 * 3600 * 1000) return hit.data;
  try {
    const subRes = await fetchWithTimeout("https://urlscan.io/api/v1/scan/", {
      method: "POST",
      headers: { "API-Key": config.urlscanKey, "content-type": "application/json" },
      body: JSON.stringify({ url: url, visibility: "public", tags: ["raccoon-evidence"] }),
    });
    if (subRes.status === 429) return { ok: false, reason: "urlscan giới hạn tần suất, thử lại sau ít phút" };
    if (!subRes.ok) {
      let msg = "urlscan HTTP " + subRes.status;
      try { const e = await subRes.json(); if (e && (e.description || e.message)) msg = e.description || e.message; } catch (_) {}
      return { ok: false, reason: msg };
    }
    const sub = await subRes.json();
    const uuid = sub.uuid;
    const data = {
      ok: true, uuid: uuid,
      image: "https://urlscan.io/screenshots/" + uuid + ".png",
      result: "https://urlscan.io/result/" + uuid + "/",
      takenAt: new Date().toISOString(),
      ready: false,
    };
    const tries = opts.wait === false ? 0 : 12; // ~36s
    for (let i = 0; i < tries; i++) {
      await sleep(3000);
      const r = await fetchWithTimeout(sub.api, { headers: { "API-Key": config.urlscanKey } });
      if (r.status === 200) {
        data.ready = true;
        try { const j = await r.json(); if (j && j.page && j.page.url) data.finalUrl = j.page.url; } catch (_) {}
        break;
      }
    }
    if (data.ready) shotCache.set(host, { at: Date.now(), data: data });
    return data;
  } catch (e) {
    return { ok: false, reason: String(e && e.message || e) };
  }
}

// Câu bằng chứng gắn vào đơn.
function evidenceText(shot, en) {
  if (!shot || !shot.ok) return "";
  const day = new Date(shot.takenAt || Date.now()).toISOString().slice(0, 10);
  return en
    ? "Homepage screenshot (urlscan.io, " + day + "): " + shot.image + " ; full scan report: " + shot.result
    : "Ảnh chụp trang chủ (urlscan.io, " + day + "): " + shot.image + " ; báo cáo quét đầy đủ: " + shot.result;
}

module.exports = { triageUrl, screenshot, evidenceText };
