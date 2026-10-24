// GIÁM SÁT WEBSITE (Site Watch) — TÁCH RIÊNG THEO TÀI KHOẢN
// Mỗi tài khoản Raccoon có danh sách domain, kết quả, nhật ký quét và kênh Telegram RIÊNG.
// Tài khoản A không xem / sửa / nhận cảnh báo domain của tài khoản B.
// Kiểm tra mỗi giờ:
//  1) Google Safe Browsing: domain có bị gắn cờ "Dangerous site" (trang đỏ trên Chrome) không.
//  2) Tải trang như Googlebot mobile + khách mobile đến từ Google để bắt mã độc cloaking:
//     chuyển hướng sang domain lạ, JS bị làm rối (eval/atob/fromCharCode...).
//  3) Không truy cập được (báo sau N lần liên tiếp để tránh báo nhầm).
// Cùng 1 domain do nhiều tài khoản theo dõi chỉ tải 1 lần mỗi lượt, kết quả ghi riêng cho từng người.
// KHÔNG tự gửi kháng cáo GSC: kháng khi mã độc chưa dọn sẽ bị Google xếp "vi phạm lặp lại".
//
// Lưu trữ: Postgres (sitewatch_v2, sitewatch_runs, sitewatch_settings) nếu có DATABASE_URL, không thì file JSON.

const fs = require("fs");
const path = require("path");
const config = require("../config");
const db = require("./db");
const { cleanDomain, isValidDomain, fetchWithTimeout } = require("../util");
const bot = require("./sitewatchbot");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "..", "data");
const FILE = path.join(DATA_DIR, "sitewatch.json");

const MAX_DOMAINS_PER_OWNER = 1000;
const CONCURRENCY = 10;
const PAGE_TIMEOUT = 20000;
const MAX_BODY = 1.5 * 1024 * 1024;
const DOWN_ALERT_AFTER = 2;   // lần lỗi liên tiếp trước khi coi là "không truy cập"
const REMIND_EVERY = 6;       // sự cố kéo dài: nhắc lại sau mỗi N lần quét
const MAX_EVENTS = 30;
const MAX_RUNS_PER_OWNER = 50;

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

// site: { owner, domain, group, status: pending|ok|flagged|suspicious|down, ... }
let sites = [];
let runs = [];                 // mỗi run có .owner
let settings = {};             // owner -> { tgChat: "123,-100456" }
const active = new Map();      // owner -> { done, total, phase, startedAt } khi đang quét
let timer = null;

function normOwner(o) { return String(o || "").trim().toLowerCase(); }
function key(owner, domain) { return normOwner(owner) + "|" + domain; }

/* ---------------- lưu trữ ---------------- */
function useDb() { return !!config.has.db; }

// Domain cũ (trước khi tách tài khoản) giao cho tài khoản admin đầu tiên.
function legacyOwner() {
  try {
    const us = require("./auth").listUsers() || [];
    const a = us.find((u) => u.role === "admin") || us[0];
    return a ? normOwner(a.username) : "";
  } catch (e) { return ""; }
}

