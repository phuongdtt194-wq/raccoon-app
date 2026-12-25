// Ép index qua SpeedyIndex (REST API v2). Chỉ gửi PAGE của WordPress + trang chủ.
// Endpoint / định dạng lấy theo thư viện chính thức của SpeedyIndex (npm + PyPI "speedyindex").
const dnsp = require("dns").promises;
const net = require("net");
const store = require("./store");
const db = require("./indexstore");
const { DErr, msg, encrypt, decrypt, rid, mapLimit } = require("./common");

const API = "https://api.speedyindex.com";
const COST = 100; // token / URL — Google chỉ còn chế độ trả theo kết quả (pay_per_indexed)
const DAY = 86400e3;
const WEEK = 7 * DAY;
const MAX_DOMAINS = 50;
const API_MAX = 10000; // tối đa của SpeedyIndex cho một task
const DEF_LIMIT = 100;
const DOMAIN = /^(?=.{4,190}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString();
const bare = (h) => String(h).toLowerCase().replace(/^www\./, "");
const text = (e) => ({ vi: e.vi || e.message, en: e.en || e.message });
const T = { fetch: (u, o) => fetch(u, o), lookup: (h) => dnsp.lookup(h, { all: true }), wait: 2000 };

// ---------- SpeedyIndex ----------
async function api(key, method, path, body) {
  for (let n = 0; ; n++) {
    let res;
    try {
      res = await T.fetch(API + path, { method, headers: Object.assign({ Authorization: key, Accept: "application/json", "User-Agent": "raccoon" }, body ? { "Content-Type": "application/json" } : {}), body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(60000) });
    } catch (e) { throw Object.assign(new DErr(502, "Không kết nối được SpeedyIndex: " + e.message, "Cannot reach SpeedyIndex: " + e.message), { lost: true }); }
    if (res.status === 429 && n < 4) { const ra = Number(res.headers.get("retry-after")); await sleep(ra > 0 ? Math.min(ra * 1000, 60000) : T.wait * 2 ** n); continue; }
    const raw = await res.text();
    let d = null;
    try { d = JSON.parse(raw); } catch (e) { /* không phải JSON */ }
    if (res.status === 401 || res.status === 403) throw new DErr(400, "API key SpeedyIndex không đúng hoặc đã bị thu hồi", "The SpeedyIndex API key is wrong or revoked");
    if (!res.ok || !d || (d.code !== undefined && d.code !== 0)) {
      const c = d && d.code, why = (d && (d.error || d.message)) || (c === 1 ? "không đủ token hoặc không tìm thấy" : c === 2 ? "dữ liệu gửi không hợp lệ" : c === 3 || c === -2 ? "máy chủ đang quá tải" : "HTTP " + res.status);
      throw Object.assign(new DErr(res.status >= 500 ? 502 : 400, "SpeedyIndex: " + why, "SpeedyIndex: " + why), { lost: res.status >= 500 || (res.ok && !d) });
    }
    return d;
  }
}
async function balanceOf(key) {
  const b = (await api(key, "GET", "/v2/account")).balance || {};
  const n = Number(b.tokens);
  if (!Number.isFinite(n)) throw new DErr(502, "SpeedyIndex không trả về số dư token", "SpeedyIndex did not return a token balance");
  return n;
}

// ---------- Cài đặt ----------
async function keyOf(owner) {
  const c = await db.getCfg(owner);
  if (!c || !c.keyEnc) throw new DErr(400, "Chưa có API key SpeedyIndex — thêm ở Ép index › Cài đặt", "No SpeedyIndex API key yet — add it in Force index › Settings");
  return decrypt(c.keyEnc);
}
const limitOf = (c) => (c && c.info && c.info.limit) || DEF_LIMIT;
async function config(owner) {
  const c = await db.getCfg(owner), out = { connected: !!(c && c.keyEnc), limit: limitOf(c), cost: COST, balance: null };
  if (out.connected) try { out.balance = await balanceOf(decrypt(c.keyEnc)); } catch (e) { out.error = text(e); }
  return out;
}
async function saveConfig(owner, b) {
  const c = (await db.getCfg(owner)) || { info: {} };
  if (b.limit !== undefined && b.limit !== "") {
    const n = Number(b.limit);
    if (!Number.isInteger(n) || n < 1 || n > API_MAX) throw new DErr(400, "Giới hạn phải từ 1 đến " + API_MAX, "The limit must be between 1 and " + API_MAX);
    c.info = Object.assign({}, c.info, { limit: n });
  }
  const key = String(b.key || "").trim();
  if (key) { if (/\s/.test(key) || key.length > 300) throw new DErr(400, "API key không hợp lệ", "Invalid API key"); await balanceOf(key); c.keyEnc = encrypt(key); }
  await db.setCfg(owner, c);
  if (key) await store.log(owner, "index.key", "SpeedyIndex");
  return config(owner);
}
async function removeKey(owner) {
  const c = (await db.getCfg(owner)) || {};
  await db.setCfg(owner, { info: c.info || {}, keyEnc: null });
  await store.log(owner, "index.key", "removed");
  return config(owner);
}

// ---------- Đọc danh sách page của web ----------
function privateIp(ip) {
  if (net.isIPv6(ip)) return /^(::1?$|f[cd]|fe[89ab]|::ffff:)/i.test(ip);
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b < 128);
}
// Chỉ đi theo chuyển hướng trong cùng domain (có / không www). Sang domain khác → away
async function get(url, host) {
  for (let i = 0; i < 5; i++) {
    const u = new URL(url);
    if (bare(u.hostname) !== bare(host)) return { status: 0, away: u.hostname };
    let ips;
    try { ips = await T.lookup(u.hostname); } catch (e) { return { status: 0, err: "không phân giải được DNS" }; }
    if (!ips.length || ips.some((x) => privateIp(x.address))) return { status: 0, err: "địa chỉ IP không hợp lệ" };
    let r;
    try { r = await T.fetch(url, { redirect: "manual", headers: { "User-Agent": "Mozilla/5.0 (compatible; RaccoonIndex/1.0)", Accept: "*/*" }, signal: AbortSignal.timeout(20000) }); } catch (e) { return { status: 0, err: (e.cause && e.cause.code) || e.message }; }
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) { try { url = new URL(r.headers.get("location"), url).href; } catch (e) { return { status: r.status }; } continue; }
    const body = (await r.text()).slice(0, 8e6);
    return { status: r.status, body, url, pages: Number(r.headers.get("x-wp-totalpages")) || 1 };
  }
  return { status: 0, err: "chuyển hướng vòng" };
}
const ent = (s) => s.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&amp;/g, "&").replace(/&#0?38;/g, "&").trim();
const locs = (xml) => [...String(xml).matchAll(/<loc>\s*([\s\S]*?)\s*<\/loc>/gi)].map((m) => ent(m[1]));
const norm = (u) => { try { const x = new URL(u); return bare(x.hostname) + (x.pathname.replace(/\/+$/, "") || "") + x.search; } catch (e) { return u; } };
async function sitemapPages(base, host, first, more) {
  const a = await get(base + first, host);
  if (a.status !== 200 || !/<urlset[\s>]/i.test(a.body)) return [];
  let out = locs(a.body);
  for (const u of await more(a)) { const x = await get(u, host); if (x.status !== 200 || !/<urlset[\s>]/i.test(x.body)) break; out = out.concat(locs(x.body)); }
  return out;
}
const SOURCES = [
  { name: "page-sitemap.xml", noindex: true, read: (b, h) => sitemapPages(b, h, "/page-sitemap.xml", async () => {
    const i = await get(b + "/sitemap_index.xml", h); // nhiều page thì Rank Math / Yoast chia ra page-sitemap2.xml…
    return i.status === 200 ? locs(i.body).filter((u) => /\/page-sitemap\d+\.xml$/.test(u) && !/page-sitemap1\.xml$/.test(u)).slice(0, 50) : [];
  }) },
  { name: "wp-sitemap-posts-page-1.xml", read: (b, h) => sitemapPages(b, h, "/wp-sitemap-posts-page-1.xml", async (a) => (locs(a.body).length < 2000 ? [] : [2, 3, 4, 5].map((n) => b + "/wp-sitemap-posts-page-" + n + ".xml"))) },
  { name: "wp-json/wp/v2/pages", read: async (b, h) => {
    const out = [];
    for (let p = 1, last = 1; p <= last && p <= 100; p++) {
      const r = await get(b + "/wp-json/wp/v2/pages?per_page=100&_fields=link" + (p > 1 ? "&page=" + p : ""), h);
      let d = null;
      try { d = JSON.parse(r.body); } catch (e) { /* không phải JSON */ }
      if (r.status !== 200 || !Array.isArray(d)) { if (p === 1) return []; throw new DErr(400, "Đọc danh sách page bị đứt giữa chừng", "The page list was cut off"); }
      out.push(...d.map((x) => x && x.link).filter(Boolean)); last = r.pages;
    }
    return out;
  } },
];
// home: chỉ lấy trang chủ (lệnh /idh), không cần sitemap nên web không phải WordPress cũng dùng được
async function pagesOf(domain, home) {
  const h = await get("https://" + domain + "/", domain);
  if (h.away) throw new DErr(400, "Domain đang chuyển hướng sang " + h.away + " nên không ép index", "The domain redirects to " + h.away + ", so it is not submitted");
  if (h.status !== 200) throw new DErr(400, "Trang chủ chưa trả 200 (" + (h.err || "HTTP " + h.status) + ")", "The homepage does not return 200 (" + (h.err || "HTTP " + h.status) + ")");
  const base = new URL(h.url).origin, warns = [];
  if ((h.body.match(/<meta[^>]+>/gi) || []).some((m) => /name=["']?(robots|googlebot)/i.test(m) && /noindex/i.test(m))) warns.push(msg("Trang chủ đang đặt noindex, Google sẽ không index", "The homepage is set to noindex, Google will not index it"));
  if (home) return { urls: [base + "/"], source: "home", warns };
  for (const s of SOURCES) {
    const all = await s.read(base, domain);
    const ok = all.filter((u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) && bare(x.hostname) === bare(domain); } catch (e) { return false; } });
    if (!ok.length) continue; // không có, hoặc sitemap còn chứa toàn địa chỉ của domain cũ
    if (!s.noindex) warns.push(msg("Lấy từ " + s.name + ", nguồn này không tự loại trang noindex", "Taken from " + s.name + ", which does not exclude noindex pages"));
    const seen = new Set(), urls = [];
    for (const u of [base + "/"].concat(ok)) { const k = norm(u); if (!seen.has(k)) { seen.add(k); urls.push(u); } }
    return { urls, source: s.name, warns };
  }
  throw new DErr(400, "Không lấy được danh sách page (đã thử page-sitemap.xml, wp-sitemap-posts-page-1.xml và wp-json)", "Could not get the page list (tried page-sitemap.xml, wp-sitemap-posts-page-1.xml and wp-json)");
}

// ---------- Xem trước ----------
const cleanDomain = (s) => String(s || "").trim().toLowerCase().replace(/^https?:\/\//, "").split(/[/?#]/)[0].replace(/\.$/, "");
async function recent(owner) {
  const m = new Map();
  for (const t of await db.since(owner, new Date(Date.now() - WEEK).toISOString())) if (t.status !== "error") for (const u of t.urls) { const k = norm(u); if (!m.has(k) || m.get(k) < t.at) m.set(k, t.at); }
  return m;
}
const previews = new Map();
async function plan(owner, input) {
  const c = await db.getCfg(owner), key = await keyOf(owner), limit = limitOf(c), home = !!(input && input.home);
  const names = [...new Set(String((input && input.text) || "").split(/[\s,;]+/).map(cleanDomain).filter(Boolean))];
  if (!names.length) throw new DErr(400, "Chưa nhập domain nào", "No domains entered");
  if (names.length > MAX_DOMAINS) throw new DErr(400, `Tối đa ${MAX_DOMAINS} domain mỗi lần`, `Up to ${MAX_DOMAINS} domains at a time`);
  const [balance, sent] = [await balanceOf(key), await recent(owner)];
  const rows = names.map((d) => ({ domain: d, urls: [], found: 0, skipped: 0, issues: [], warns: [] }));
  await mapLimit(rows, 5, async (r) => {
    if (!DOMAIN.test(r.domain)) { r.issues.push(msg("Domain không hợp lệ", "Invalid domain")); return; }
    try {
      const p = await pagesOf(r.domain, home);
      r.found = p.urls.length; r.source = p.source; r.warns = p.warns;
      r.urls = p.urls.filter((u) => !sent.has(norm(u)));
      r.skipped = r.found - r.urls.length;
      if (!r.urls.length) r.issues.push(home ? msg("Trang chủ đã gửi trong 7 ngày qua", "The homepage was submitted in the last 7 days") : msg("Tất cả " + r.found + " page đã gửi trong 7 ngày qua", "All " + r.found + " pages were submitted in the last 7 days"));
    } catch (e) { r.issues.push(text(e)); }
  });
  const seen = new Set(); // a.com và www.a.com cùng một web
  for (const r of rows) { if (r.issues.length) continue; r.urls = r.urls.filter((u) => { const k = norm(u); if (seen.has(k)) return false; seen.add(k); return true; }); if (!r.urls.length) r.issues.push(msg("Trùng với domain khác trong danh sách", "Duplicate of another domain in the list")); }
  const total = rows.reduce((s, r) => s + (r.issues.length ? 0 : r.urls.length), 0), tokens = total * COST, blocks = [];
  if (total > limit) blocks.push(msg(`Vượt giới hạn: ${total} URL, tối đa ${limit} URL mỗi lượt (đổi ở Cài đặt)`, `Over the limit: ${total} URLs, up to ${limit} per run (change it in Settings)`));
  if (tokens > balance) blocks.push(msg(`Không đủ token: cần ${tokens}, còn ${balance}, thiếu ${tokens - balance}`, `Not enough tokens: ${tokens} needed, ${balance} left, ${tokens - balance} short`));
  return { rows, total, tokens, balance, limit, blocks };
}
async function preview(owner, input) {
  const p = await plan(owner, input), id = rid("ip");
  for (const [k, v] of previews) if (Date.now() - v.t > 15 * 60e3) previews.delete(k);
  previews.set(id, { owner, p, t: Date.now() });
  return Object.assign({ id }, p);
}

// ---------- Gửi ----------
const queue = new Map(); // mỗi tài khoản gửi lần lượt, để không gửi trùng và không tiêu quá số dư
function locked(owner, fn) {
  const p = (queue.get(owner) || Promise.resolve()).catch(() => {}).then(fn);
  queue.set(owner, p);
  p.catch(() => {}).then(() => { if (queue.get(owner) === p) queue.delete(owner); });
  return p;
}
// Mất phản hồi lúc tạo task: tìm lại theo tiêu đề, tuyệt đối không gửi lại mù (tốn token)
async function findByTitle(key, title) {
  const l = (await api(key, "GET", "/v2/task/google/indexer/list/0")).result || [];
  const t = l.find((x) => x.title === title);
  return t && t.id;
}
async function submit(owner, p, by, via) {
  return locked(owner, async () => {
    if (p.blocks.length) { const b = p.blocks[0]; throw new DErr(400, b.vi, b.en); }
    const key = await keyOf(owner), sent = await recent(owner);
    const rows = p.rows.filter((r) => !r.issues.length).map((r) => ({ domain: r.domain, urls: r.urls.filter((u) => !sent.has(norm(u))) })).filter((r) => r.urls.length);
    if (!rows.length) throw new DErr(400, "Không có URL nào để gửi (đã gửi trong 7 ngày qua hoặc không đọc được danh sách page)", "Nothing to submit (already submitted in the last 7 days or no page list)");
    const need = rows.reduce((s, r) => s + r.urls.length, 0) * COST, before = await balanceOf(key);
    if (need > before) throw new DErr(400, `Không đủ token: cần ${need}, còn ${before}, thiếu ${need - before}`, `Not enough tokens: ${need} needed, ${before} left, ${need - before} short`);
    const done = [];
    for (const r of rows) {
      const t = { id: rid("ix"), owner, domain: r.domain, urls: r.urls, by, via, at: now(), status: "sending", dueAt: new Date(Date.now() + 10 * 60e3).toISOString() };
      t.title = "raccoon " + r.domain + " " + t.id;
      await db.saveTask(t);
      try {
        const d = await api(key, "POST", "/v2/task/google/indexer/create", { title: t.title, urls: r.urls, pay_per_indexed: true });
        if (!d.task_id) throw Object.assign(new DErr(502, "SpeedyIndex không trả về mã task", "SpeedyIndex returned no task ID"), { lost: true });
        t.taskId = String(d.task_id);
      } catch (e) {
        if (e.lost) { await sleep(T.wait); try { t.taskId = await findByTitle(key, t.title); } catch (x) { /* thử lại ở lượt sau */ } }
        if (!t.taskId) { t.status = e.lost ? "unknown" : "error"; t.error = e.lost ? msg("Không rõ SpeedyIndex đã nhận chưa (" + text(e).vi + "). Raccoon sẽ tự kiểm tra lại, không gửi trùng", "Unclear whether SpeedyIndex received it (" + text(e).en + "). Raccoon will check again and will not resubmit") : text(e); if (!e.lost) t.dueAt = null; }
      }
      if (t.taskId) { t.status = "sent"; t.dueAt = new Date(new Date(t.at).getTime() + WEEK).toISOString(); }
      await db.saveTask(t);
      done.push(t);
    }
    const ok = done.filter((t) => t.status === "sent"), est = ok.reduce((s, t) => s + t.urls.length, 0) * COST;
    let after = null;
    try { after = await balanceOf(key); } catch (e) { /* chỉ để hiển thị */ }
    const real = after !== null && before - after > 0 && before - after <= need;
    await store.log(owner, "index.send", by + " · " + done.map((t) => t.domain + ": " + t.urls.length + " URL" + (t.taskId ? " · task " + t.taskId : " · " + t.error.vi)).join("; "));
    return { tasks: done.map(view), urls: ok.reduce((s, t) => s + t.urls.length, 0), tokens: real ? before - after : est, exact: real, balance: after };
  });
}
async function send(owner, id, by) {
  const v = previews.get(String(id));
  if (!v || v.owner !== owner || Date.now() - v.t > 15 * 60e3) throw new DErr(400, "Bản xem trước đã hết hạn, bấm Xem trước lại", "The preview has expired, run it again");
  previews.delete(String(id)); // mỗi bản xem trước chỉ gửi được một lần
  return submit(owner, v.p, by, "web");
}
// Dùng cho Telegram và Clone & 301: cùng các kiểm tra như bước xem trước
async function run(owner, domains, by, via, home) {
  const p = await plan(owner, { text: domains.join("\n"), home });
  if (p.blocks.length || p.rows.every((r) => r.issues.length)) return { p, res: null };
  return { p, res: await submit(owner, p, by, via) };
}

// ---------- Theo dõi + báo cáo ngày thứ 7 ----------
function view(t) { const { owner, ...v } = t; return v; }
async function tasks(owner) { return (await db.listTasks(owner)).map(view); }
async function readReport(key, t) {
  const st = ((await api(key, "POST", "/v2/task/google/indexer/status", { task_ids: [t.taskId] })).result || [])[0] || {};
  const r = (await api(key, "POST", "/v2/task/google/indexer/fullreport", { task_id: t.taskId })).result || {};
  const yes = new Set((r.indexed_links || []).map((x) => norm(x.url || x))), no = new Map((r.unindexed_links || []).map((x) => [norm(x.url || x), x.error_code]));
  return { at: now(), completed: !!st.is_completed, indexed: t.urls.filter((u) => yes.has(norm(u))), unindexed: t.urls.filter((u) => !yes.has(norm(u))).map((u) => ({ url: u, code: no.has(norm(u)) ? no.get(norm(u)) : null })) };
}
async function refresh(owner, id) {
  const t = await db.getTask(owner, id);
  if (!t) throw new DErr(404, "Không tìm thấy lần gửi", "Submission not found");
  if (!t.taskId) throw new DErr(400, "Lần gửi này chưa có mã task", "This submission has no task ID");
  t.report = await readReport(await keyOf(owner), t);
  if (t.status === "sent" && t.report.completed && Date.now() - new Date(t.at) >= WEEK) finish(t);
  await db.saveTask(t);
  return view(t);
}
function finish(t) { t.status = "done"; t.dueAt = null; t.refund = t.report.unindexed.length * COST; }
async function tick() {
  const out = new Map();
  for (const t of await db.claimDue()) {
    try {
      const key = await keyOf(t.owner), age = Date.now() - new Date(t.at);
      if (!t.taskId) { // bị ngắt lúc đang gửi
        t.taskId = await findByTitle(key, t.title) || undefined;
        if (t.taskId) { t.status = "sent"; delete t.error; t.dueAt = new Date(new Date(t.at).getTime() + WEEK).toISOString(); }
        else if (age > 3600e3) { t.status = "error"; t.dueAt = null; t.error = msg("SpeedyIndex không nhận được lần gửi này", "SpeedyIndex did not receive this submission"); }
        else { t.status = "unknown"; t.dueAt = new Date(Date.now() + 30 * 60e3).toISOString(); }
      } else {
        t.report = await readReport(key, t);
        if (t.report.completed || age > WEEK + 3 * DAY) { finish(t); if (!out.has(t.owner)) out.set(t.owner, []); out.get(t.owner).push(t); }
        else t.dueAt = new Date(Date.now() + 6 * 3600e3).toISOString(); // SpeedyIndex chưa chốt, 6 giờ sau xem lại
      }
      await db.saveTask(t);
    } catch (e) { console.error("index report:", t.domain, e.message); }
  }
  for (const [owner, l] of out) await notify(owner, l);
}
const h = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
async function notify(owner, l) {
  const yes = l.reduce((s, t) => s + t.report.indexed.length, 0), all = l.reduce((s, t) => s + t.urls.length, 0), back = l.reduce((s, t) => s + t.refund, 0);
  const body = "📊 <b>Báo cáo ép index sau 7 ngày</b>\nĐã index <b>" + yes + "/" + all + "</b> page · hoàn khoảng " + back + " token\n" + l.slice(0, 30).map((t) => "• <code>" + h(t.domain) + "</code>: " + t.report.indexed.length + "/" + t.urls.length + (t.report.unindexed.length ? ", chưa index:" + t.report.unindexed.slice(0, 5).map((x) => "\n    " + h(x.url) + (x.code === -1 ? " (noindex)" : x.code > 0 ? " (HTTP " + x.code + ")" : "")).join("") + (t.report.unindexed.length > 5 ? "\n    … và " + (t.report.unindexed.length - 5) + " page khác" : "") : "") + (t.report.completed ? "" : "\n    ⚠️ SpeedyIndex chưa chốt báo cáo này")).join("\n") + (l.length > 30 ? "\n… và " + (l.length - 30) + " domain khác" : "");
  try {
    for (const c of [...new Set((await store.tgList(owner)).map((x) => x.chatId))]) {
      let r = { ok: false };
      try { r = await require("../sitewatchbot").sendToChats([c], body); } catch (e) { /* thử bot chính */ }
      if (!r || !r.ok) try { await require("../telegram").sendTelegram(body, c); } catch (e) { /* bỏ qua */ }
    }
  } catch (e) { console.error("index telegram:", e.message); }
}
async function history(owner) { return (await store.getLog(owner, 1000)).filter((l) => /^index\./.test(l.action)).slice(0, 200); }
let timer = null;
function boot() {
  if (timer) return;
  timer = setInterval(() => tick().catch((e) => console.error("index tick:", e.message)), 10 * 60e3);
  if (timer.unref) timer.unref();
}
module.exports = { config, saveConfig, removeKey, preview, send, run, pagesOf, tasks, refresh, history, boot, COST, keyOf, get, _test: { T, tick, norm, plan, privateIp } };
