// GIÁM SÁT WEBSITE (Site Watch)
// Theo dõi danh sách website HỢP LỆ của công ty (vd ~100 domain) mỗi giờ:
//  1) Google Safe Browsing: domain có bị gắn cờ "Dangerous site" (trang đỏ trên Chrome) không.
//  2) Tải trang như Googlebot mobile + khách mobile đến từ Google để bắt mã độc cloaking:
//     chuyển hướng sang domain lạ, JS bị làm rối (eval/atob/fromCharCode...).
//  3) Không truy cập được (báo sau N lần liên tiếp để tránh báo nhầm).
// Khi trạng thái thay đổi -> gửi 1 tin Telegram tổng hợp. KHÔNG tự gửi kháng cáo GSC:
// kháng khi mã độc chưa dọn sẽ bị Google xếp "vi phạm lặp lại" -> chờ 30 ngày mới kháng được.
//
// Lưu trữ: Postgres (bảng sitewatch) nếu có DATABASE_URL, không thì file JSON.

const fs = require("fs");
const path = require("path");
const config = require("../config");
const db = require("./db");
const { cleanDomain, isValidDomain, fetchWithTimeout } = require("../util");
const bot = require("./sitewatchbot");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "..", "data");
const FILE = path.join(DATA_DIR, "sitewatch.json");

const MAX_DOMAINS = 1000;
const CONCURRENCY = 10;
const PAGE_TIMEOUT = 20000;
const MAX_BODY = 1.5 * 1024 * 1024;
const DOWN_ALERT_AFTER = 2;   // lần lỗi liên tiếp trước khi coi là "không truy cập"
const REMIND_EVERY = 6;       // sự cố kéo dài: nhắc lại sau mỗi N lần quét
const MAX_EVENTS = 30;

const UA_GOOGLEBOT = "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const UA_MOBILE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

