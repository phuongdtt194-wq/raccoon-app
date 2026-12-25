// Cài Google Search Console tự động: bản ghi TXT trên Cloudflare → xác minh → thêm web → gửi sitemap → ép index toàn bộ page.
// API lấy theo đặc tả chính thức: Site Verification v1 + Search Console v1. Chạy nền từng bước, khởi động lại vẫn làm tiếp.
const crypto = require("crypto");
const dnsp = require("dns").promises;
const store = require("./store");
const db = require("./gscstore");
const conns = require("./connections");
const cf = require("./cf");
const indexer = require("./indexer");
const { DErr, msg, encrypt, decrypt, rid, mapLimit } = require("./common");

const SV = "https://www.googleapis.com/siteVerification/v1", SC = "https://searchconsole.googleapis.com/webmasters/v3";
// verify_only: đủ để xác minh và thêm chủ sở hữu, không gỡ được quyền sở hữu của domain đang có
const NEED = ["https://www.googleapis.com/auth/webmasters", "https://www.googleapis.com/auth/siteverification.verify_only"];
const MAX_SITES = 1000; // giới hạn của Google cho một tài khoản
const LIMIT = 30 * 60e3, SM_WAIT = 10 * 60e3;
const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i;
const text = (e) => ({ vi: e.vi || e.message, en: e.en || e.message });
const now = () => new Date().toISOString();
const later = (s) => new Date(Date.now() + s * 1000).toISOString();
const T = { fetch: (u, o) => fetch(u, o), txt: txtAt, get: indexer.get, index: indexer.run };

// ---------- Google ----------
async function call(url, o) {
  let res;
  try { res = await T.fetch(url, Object.assign({ signal: AbortSignal.timeout(30000) }, o)); } catch (e) { throw Object.assign(new DErr(502, "Không kết nối được Google: " + e.message, "Cannot reach Google: " + e.message), { again: true }); }
  const raw = await res.text();
  let d = {};
  try { d = raw ? JSON.parse(raw) : {}; } catch (e) { /* không phải JSON */ }
  if (res.ok) return d;
  const why = (d.error && d.error.message) || d.error_description || d.error || "HTTP " + res.status;
  const off = /has not been used in project|it is disabled|SERVICE_DISABLED/i.test(raw);
  throw Object.assign(new DErr(res.status >= 500 ? 502 : 400, off ? "Dự án Google Cloud chưa bật API: " + String(why).split(". ")[0] : "Google báo lỗi: " + why, off ? "An API is not enabled in the Google Cloud project: " + String(why).split(". ")[0] : "Google error: " + why), { http: res.status, code: typeof d.error === "string" ? d.error : "", again: res.status === 429 || res.status >= 500 });
}
const form = (o) => ({ method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o).toString() });
const secretOf = (c) => (c && c.keyEnc ? JSON.parse(decrypt(c.keyEnc)) : {});
const tokens = new Map(); // owner → access token còn hạn
async function accessToken(owner) {
  const hit = tokens.get(owner);
  if (hit && hit.exp > Date.now()) return hit.token;
  const c = await db.getCfg(owner), k = secretOf(c);
  if (!k.refresh) throw new DErr(400, "Chưa kết nối tài khoản Google", "No Google account connected");
  let d;
  try { d = await call("https://oauth2.googleapis.com/token", form({ client_id: k.id, client_secret: k.secret, refresh_token: k.refresh, grant_type: "refresh_token" })); } catch (e) {
    if (e.code !== "invalid_grant") throw e;
    c.info.dead = true;
    await db.setCfg(owner, c);
    throw new DErr(400, "Kết nối Google đã hết hiệu lực, cần kết nối lại", "The Google connection has expired, connect again");
  }
  tokens.set(owner, { token: d.access_token, exp: Date.now() + (Number(d.expires_in) || 3600) * 1000 - 120e3 });
  return d.access_token;
}
async function g(owner, method, url, body) {
  const t = await accessToken(owner);
  try { return await call(url, { method, headers: Object.assign({ Authorization: "Bearer " + t, Accept: "application/json" }, body ? { "Content-Type": "application/json" } : {}), body: body ? JSON.stringify(body) : undefined }); } catch (e) { if (e.http === 401) tokens.delete(owner); throw e; }
}