async function load() {
  if (useDb()) {
    try {
      const p = db.getPool();
      await p.query("CREATE TABLE IF NOT EXISTS sitewatch_v2 (id TEXT PRIMARY KEY, owner TEXT NOT NULL, data JSONB NOT NULL, updated_at TIMESTAMPTZ DEFAULT now())");
      await p.query("CREATE TABLE IF NOT EXISTS sitewatch_runs (id BIGSERIAL PRIMARY KEY, at TIMESTAMPTZ DEFAULT now(), data JSONB NOT NULL)");
      await p.query("CREATE TABLE IF NOT EXISTS sitewatch_settings (owner TEXT PRIMARY KEY, data JSONB NOT NULL)");
      const r = await p.query("SELECT data FROM sitewatch_v2");
      sites = r.rows.map((x) => x.data);
      // Chuyển dữ liệu từ bảng cũ (chưa tách tài khoản) nếu có.
      const old = await p.query("SELECT to_regclass('public.sitewatch') AS t");
      if (!sites.length && old.rows[0] && old.rows[0].t) {
        const lo = legacyOwner();
        const o = await p.query("SELECT data FROM sitewatch");
        sites = o.rows.map((x) => Object.assign({}, x.data, { owner: lo }));
        if (sites.length) { persist(sites); console.log("  Giám sát domain: chuyển " + sites.length + " domain cũ sang tài khoản '" + lo + "'."); }
      }
      const fx = dropSuspicious(); if (fx.length) persist(fx);
      const rr = await p.query("SELECT data FROM sitewatch_runs ORDER BY id DESC LIMIT 2000");
      const lo2 = legacyOwner();
      runs = rr.rows.map((x) => (x.data.owner === undefined ? Object.assign({}, x.data, { owner: lo2 }) : x.data));
      const ss = await p.query("SELECT owner, data FROM sitewatch_settings");
      settings = {}; ss.rows.forEach((x) => { settings[x.owner] = x.data; });
      console.log("  Giám sát domain: nạp " + sites.length + " domain của " + new Set(sites.map((s) => s.owner)).size + " tài khoản từ Postgres.");
      return;
    } catch (e) { console.error("sitewatch.load (Postgres) lỗi:", e.message); }
  }
  try {
    if (fs.existsSync(FILE)) {
      const j = JSON.parse(fs.readFileSync(FILE, "utf8"));
      const lo = legacyOwner();
      if (Array.isArray(j.sites)) sites = j.sites.map((s) => (s.owner === undefined ? Object.assign({}, s, { owner: lo }) : s));
      if (Array.isArray(j.runs)) runs = j.runs.map((r) => (r.owner === undefined ? Object.assign({}, r, { owner: lo }) : r));
      if (j.settings) settings = j.settings;
      dropSuspicious();
    }
  } catch (e) { console.error("sitewatch.load (file) lỗi:", e.message); }
}

// Bỏ trạng thái "suspicious" (Mã độc?) cũ -> OK (thông tin chuyển hướng vẫn giữ ở chi tiết).
function dropSuspicious() {
  const fixed = sites.filter((s) => s.status === "suspicious");
  fixed.forEach((s) => { s.status = "ok"; s.since = null; s.badCount = 0; });
  return fixed;
}

function writeFile() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify({ sites, runs, settings }, null, 2));
  } catch (e) { console.error("sitewatch.save (file) lỗi:", e.message); }
}

function persist(changed) {
  if (!useDb()) return writeFile();
  const p = db.getPool();
  // Chỉ ghi domain còn trong danh sách: lượt quét đang chạy không được "hồi sinh" domain vừa bị xoá
  Promise.all((changed || sites).filter((s) => sites.indexOf(s) >= 0).map((s) => p.query(
    "INSERT INTO sitewatch_v2 (id,owner,data,updated_at) VALUES ($1,$2,$3::jsonb,now()) ON CONFLICT (id) DO UPDATE SET data=EXCLUDED.data, updated_at=now()",
    [key(s.owner, s.domain), s.owner, JSON.stringify(s)]
  ))).catch((e) => console.error("sitewatch.save (Postgres) lỗi:", e.message));
}

/* ---------------- dữ liệu theo tài khoản ---------------- */
function parseDomains(input) {
  const raw = Array.isArray(input) ? input.join("\n") : String(input || "");
  const out = [];
  raw.split(/[\s,;]+/).forEach((tok) => {
    const d = cleanDomain(tok);
    if (d && isValidDomain(d) && out.indexOf(d) < 0) out.push(d);
  });
  return out;
}

function list(owner) {
  const o = normOwner(owner);
  return sites.filter((s) => s.owner === o).sort((a, b) => a.domain.localeCompare(b.domain));
}
function get(owner, domain) { const o = normOwner(owner); return sites.find((s) => s.owner === o && s.domain === domain) || null; }
function owners() { return Array.from(new Set(sites.map((s) => s.owner))); }