const SUSPICIOUS = [
  /eval\s*\(\s*(atob|unescape|String\.fromCharCode)/i,
  /document\.write\s*\(\s*unescape/i,
  /String\.fromCharCode\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*\d+/i,
  /window\.location(\.href)?\s*=\s*['"]https?:\/\//i,
  /<script[^>]+src=['"]https?:\/\/[^'"]*\.(top|xyz|click|live|buzz|icu)\//i,
  /\\x[0-9a-f]{2}\\x[0-9a-f]{2}\\x[0-9a-f]{2}\\x[0-9a-f]{2}/i,
];

// status: pending | ok | flagged | suspicious | down
let sites = [];
let running = false;
let lastRun = null;
let timer = null;

/* ---------------- lưu trữ ---------------- */
function useDb() { return !!config.has.db; }

async function load() {
  if (useDb()) {
    try {
      const p = db.getPool();
      await p.query("CREATE TABLE IF NOT EXISTS sitewatch (domain TEXT PRIMARY KEY, data JSONB NOT NULL, updated_at TIMESTAMPTZ DEFAULT now())");
      const r = await p.query("SELECT data FROM sitewatch ORDER BY domain ASC");
      sites = r.rows.map((x) => x.data);
      console.log("  Giám sát website: nạp " + sites.length + " domain từ Postgres.");
      return;
    } catch (e) { console.error("sitewatch.load (Postgres) lỗi:", e.message); }
  }
  try {
    if (fs.existsSync(FILE)) {
      const j = JSON.parse(fs.readFileSync(FILE, "utf8"));
      if (Array.isArray(j.sites)) sites = j.sites;
      lastRun = j.lastRun || null;
    }
  } catch (e) { console.error("sitewatch.load (file) lỗi:", e.message); }
}

function persist(changed) {
  if (useDb()) {
    const p = db.getPool();
    const list = changed || sites;
    Promise.all(list.map((s) => p.query(
      "INSERT INTO sitewatch (domain,data,updated_at) VALUES ($1,$2::jsonb,now()) ON CONFLICT (domain) DO UPDATE SET data=EXCLUDED.data, updated_at=now()",
      [s.domain, JSON.stringify(s)]
    ))).catch((e) => console.error("sitewatch.save (Postgres) lỗi:", e.message));
    return;
  }
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify({ sites, lastRun }, null, 2));
  } catch (e) { console.error("sitewatch.save (file) lỗi:", e.message); }
}

/* ---------------- CRUD ---------------- */
function parseDomains(input) {
  const raw = Array.isArray(input) ? input.join("\n") : String(input || "");
  const out = [];
  raw.split(/[\s,;]+/).forEach((tok) => {
    const d = cleanDomain(tok);
    if (d && isValidDomain(d) && out.indexOf(d) < 0) out.push(d);
  });
  return out;
}

function list() { return sites; }
function get(domain) { return sites.find((s) => s.domain === domain) || null; }

function addMany(input, group) {
  const domains = parseDomains(input);
  const added = [], existed = [];
  const g = String(group || "").trim().slice(0, 60);
  for (const d of domains) {
    const cur = get(d);
    if (cur) {
      if (g && cur.group !== g) { cur.group = g; added.push(cur); }
      existed.push(d);
      continue;
    }
    if (sites.length >= MAX_DOMAINS) break;
    const s = { domain: d, group: g, status: "pending", detail: [], threats: [], since: null,
      lastCheck: null, downCount: 0, badCount: 0, events: [], createdAt: new Date().toISOString() };
    sites.push(s);
    added.push(s);
  }
  sites.sort((a, b) => a.domain.localeCompare(b.domain));
  if (added.length) persist(added);
  return { added: added.filter((s) => existed.indexOf(s.domain) < 0).map((s) => s.domain), existed };
}

function remove(domain) {
  const d = cleanDomain(domain);
  const n = sites.length;
  sites = sites.filter((s) => s.domain !== d);
  if (sites.length === n) return false;
  if (useDb()) db.getPool().query("DELETE FROM sitewatch WHERE domain=$1", [d]).catch((e) => console.error("sitewatch.delete lỗi:", e.message));
  else persist();
  return true;
}

// Chấp nhận domain đích hiện tại là hợp lệ (vd domain phụ 301 về site chính chưa có trong danh sách).
function allowTarget(domain) {
  const s = get(cleanDomain(domain));
  if (!s || !s.target) return null;
  if (s.targetBot) return s; // Googlebot và khách đến 2 nơi khác nhau = cloaking, không cho chấp nhận
  let h = "";
  try { h = bareHost(new URL(s.target).hostname); } catch (e) {}
  if (!h || h === bareHost(s.domain)) return s;
  s.allowTargets = Array.from(new Set((s.allowTargets || []).concat([h])));
  s.detail = (s.detail || []).filter((x) => !(x.type === "redirect" && String(x.value).indexOf(h) >= 0));
  if (!s.detail.length && !(s.threats || []).length && s.status === "suspicious") { s.status = "ok"; s.since = null; s.badCount = 0; }
  persist([s]);
  return s;
}

function setGroup(domain, group) {
  const s = get(cleanDomain(domain));
  if (!s) return null;
  s.group = String(group || "").trim().slice(0, 60);
  persist([s]);
  return s;
}

/* ---------------- kiểm tra ---------------- */
// Safe Browsing cho cả danh sách (mỗi request tối đa 500 URL).
async function sbBulk(domains) {
  if (!config.has.sb) return { enabled: false, map: {} };
  const entries = {};
  domains.forEach((d) => {
    ["https://" + d + "/", "http://" + d + "/", "https://www." + d + "/", "http://www." + d + "/"].forEach((u) => { entries[u] = d; });
  });
  const urls = Object.keys(entries);
  const map = {};
  domains.forEach((d) => { map[d] = new Set(); });
  for (let i = 0; i < urls.length; i += 500) {
    const body = {
      client: { clientId: "raccoon-sitewatch", clientVersion: "1.0.0" },
      threatInfo: {
        threatTypes: ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE", "POTENTIALLY_HARMFUL_APPLICATION"],
        platformTypes: ["ANY_PLATFORM"],
        threatEntryTypes: ["URL"],
        threatEntries: urls.slice(i, i + 500).map((url) => ({ url })),
      },
    };
    const res = await fetchWithTimeout(
      "https://safebrowsing.googleapis.com/v4/threatMatches:find?key=" + encodeURIComponent(config.sbKey),
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }, 30000);
    if (!res.ok) return { enabled: true, error: "sb_http_" + res.status, map: null };
    const j = await res.json();
    (j.matches || []).forEach((m) => {
      const d = entries[m.threat && m.threat.url];
      if (d) map[d].add(m.threatType);
    });
  }
  const out = {};
  Object.keys(map).forEach((d) => { out[d] = Array.from(map[d]).sort(); });
  return { enabled: true, map: out };
}

function bareHost(h) { return String(h || "").toLowerCase().replace(/^www\./, ""); }

async function readLimited(res) {
  if (!res.body || !res.body.getReader) return (await res.text()).slice(0, MAX_BODY);
  const reader = res.body.getReader();
  const chunks = []; let size = 0;
  while (size < MAX_BODY) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(Buffer.from(value)); size += value.length;
  }
  try { reader.cancel(); } catch (e) {}
  return Buffer.concat(chunks).toString("utf8");
}

// Tải trang chủ, thử https trước rồi http (site chưa có SSL).
async function fetchHome(domain, headers) {
  try {
    return await fetchWithTimeout("https://" + domain + "/", { headers, redirect: "follow" }, PAGE_TIMEOUT);
  } catch (e) {
    try { return await fetchWithTimeout("http://" + domain + "/", { headers, redirect: "follow" }, PAGE_TIMEOUT); }
    catch (e2) { throw e; }
  }
}

