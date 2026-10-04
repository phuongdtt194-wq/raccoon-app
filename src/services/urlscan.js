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
// Web cờ bạc hay chặn máy quét (Cloudflare "you have been blocked", chặn IP nước ngoài, chỉ hiện cho
// khách đến từ Google trên điện thoại) -> mỗi lần thử dùng một "chiến lược" khác: quét từ VN / SG,
// giả trình duyệt điện thoại, referer Google. Nhận diện trang chặn qua mã HTTP + tiêu đề trang.
const MOBILE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const STRATEGIES = [
  { country: "vn", customagent: MOBILE_UA, referer: "https://www.google.com.vn/", label: "VN · điện thoại" },
  { country: "sg", customagent: MOBILE_UA, referer: "https://www.google.com/", label: "SG · điện thoại" },
  { label: "mặc định" },
];
const BLOCK_RE = /you have been blocked|attention required|just a moment|access denied|forbidden|not available in your (country|region)|error 10\d\d|ddos protection|checking your browser|verify you are human/i;
const shotCache = new Map();

async function shootOnce(url, strat) {
  const body = { url: url, visibility: "public", tags: ["raccoon-evidence"] };
  if (strat.country) body.country = strat.country;
  if (strat.customagent) body.customagent = strat.customagent;
  if (strat.referer) body.referer = strat.referer;
  let subRes = await fetchWithTimeout("https://urlscan.io/api/v1/scan/", {
    method: "POST", headers: { "API-Key": config.urlscanKey, "content-type": "application/json" }, body: JSON.stringify(body),
  });
  // Quốc gia không được hỗ trợ -> bỏ country, nộp lại.
  if (subRes.status === 400 && body.country) {
    delete body.country;
    subRes = await fetchWithTimeout("https://urlscan.io/api/v1/scan/", {
      method: "POST", headers: { "API-Key": config.urlscanKey, "content-type": "application/json" }, body: JSON.stringify(body),
    });
  }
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
    takenAt: new Date().toISOString(), ready: false, blocked: false, via: strat.label,
  };
  for (let i = 0; i < 12; i++) {           // ~36s
    await sleep(3000);
    const r = await fetchWithTimeout(sub.api, { headers: { "API-Key": config.urlscanKey } });
    if (r.status !== 200) continue;
    data.ready = true;
    try {
      const j = await r.json();
      const page = (j && j.page) || {};
      data.finalUrl = page.url || null;
      data.title = page.title || "";
      data.status = Number(page.status) || 0;
      data.blocked = (data.status >= 400) || BLOCK_RE.test(data.title || "");
    } catch (_) {}
    break;
  }
  return data;
}

// opts.attempt: chỉ chạy đúng chiến lược thứ N (client tự gọi lại); opts.maxAttempts: tự thử lần lượt (server).
async function screenshot(url, opts) {
  opts = opts || {};
  if (!config.has.urlscan) return { ok: false, reason: "Chưa cấu hình URLSCAN_API_KEY" };
  let host = "";
  try { host = new URL(url).hostname.replace(/^www\./, ""); } catch (_) { return { ok: false, reason: "URL không hợp lệ" }; }
  const hit = shotCache.get(host);
  if (hit && Date.now() - hit.at < 6 * 3600 * 1000 && !opts.force) return hit.data;
  try {
    let list;
    if (typeof opts.attempt === "number") list = [opts.attempt];
    else list = STRATEGIES.map((_, i) => i).slice(0, opts.maxAttempts || 2);
    let last = null;
    for (const idx of list) {
      const strat = STRATEGIES[idx] || STRATEGIES[STRATEGIES.length - 1];
      last = await shootOnce(url, strat);
      last.attempt = idx;
      last.nextAttempt = idx + 1 < STRATEGIES.length ? idx + 1 : null;
      if (!last.ok) return last;
      if (last.ready && !last.blocked) { shotCache.set(host, { at: Date.now(), data: last }); return last; }
    }
    return last;
  } catch (e) {
    return { ok: false, reason: String(e && e.message || e) };
  }
}

// Câu bằng chứng gắn vào đơn.
function evidenceText(shot, en) {
  if (!shot || !shot.ok || shot.blocked) return "";
  const day = new Date(shot.takenAt || Date.now()).toISOString().slice(0, 10);
  return en
    ? "Homepage screenshot (urlscan.io, " + day + "): " + shot.image + " ; full scan report: " + shot.result
    : "Ảnh chụp trang chủ (urlscan.io, " + day + "): " + shot.image + " ; báo cáo quét đầy đủ: " + shot.result;
}

module.exports = { triageUrl, screenshot, evidenceText };