function addMany(owner, input, group) {
  const o = normOwner(owner);
  const domains = parseDomains(input);
  const added = [], existed = [], changed = [];
  const g = String(group || "").trim().slice(0, 60);
  let count = list(o).length;
  for (const d of domains) {
    const cur = get(o, d);
    if (cur) {
      if (g && cur.group !== g) { cur.group = g; changed.push(cur); }
      existed.push(d);
      continue;
    }
    if (count >= MAX_DOMAINS_PER_OWNER) break;
    const s = { owner: o, domain: d, group: g, status: "pending", detail: [], threats: [], since: null,
      lastCheck: null, downCount: 0, badCount: 0, events: [], createdAt: new Date().toISOString() };
    sites.push(s); added.push(s); changed.push(s); count++;
  }
  if (changed.length) persist(changed);
  return { added: added.map((s) => s.domain), existed };
}

function remove(owner, domain) {
  const o = normOwner(owner), d = cleanDomain(domain);
  const n = sites.length;
  sites = sites.filter((s) => !(s.owner === o && s.domain === d));
  if (sites.length === n) return false;
  if (useDb()) db.getPool().query("DELETE FROM sitewatch_v2 WHERE id=$1", [key(o, d)]).catch((e) => console.error("sitewatch.delete lỗi:", e.message));
  else writeFile();
  return true;
}