// isAllowedTarget(host): đích chuyển hướng hợp lệ (domain trong danh sách giám sát hoặc đã được "chấp nhận").
async function checkPage(domain, isAllowedTarget) {
  const profiles = [
    { name: "Googlebot", headers: { "user-agent": UA_GOOGLEBOT } },
    { name: "Google visitor", headers: { "user-agent": UA_MOBILE, referer: "https://www.google.com/" } },
  ];
  const issues = []; const finals = {}; let fails = 0, lastErr = "";
  for (const p of profiles) {
    try {
      const res = await fetchHome(domain, p.headers);
      let finalHost = "";
      try { finalHost = new URL(res.url).hostname; } catch (e) {}
      finals[p.name] = res.url;
      if (finalHost && bareHost(finalHost) !== bareHost(domain) && !(isAllowedTarget && isAllowedTarget(finalHost))) {
        issues.push({ type: "redirect", via: p.name, value: res.url });
      }
      if (res.status >= 500) { fails++; lastErr = "HTTP " + res.status; continue; }
      const html = await readLimited(res);
      for (const re of SUSPICIOUS) {
        const m = html.match(re);
        if (m) { issues.push({ type: "code", via: p.name, value: m[0].slice(0, 80) }); break; }
      }
    } catch (e) {
      fails++;
      lastErr = (e && (e.cause && e.cause.code)) || (e && e.name === "AbortError" ? "timeout" : (e && e.message) || "error");
    }
  }
  // Googlebot và khách thật bị đưa tới 2 domain khác nhau = dấu hiệu cloaking rõ nhất.
  const fb = finals["Googlebot"], fv = finals["Google visitor"];
  let hb = "", hv = "";
  try { hb = bareHost(new URL(fb).hostname); hv = bareHost(new URL(fv).hostname); } catch (e) {}
  if (hb && hv && hb !== hv && !issues.some((x) => x.type === "redirect")) {
    issues.push({ type: "redirect", via: "Googlebot ≠ khách", value: fb + " | " + fv });
  }
  return {
    issues,
    unreachable: fails === profiles.length ? String(lastErr) : null,
    target: fv || fb || null,                         // nơi khách thật đến cuối cùng
    targetBot: fb && fv && hb !== hv ? fb : null,     // chỉ lưu khi Googlebot đến nơi khác
  };
}

async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]).catch((e) => ({ error: String(e && e.message || e) })); }
  }));
  return out;
}

function describe(s) {
  const parts = [];
  if (s.threats && s.threats.length) parts.push("Google: " + s.threats.join(", "));
  (s.detail || []).forEach((x) => {
    if (x.type === "redirect") parts.push(x.via + " → " + x.value);
    else if (x.type === "code") parts.push(x.via + ": " + x.value);
    else if (x.type === "down") parts.push("không truy cập được (" + x.value + ")");
  });
  return parts.join("; ");
}