// ---------- Cài đặt + đăng nhập Google ----------
async function config(owner, redirectUri) {
  const c = await db.getCfg(owner), k = secretOf(c), i = (c && c.info) || {};
  const out = { hasClient: !!k.id, connected: !!k.refresh && !i.dead, dead: !!i.dead, email: i.email || "", owners: i.owners || [], auto: i.auto !== false, index: i.index !== false, max: MAX_SITES, sites: null, redirectUri };
  if (out.connected) try { out.sites = ((await g(owner, "GET", SC + "/sites")).siteEntry || []).length; } catch (e) { out.error = text(e); const n = await db.getCfg(owner); if (n.info.dead) { out.dead = true; out.connected = false; } }
  return out;
}
async function saveConfig(owner, b, redirectUri) {
  const c = (await db.getCfg(owner)) || { info: {} };
  const id = String(b.clientId || "").trim(), secret = String(b.clientSecret || "").trim();
  if (id || secret) {
    if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)) throw new DErr(400, "Client ID phải kết thúc bằng .apps.googleusercontent.com", "The client ID must end with .apps.googleusercontent.com");
    if (!secret || /\s/.test(secret) || secret.length > 200) throw new DErr(400, "Thiếu Client secret hoặc không hợp lệ", "The client secret is missing or invalid");
    c.keyEnc = encrypt(JSON.stringify({ id, secret })); // đổi client thì phải đăng nhập lại
    c.info = Object.assign({}, c.info, { email: "", dead: false });
    tokens.delete(owner);
    await store.log(owner, "gsc.client", "Google OAuth client");
  }
  if (b.owners !== undefined) {
    const l = [...new Set(String(b.owners).split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean))];
    const bad = l.find((x) => !EMAIL.test(x));
    if (bad) throw new DErr(400, "Email không hợp lệ: " + bad, "Invalid email: " + bad);
    if (l.length > 10) throw new DErr(400, "Tối đa 10 email", "Up to 10 emails");
    c.info = Object.assign({}, c.info, { owners: l });
    await store.log(owner, "gsc.owners", l.join(", ") || "trống");
  }
  if (b.auto !== undefined) c.info = Object.assign({}, c.info, { auto: !!b.auto });
  if (b.index !== undefined) c.info = Object.assign({}, c.info, { index: !!b.index });
  await db.setCfg(owner, c);
  return config(owner, redirectUri);
}
async function disconnect(owner, redirectUri) {
  const c = await db.getCfg(owner), k = secretOf(c);
  if (k.refresh) try { await call("https://oauth2.googleapis.com/revoke", form({ token: k.refresh })); } catch (e) { /* đã bị thu hồi từ trước */ }
  tokens.delete(owner);
  if (c) await db.setCfg(owner, { keyEnc: k.id ? encrypt(JSON.stringify({ id: k.id, secret: k.secret })) : null, info: Object.assign({}, c.info, { email: "", dead: false }) });
  await store.log(owner, "gsc.connect", "removed");
  return config(owner, redirectUri);
}
const states = new Map(); // state → { owner, verifier, redirectUri, exp }: chỉ đúng tài khoản Raccoon đã bấm Kết nối mới đổi được mã
async function authUrl(owner, redirectUri) {
  const k = secretOf(await db.getCfg(owner));
  if (!k.id) throw new DErr(400, "Nhập Client ID và Client secret trước", "Enter the client ID and client secret first");
  for (const [s, v] of states) if (v.exp < Date.now() || v.owner === owner) states.delete(s);
  const state = crypto.randomBytes(24).toString("hex"), verifier = crypto.randomBytes(48).toString("base64url");
  states.set(state, { owner, verifier, redirectUri, exp: Date.now() + 15 * 60e3 });
  return { url: "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({ client_id: k.id, redirect_uri: redirectUri, response_type: "code", scope: ["openid", "email"].concat(NEED).join(" "), access_type: "offline", prompt: "consent select_account", state, code_challenge: crypto.createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" }) };
}
async function exchange(owner, b) {
  const s = states.get(String(b.state || ""));
  if (!s || s.owner !== owner || s.exp < Date.now()) throw new DErr(400, "Phiên kết nối đã hết hạn, bấm Kết nối Google lại", "The connection session has expired, click Connect Google again");
  states.delete(String(b.state));
  if (b.error || !b.code) throw new DErr(400, b.error === "access_denied" ? "Bạn đã từ chối cấp quyền" : "Google không trả về mã đăng nhập", b.error === "access_denied" ? "Access was denied" : "Google returned no sign-in code");
  const c = await db.getCfg(owner), k = secretOf(c);
  const d = await call("https://oauth2.googleapis.com/token", form({ client_id: k.id, client_secret: k.secret, code: String(b.code), code_verifier: s.verifier, redirect_uri: s.redirectUri, grant_type: "authorization_code" }));
  const got = String(d.scope || "").split(" ");
  if (NEED.some((x) => !got.includes(x))) throw new DErr(400, "Chưa cấp đủ quyền. Kết nối lại và tick hết các ô quyền Search Console và Site Verification", "Not all permissions were granted. Connect again and tick every Search Console and Site Verification box");
  if (!d.refresh_token) throw new DErr(400, "Google không trả về quyền truy cập lâu dài, thử kết nối lại", "Google returned no long-term access, try again");
  let email = "";
  try { email = JSON.parse(Buffer.from(d.id_token.split(".")[1], "base64url").toString()).email || ""; } catch (e) { /* chỉ để hiển thị */ }
  await db.setCfg(owner, { keyEnc: encrypt(JSON.stringify({ id: k.id, secret: k.secret, refresh: d.refresh_token })), info: Object.assign({}, c.info, { email, dead: false }) });
  tokens.delete(owner);
  await store.log(owner, "gsc.connect", email);
  return { email };
}