// Chấp nhận domain đích hiện tại là hợp lệ (vd domain phụ 301 về site chính chưa có trong danh sách).
function allowTarget(owner, domain) {
  const s = get(owner, cleanDomain(domain));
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

function setGroup(owner, domain, group) {
  const s = get(owner, cleanDomain(domain));
  if (!s) return null;
  s.group = String(group || "").trim().slice(0, 60);
  persist([s]);
  return s;
}

/* ---------------- Telegram của từng tài khoản ---------------- */
function parseChats(v) { return String(v || "").split(/[\s,;]+/).map((x) => x.trim()).filter((x) => /^-?\d{3,20}$/.test(x)); }
function getSettings(owner) { return Object.assign({ tgChat: "" }, settings[normOwner(owner)] || {}); }
function setSettings(owner, patch) {
  const o = normOwner(owner);
  const cur = getSettings(o);
  if (patch.tgChat !== undefined) cur.tgChat = parseChats(patch.tgChat).join(",");
  settings[o] = cur;
  if (useDb()) db.getPool().query("INSERT INTO sitewatch_settings (owner,data) VALUES ($1,$2::jsonb) ON CONFLICT (owner) DO UPDATE SET data=EXCLUDED.data", [o, JSON.stringify(cur)])
    .catch((e) => console.error("sitewatch.settings lỗi:", e.message));
  else writeFile();
  return cur;
}
// Chat nhận cảnh báo của 1 tài khoản. SITEWATCH_CHAT_ID (cấu hình cũ) chỉ dùng cho tài khoản admin chưa tự đặt.
function chatsFor(owner) {
  const own = parseChats(getSettings(owner).tgChat);
  if (own.length) return own;
  if (normOwner(owner) === legacyOwner()) return parseChats(config.sitewatchChatId);
  return [];
}
// Chat Telegram -> tài khoản (để bot biết lệnh của ai).
function ownerForChat(chatId) {
  const c = String(chatId);
  const all = new Set(Object.keys(settings).concat(owners()).concat([legacyOwner()]));
  for (const o of all) if (chatsFor(o).indexOf(c) >= 0) return o;
  return null;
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


// Kiểm tra danh sách site (có thể của nhiều tài khoản). Mỗi domain chỉ tải 1 lần.
async function checkList(targets) {
  const now = new Date().toISOString();
  const uniq = Array.from(new Set(targets.map((s) => s.domain)));
  const ownersIn = Array.from(new Set(targets.map((s) => s.owner)));
  const byDomain = {};
  targets.forEach((s) => { (byDomain[s.domain] = byDomain[s.domain] || []).push(s.owner); });
  ownersIn.forEach((o) => {
    const p = active.get(o);
    if (p) { p.phase = "safebrowsing"; p.done = 0; p.total = targets.filter((s) => s.owner === o).length; }
  });
  const sb = await sbBulk(uniq).catch((e) => ({ enabled: true, error: String(e && e.message || e), map: null }));
  ownersIn.forEach((o) => { const p = active.get(o); if (p) p.phase = "pages"; });
  const raw = await pool(uniq, CONCURRENCY, async (d) => {
    try { return await checkPage(d, null); }
    finally { (byDomain[d] || []).forEach((o) => { const p = active.get(o); if (p) p.done++; }); }
  });
  const pageOf = {}; uniq.forEach((d, i) => { pageOf[d] = raw[i] || { issues: [], unreachable: "error" }; });

  const res = {}; // owner -> { alerts, changes }
  ownersIn.forEach((o) => { res[o] = { alerts: { flagged: [], suspicious: [], down: [], recovered: [] }, changes: [] }; });
  const watchedBy = {};
  ownersIn.forEach((o) => { watchedBy[o] = new Set(list(o).map((x) => bareHost(x.domain))); });

  targets.forEach((s) => {
    const pg = pageOf[s.domain];
    const allowed = (host) => { const h = bareHost(host); return watchedBy[s.owner].has(h) || (s.allowTargets || []).indexOf(h) >= 0; };
    let issues = (pg.issues || []).filter((x) => {
      if (x.type !== "redirect" || x.via === "Googlebot ≠ khách") return true;
      let h = ""; try { h = new URL(x.value).hostname; } catch (e) {}
      return !(h && allowed(h));
    });
    if (pg.targetBot && !issues.some((x) => x.type === "redirect")) {
      issues.push({ type: "redirect", via: "Googlebot ≠ khách", value: pg.targetBot + " | " + pg.target });
    }
    const threats = (sb.map && sb.map[s.domain]) || (sb.map ? [] : (s.threats || [])); // API lỗi -> giữ kết quả cũ
    s.downCount = pg.unreachable ? (s.downCount || 0) + 1 : 0;
    const detail = issues.slice();
    if (pg.unreachable && s.downCount >= DOWN_ALERT_AFTER) detail.push({ type: "down", value: pg.unreachable });

    let status = "ok";
    if (threats.length) status = "flagged";
    // Chuyển hướng / mã lạ không còn tính là trạng thái lỗi riêng: chỉ ghi ở cột Trỏ về & Chi tiết.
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
    const r = res[s.owner];
    if (prev !== status) {
      s.events = [{ at: now, from: prev, to: status, note: describe(s) }].concat(s.events || []).slice(0, MAX_EVENTS);
      if (prev !== "pending" || bad) r.changes.push({ domain: s.domain, group: s.group || "", from: prev, to: status, note: describe(s) });
    }
    const isNew = prev !== status && bad;
    const remind = bad && !isNew && s.badCount % REMIND_EVERY === 0;
    if (isNew || remind) r.alerts[status].push(s);
    else if (!bad && prev !== "ok" && prev !== "pending") r.alerts.recovered.push(s);
  });
  persist(targets);
  return { byOwner: res, sbError: sb.error || null };
}

async function notify(owner, alerts, sbError) {
  const chats = chatsFor(owner);
  if (!chats.length) return { ok: true, sent: false, reason: "no_chat" };
  const sec = [];
  const line = (s) => "• <b>" + escHtml(s.domain) + "</b>" + (s.group ? " [" + escHtml(s.group) + "]" : "") + " — " + escHtml(describe(s));
  if (alerts.flagged.length) sec.push("🚨 <b>BỊ GOOGLE GẮN CỜ</b> (Chrome hiện trang đỏ):\n" + alerts.flagged.map(line).join("\n"));
  if (alerts.suspicious.length) sec.push("⚠️ <b>NGHI MÃ ĐỘC / CHUYỂN HƯỚNG LẠ</b>:\n" + alerts.suspicious.map(line).join("\n"));
  if (alerts.down.length) sec.push("🔌 <b>KHÔNG TRUY CẬP ĐƯỢC</b>:\n" + alerts.down.map(line).join("\n"));
  if (alerts.recovered.length) sec.push("✅ <b>ĐÃ BÌNH THƯỜNG TRỞ LẠI</b>:\n" + alerts.recovered.map((s) => "• " + escHtml(s.domain)).join("\n"));
  if (sbError) sec.push("❗ Không gọi được Google Safe Browsing (" + escHtml(sbError) + ").");
  if (!sec.length) return { ok: true, sent: false };
  const mine = list(owner);
  const bad = mine.filter((s) => s.status !== "ok" && s.status !== "pending").length;
  let text = "🦝 <b>Raccoon · Giám sát domain</b> — " + bad + "/" + mine.length + " domain đang có vấn đề\n\n" + sec.join("\n\n");
  if (alerts.flagged.length || alerts.suspicious.length) {
    text += "\n\n<i>Việc cần làm: vào Search Console › Vấn đề bảo mật xem URL mẫu, dọn mã độc TRƯỚC rồi mới yêu cầu xem xét (kháng khi chưa dọn dễ bị khoá kháng 30 ngày).</i>";
  }
  const buttons = bot.info().ownBot ? [[{ text: "🚨 Domain lỗi", callback_data: "sw:loi" }, { text: "🔄 Quét lại", callback_data: "sw:quet" }]] : null;
  const last = await bot.sendToChats(chats, text, buttons);
  return { ok: !!last.ok, sent: true, reason: last.reason };
}

// Ảnh chụp kết quả từng domain tại thời điểm quét (để xem lại từng lần quét riêng biệt).
function snapshotRow(s) {
  return {
    domain: s.domain, group: s.group || "", status: s.status, threats: s.threats || [],
    detail: (s.detail || []).map((d) => ({ type: d.type, via: d.via, value: String(d.value || "").slice(0, 300) })),
    target: s.target || null, targetBot: s.targetBot || null, since: s.since || null, lastCheck: s.lastCheck || null,
  };
}
function runId() { return "run_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function recordRun(run) {
  if (!run.id) run.id = runId();
  runs.unshift(run);
  // giữ tối đa MAX_RUNS_PER_OWNER lượt cho mỗi tài khoản
  const cnt = {}; runs = runs.filter((r) => (cnt[r.owner] = (cnt[r.owner] || 0) + 1) <= MAX_RUNS_PER_OWNER);
  if (useDb()) {
    const p = db.getPool();
    p.query("INSERT INTO sitewatch_runs (at,data) VALUES ($1,$2::jsonb)", [run.at, JSON.stringify(run)])
      .then(() => p.query("DELETE FROM sitewatch_runs WHERE id IN (SELECT id FROM (SELECT id, row_number() OVER (PARTITION BY data->>'owner' ORDER BY id DESC) rn FROM sitewatch_runs) t WHERE rn > " + MAX_RUNS_PER_OWNER + ")"))
      .catch((e) => console.error("sitewatch.runs (Postgres) lỗi:", e.message));
  } else writeFile();
}

// Quét. opts.owner: chỉ quét domain của tài khoản đó (bấm trên web / bot). Không có: quét tất cả (lịch tự động).
async function runAll(opts) {
  opts = opts || {};
  const only = opts.owner !== undefined ? normOwner(opts.owner) : null;
  if (only !== null && active.has(only)) return { ok: false, reason: "busy" };
  const targets = sites.filter((s) => (only !== null ? s.owner === only : !active.has(s.owner)));
  if (!targets.length) return { ok: true, checked: 0, summary: summary(only || "") };
  const ownersIn = Array.from(new Set(targets.map((s) => s.owner)));
  const startedAt = new Date().toISOString();
  ownersIn.forEach((o) => active.set(o, { done: 0, total: 0, phase: "safebrowsing", startedAt }));
  const t0 = Date.now();
  try {
    const r = await checkList(targets);
    const at = new Date().toISOString();
    for (const o of ownersIn) {
      const mine = list(o);
      const x = r.byOwner[o];
      const tg = await notify(o, x.alerts, r.sbError).catch((e) => ({ ok: false, sent: true, reason: e.message }));
      recordRun({
        owner: o, at, ms: Date.now() - t0, trigger: opts.trigger || "auto",
        checked: mine.length, summary: summary(o), changes: x.changes, rows: mine.map(snapshotRow),
        problems: mine.filter((s) => s.status === "flagged" || s.status === "suspicious" || s.status === "down")
          .map((s) => ({ domain: s.domain, group: s.group || "", status: s.status, note: describe(s) })),
        sbError: r.sbError || null,
        telegram: tg && tg.sent ? (tg.ok ? "sent" : "failed") : (tg && tg.reason === "no_chat" ? "off" : "none"),
      });
    }
    return { ok: true, checked: targets.length, ms: Date.now() - t0, sbError: r.sbError, summary: only !== null ? summary(only) : null };
  } finally { ownersIn.forEach((o) => active.delete(o)); }
}

async function checkOne(owner, domain, trigger) {
  const s = get(owner, cleanDomain(domain));
  if (!s) return { ok: false, reason: "not_found" };
  const t0 = Date.now();
  const r = await checkList([s]);
  const x = r.byOwner[s.owner];
  const c = { total: 1, ok: 0, flagged: 0, suspicious: 0, down: 0, pending: 0 }; c[s.status]++;
  recordRun({
    owner: s.owner, at: new Date().toISOString(), ms: Date.now() - t0, trigger: trigger || "web", single: s.domain,
    checked: 1, summary: c, changes: x.changes, rows: [snapshotRow(s)],
    problems: s.status === "flagged" || s.status === "suspicious" || s.status === "down" ? [{ domain: s.domain, group: s.group || "", status: s.status, note: describe(s) }] : [],
    sbError: r.sbError || null, telegram: "none",
  });
  return { ok: true, site: s };
}

function summary(owner) {
  const c = { total: 0, ok: 0, flagged: 0, suspicious: 0, down: 0, pending: 0 };
  list(owner).forEach((s) => { c.total++; c[s.status] = (c[s.status] || 0) + 1; });
  return c;
}

// Danh sách lần quét (không kèm bảng chi tiết cho nhẹ).
function getRuns(owner, limit) {
  const o = normOwner(owner);
  return runs.filter((r) => r.owner === o).slice(0, Math.max(1, Math.min(MAX_RUNS_PER_OWNER, limit || 30)))
    .map((r) => { const x = Object.assign({}, r); delete x.rows; delete x.problems; x.hasRows = Array.isArray(r.rows); return x; });
}
// Một lần quét đầy đủ (kèm bảng kết quả từng domain lúc đó). Chỉ trả về nếu đúng chủ.
function getRun(owner, id) {
  const o = normOwner(owner);
  return runs.find((r) => r.owner === o && (r.id === id || r.at === id)) || null;
}

function status(owner) {
  const o = normOwner(owner);
  const r = getRuns(o, 1)[0];
  const p = active.get(o) || null;
  return {
    running: !!p, progress: p, lastRun: r ? r.at : null, intervalMin: config.sitewatchIntervalMin, sb: config.has.sb,
    telegram: chatsFor(o).length > 0 && (bot.info().ownBot || !!config.telegramBotToken), tgChat: getSettings(o).tgChat,
    summary: summary(o),
  };
}

function startScheduler(intervalMinutes) {
  const ms = Math.max(15, intervalMinutes || 60) * 60 * 1000;
  if (timer) clearInterval(timer);
  timer = setInterval(() => {
    runAll({ trigger: "auto" }).catch((e) => console.error("sitewatch.runAll lỗi:", e.message));
  }, ms);
  if (timer.unref) timer.unref();
  return ms;
}

module.exports = {
  load, list, get, addMany, remove, setGroup, allowTarget, runAll, checkOne, status, getRuns, getRun,
  getSettings, setSettings, chatsFor, ownerForChat, startScheduler, parseDomains, describe,
};