function escHtml(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

// Kiểm tra một danh sách domain, cập nhật trạng thái, trả về các thay đổi để báo động.
async function checkList(targets, opts) {
  const now = new Date().toISOString();
  const sb = await sbBulk(targets.map((s) => s.domain)).catch((e) => ({ enabled: true, error: String(e && e.message || e), map: null }));
  const watched = new Set(sites.map((x) => bareHost(x.domain)));
  const pages = await pool(targets, CONCURRENCY, (s) => checkPage(s.domain, (host) => {
    const h = bareHost(host);
    return watched.has(h) || (s.allowTargets || []).indexOf(h) >= 0;
  }));
  const alerts = { flagged: [], suspicious: [], down: [], recovered: [] };

  targets.forEach((s, idx) => {
    const pg = pages[idx] || { issues: [], unreachable: "error" };
    const threats = (sb.map && sb.map[s.domain]) || (sb.map ? [] : (s.threats || [])); // API lỗi -> giữ kết quả cũ
    s.downCount = pg.unreachable ? (s.downCount || 0) + 1 : 0;
    const detail = (pg.issues || []).slice();
    if (pg.unreachable && s.downCount >= DOWN_ALERT_AFTER) detail.push({ type: "down", value: pg.unreachable });

    let status = "ok";
    if (threats.length) status = "flagged";
    else if ((pg.issues || []).length) status = "suspicious";
    else if (pg.unreachable && s.downCount >= DOWN_ALERT_AFTER) status = "down";
    else if (pg.unreachable && s.status !== "ok" && s.status !== "pending") status = s.status; // chờ xác nhận

    const prev = s.status;
    const bad = status !== "ok";
    s.badCount = bad ? (s.badCount || 0) + 1 : 0;
    if (bad && (prev === "ok" || prev === "pending" || !s.since)) s.since = now;
    if (!bad) s.since = null;
    s.threats = threats;
    s.detail = detail;
    if (!pg.unreachable) { s.target = pg.target || null; s.targetBot = pg.targetBot || null; }
    s.status = status;
    s.lastCheck = now;
    if (prev !== status) {
      s.events = [{ at: now, from: prev, to: status, note: describe(s) }].concat(s.events || []).slice(0, MAX_EVENTS);
    }
    const isNew = prev !== status && bad;
    const remind = bad && !isNew && s.badCount % REMIND_EVERY === 0;
    if (isNew || remind || (opts && opts.alertAll && bad)) alerts[status].push(s);
    else if (!bad && prev !== "ok" && prev !== "pending") alerts.recovered.push(s);
  });
  persist(targets);
  return { alerts, sbError: sb.error || null, sbEnabled: sb.enabled };
}

async function notify(alerts, total, sbError) {
  const sec = [];
  const line = (s) => "• <b>" + escHtml(s.domain) + "</b>" + (s.group ? " [" + escHtml(s.group) + "]" : "") + " — " + escHtml(describe(s));
  if (alerts.flagged.length) sec.push("🚨 <b>BỊ GOOGLE GẮN CỜ</b> (Chrome hiện trang đỏ):\n" + alerts.flagged.map(line).join("\n"));
  if (alerts.suspicious.length) sec.push("⚠️ <b>NGHI MÃ ĐỘC / CHUYỂN HƯỚNG LẠ</b>:\n" + alerts.suspicious.map(line).join("\n"));
  if (alerts.down.length) sec.push("🔌 <b>KHÔNG TRUY CẬP ĐƯỢC</b>:\n" + alerts.down.map(line).join("\n"));
  if (alerts.recovered.length) sec.push("✅ <b>ĐÃ BÌNH THƯỜNG TRỞ LẠI</b>:\n" + alerts.recovered.map((s) => "• " + escHtml(s.domain)).join("\n"));
  if (sbError) sec.push("❗ Không gọi được Google Safe Browsing (" + escHtml(sbError) + ") — kiểm tra SAFEBROWSING_API_KEY.");
  if (!sec.length) return { ok: true, sent: false };
  const bad = sites.filter((s) => s.status !== "ok" && s.status !== "pending").length;
  let text = "🦝 <b>Raccoon · Giám sát website</b> — " + bad + "/" + total + " domain đang có vấn đề\n\n" + sec.join("\n\n");
  if (alerts.flagged.length || alerts.suspicious.length) {
    text += "\n\n<i>Việc cần làm: vào Search Console › Vấn đề bảo mật xem URL mẫu, dọn mã độc TRƯỚC rồi mới yêu cầu xem xét (kháng khi chưa dọn dễ bị khoá kháng 30 ngày).</i>";
  }
  const buttons = [[{ text: "🚨 Domain lỗi", callback_data: "sw:loi" }, { text: "🔄 Quét lại", callback_data: "sw:quet" }]];
  const last = await bot.broadcast(text, bot.info().ownBot ? buttons : null);
  return { ok: !!last.ok, sent: true, reason: last.reason };
}

async function runAll(opts) {
  if (running) return { ok: false, reason: "busy" };
  if (!sites.length) return { ok: true, checked: 0 };
  running = true;
  const t0 = Date.now();
  try {
    const r = await checkList(sites, opts);
    lastRun = new Date().toISOString();
    if (!useDb()) persist();
    const tg = await notify(r.alerts, sites.length, r.sbError);
    return { ok: true, checked: sites.length, ms: Date.now() - t0, sbError: r.sbError, telegram: tg, summary: summary() };
  } finally { running = false; }
}

async function checkOne(domain) {
  const s = get(cleanDomain(domain));
  if (!s) return { ok: false, reason: "not_found" };
  await checkList([s]);
  return { ok: true, site: s };
}

function summary() {
  const c = { total: sites.length, ok: 0, flagged: 0, suspicious: 0, down: 0, pending: 0 };
  sites.forEach((s) => { c[s.status] = (c[s.status] || 0) + 1; });
  return c;
}

function status() {
  const b = bot.info();
  return { running, lastRun, intervalMin: config.sitewatchIntervalMin, sb: config.has.sb, telegram: b.chats > 0 && (b.ownBot || !!config.telegramBotToken), ownBot: b.ownBot, summary: summary() };
}

function startScheduler(intervalMinutes) {
  const ms = Math.max(15, intervalMinutes || 60) * 60 * 1000;
  if (timer) clearInterval(timer);
  timer = setInterval(() => {
    runAll().catch((e) => console.error("sitewatch.runAll lỗi:", e.message));
  }, ms);
  if (timer.unref) timer.unref();
  return ms;
}

module.exports = { load, list, get, addMany, remove, setGroup, allowTarget, runAll, checkOne, status, startScheduler, parseDomains, describe };