// ---------- Cài cho một domain ----------
async function enabled(owner) { const c = await db.getCfg(owner); return !!(c && c.info && c.info.auto !== false && !c.info.dead && secretOf(c).refresh); }
async function enqueue(owner, domain, by, force) {
  const old = (await db.listTasks(owner)).find((t) => t.domain === domain && t.status === "running");
  if (old) return view(old);
  const t = { id: rid("gs"), owner, domain, by, at: now(), startAt: now(), status: "running", dueAt: now(), warns: [] };
  if (force) t.force = true; // lệnh /au: luôn ép index, kể cả khi đã tắt ở Cài đặt
  await db.saveTask(t);
  return view(t);
}
// Lệnh /au: chạy đủ GSC + sitemap + ép index cho web đang có sẵn. Kiểm tra trước để báo lỗi ngay, không đợi chạy nền
const DOMAIN = /^(?=.{4,190}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
async function optimize(owner, input, by) {
  const names = [...new Set(String(input).split(/[\s,;]+/).map((x) => x.toLowerCase().replace(/^https?:\/\//, "").split(/[/?#]/)[0].replace(/^www\./, "")).filter(Boolean))];
  if (!names.length) throw new DErr(400, "Chưa nhập domain nào", "No domains entered");
  if (names.length > 50) throw new DErr(400, "Tối đa 50 domain mỗi lần", "Up to 50 domains at a time");
  await accessToken(owner);
  const { zones } = await conns.allZones(owner), out = { ok: [], bad: [] };
  await mapLimit(names, 5, async (d) => {
    try {
      if (!DOMAIN.test(d)) throw new DErr(400, "Domain không hợp lệ", "Invalid domain");
      if (!conns.zoneForHost(zones, d)) throw new DErr(400, "Không tìm thấy zone Cloudflare của " + d, "No connected Cloudflare zone for " + d);
      const r = await T.get("https://" + d + "/", d);
      if (r.away) throw new DErr(400, "Domain đang chuyển hướng sang " + r.away, "The domain redirects to " + r.away);
      if (r.status !== 200) throw new DErr(400, "Trang chủ chưa trả 200 (" + (r.err || "HTTP " + r.status) + ")", "The homepage does not return 200 (" + (r.err || "HTTP " + r.status) + ")");
      await enqueue(owner, d, by, true);
      out.ok.push(d);
    } catch (e) { out.bad.push({ domain: d, error: text(e) }); }
  });
  return out;
}
async function retry(owner, id) {
  const t = await db.getTask(owner, id);
  if (!t) throw new DErr(404, "Không tìm thấy lần cài này", "Setup not found");
  if (t.status === "running" || t.status === "done") throw new DErr(400, "Lần cài này không cần chạy lại", "This setup does not need to run again");
  Object.assign(t, { status: "running", startAt: now(), dueAt: now(), warns: [], error: null, txt: false, extra: false, noSitemap: false });
  await db.saveTask(t);
  return view(t);
}
// Hỏi thẳng nameserver của domain, để không gọi Google khi bản ghi chưa lên
async function txtAt(zone, host) {
  const ns = (await dnsp.resolve4(zone.nameServers[0]))[0], r = new dnsp.Resolver({ timeout: 4000, tries: 2 });
  r.setServers([ns]);
  return (await r.resolveTxt(host)).map((x) => x.join(""));
}
const SITEMAPS = ["/sitemap_index.xml", "/wp-sitemap.xml", "/sitemap.xml"];
const wait = (t, s, note) => { t.note = note; t.dueAt = later(s); };
async function step(t) {
  const { owner, domain } = t, site = { type: "INET_DOMAIN", identifier: domain }, age = Date.now() - new Date(t.startAt);
  if (!t.txt) {
    const zone = conns.zoneForHost((await conns.allZones(owner)).zones, domain);
    if (!zone) throw new DErr(400, "Không tìm thấy zone Cloudflare của " + domain, "No connected Cloudflare zone for " + domain);
    const { token } = await g(owner, "POST", SV + "/token", { site, verificationMethod: "DNS_TXT" });
    if (!token) throw new DErr(502, "Google không trả về mã xác minh", "Google returned no verification token");
    const key = await conns.tokenFor(owner, zone.connId), recs = await cf.listDns(key, zone.id);
    if (!recs.some((r) => r.type === "TXT" && r.name === domain && String(r.content).replace(/"/g, "") === token)) await cf.createDns(key, zone.id, { type: "TXT", name: domain, content: '"' + token + '"', ttl: 60 }); // chỉ thêm, không đụng TXT khác
    Object.assign(t, { txt: true, token, ns: zone.nameServers });
  }
  if (!t.verified) {
    let seen = null;
    try { seen = (await T.txt({ nameServers: t.ns }, domain)).includes(t.token); } catch (e) { /* không hỏi được thì cứ để Google thử */ }
    if (seen !== true && age < 60e3) return wait(t, 10, msg("Chờ bản ghi TXT có hiệu lực", "Waiting for the TXT record"));
    try { await g(owner, "POST", SV + "/webResource?verificationMethod=DNS_TXT", { site }); } catch (e) {
      if (e.http !== 400 || age > LIMIT) throw e;
      return wait(t, 30, msg("Google chưa thấy bản ghi TXT, đang thử lại", "Google does not see the TXT record yet, retrying"));
    }
    t.verified = true;
  }
  const prop = SC + "/sites/" + encodeURIComponent("sc-domain:" + domain);
  if (!t.added) { await g(owner, "PUT", prop); t.added = true; }
  if (!t.extra) {
    const c = await db.getCfg(owner), l = ((c && c.info.owners) || []).filter((x) => x !== c.info.email);
    t.owners = [];
    for (const e of l) try { await g(owner, "POST", SV + "/webResource?verificationMethod=DNS_TXT", { site, owners: [e] }); t.owners.push(e); } catch (x) { if (x.again) throw x; t.warns.push(msg("Chưa thêm được " + e + ": " + text(x).vi, "Could not add " + e + ": " + text(x).en)); }
    t.extra = true;
  }
  if (!t.sitemap && !t.noSitemap) {
    let found = "";
    for (const p of SITEMAPS) { const r = await T.get("https://" + domain + p, domain); if (r.status === 200 && /<(urlset|sitemapindex)[\s>]/i.test(r.body)) { found = r.url; break; } }
    if (!found && age < SM_WAIT) return wait(t, 45, msg("Đã xác minh, đang tìm sitemap", "Verified, looking for the sitemap"));
    if (found) { await g(owner, "PUT", prop + "/sitemaps/" + encodeURIComponent(found)); t.sitemap = found; }
    else { t.noSitemap = true; t.warns.push(msg("Không tìm thấy sitemap nên chưa gửi", "No sitemap found, so none was submitted")); }
  }
  // Bước cuối: ép index toàn bộ page. Giới hạn số URL, số dư và "không gửi lại trong 7 ngày" do indexer kiểm tra
  if (!t.idx) {
    const c = await db.getCfg(owner);
    if (t.force || (c && c.info.index !== false)) try {
      const { p, res } = await T.index(owner, [domain], t.by, "gsc");
      const bad = res && res.tasks.find((x) => !x.taskId), why = p.blocks[0] || (p.rows[0] && p.rows[0].issues[0]);
      if (bad) throw new DErr(400, bad.error.vi, bad.error.en);
      if (res) t.idx = { urls: res.urls, tokens: res.tokens };
      else if (/đã gửi trong 7 ngày/.test(why.vi)) t.idx = { urls: 0, tokens: 0 }; // vừa gửi rồi, không phải lỗi
      else throw new DErr(400, why.vi, why.en);
    } catch (e) { t.warns.push(msg("Chưa ép index: " + text(e).vi, "Not force-indexed: " + text(e).en)); }
  }
  Object.assign(t, { status: t.warns.length ? "warn" : "done", dueAt: null, note: null, finishedAt: now() });
}
async function run(t) {
  try { await step(t); } catch (e) {
    if (e.again && Date.now() - new Date(t.startAt) < LIMIT) wait(t, 60, text(e));
    else Object.assign(t, { status: "error", error: text(e), note: null, dueAt: null, finishedAt: now() });
  }
  await db.saveTask(t);
  if (t.status === "running") return;
  await store.log(t.owner, "gsc.setup", t.by + " · " + t.domain + " · " + (t.error ? "lỗi: " + t.error.vi : "xong" + (t.sitemap ? " · " + t.sitemap : "")));
  await notify(t);
}
async function tick() { await mapLimit(await db.claimDue(), 4, (t) => run(t).catch((e) => console.error("gsc:", t.domain, e.message))); }

const h = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
async function notify(t) {
  const body = t.status === "error"
    ? "❌ <b>Chưa cài được Search Console</b> cho <code>" + h(t.domain) + "</code>\n<b>Lý do:</b> " + h(t.error.vi) + "\n<b>Hiện trạng:</b> web vẫn chạy bình thường" + (t.verified ? ", domain đã xác minh" : "") + "\n<b>Cách xử lý:</b> sửa theo lý do trên rồi vào web Raccoon › Search Console bấm <b>Cài lại</b>"
    : (t.warns.length ? "⚠️" : "✅") + " <b>Đã cài Search Console</b> cho <code>" + h(t.domain) + "</code>" + (t.sitemap ? "\nSitemap: " + h(t.sitemap) : "") + (t.idx ? "\nÉp index: " + (t.idx.urls ? t.idx.urls + " page, " + t.idx.tokens + " token, 7 ngày sau báo kết quả" : "các page đã gửi trong 7 ngày qua") : "") + (t.owners && t.owners.length ? "\nĐã thêm: " + h(t.owners.join(", ")) : "") + t.warns.map((w) => "\n⚠️ " + h(w.vi)).join("");
  try {
    for (const c of [...new Set((await store.tgList(t.owner)).map((x) => x.chatId))]) {
      let r = { ok: false };
      try { r = await require("../sitewatchbot").sendToChats([c], body); } catch (e) { /* thử bot chính */ }
      if (!r || !r.ok) try { await require("../telegram").sendTelegram(body, c); } catch (e) { /* bỏ qua */ }
    }
  } catch (e) { console.error("gsc telegram:", e.message); }
}
function view(t) { const { owner, token, ns, ...v } = t; return v; }
async function tasks(owner) { return (await db.listTasks(owner)).map(view); }
let timer = null;
function boot() {
  if (timer) return;
  timer = setInterval(() => tick().catch((e) => console.error("gsc tick:", e.message)), 10e3);
  if (timer.unref) timer.unref();
}
module.exports = { config, saveConfig, disconnect, authUrl, exchange, enabled, enqueue, optimize, retry, tasks, boot, _test: { T, tick, states, tokens } };
