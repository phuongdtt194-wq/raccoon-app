// Chống DDoS qua Cloudflare: áp một bộ custom rule (WAF) chuẩn cho nhiều domain + bật/tắt Under Attack Mode.
// Nguyên tắc: GỘP chứ không ghi đè — chỉ thêm/sửa/gỡ các rule do Raccoon tạo (ref bắt đầu bằng "rcshield_"),
// mọi custom rule khác của domain (khách tự viết trên Cloudflare) được giữ nguyên thứ tự và nội dung.
const net = require("net");
const cf = require("./cf");
const conns = require("./connections");
const store = require("./store");
const sstore = require("./shieldstore");
const { DErr, msg, mapLimit } = require("./common");

const PHASE = "http_request_firewall_custom";
const REF_PREFIX = "rcshield_";
const DESC_PREFIX = "RaccoonShield: ";
const KEYS = ["bots", "login", "scanner", "flood"];
const LABEL = {
  bots: "Allow verified bots + origin (skip Security Level)",
  login: "Challenge wp-login and wp-admin",
  scanner: "Block WP scanner paths",
  flood: "Block flood tool requests",
};
const MAX_PER_CALL = 25;

// Số custom rule tối đa theo gói của domain (bảng giới hạn của Cloudflare)
function limits(plan) {
  const p = String(plan || "").toLowerCase();
  if (p.includes("enterprise")) return 1000;
  if (p.includes("business")) return 100;
  if (p.includes("pro")) return 20;
  return 5;
}

const q = (s) => '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
const isManaged = (r) => String(r.ref || "").startsWith(REF_PREFIX);
const keyOf = (r) => String(r.ref || "").slice(REF_PREFIX.length);

// ---------- Link đăng nhập tùy chỉnh ----------
// Chỉ nhận đường dẫn an toàn để đưa vào biểu thức rule: bắt đầu bằng "/", chỉ gồm chữ, số và . _ ~ - /
function cleanPath(p) {
  p = String(p || "").trim().replace(/^https?:\/\/[^/]+/i, "").split(/[?#]/)[0];
  if (!p || p === "/") return null;
  if (!p.startsWith("/")) p = "/" + p;
  p = p.replace(/\/+$/, "");
  if (!/^\/[A-Za-z0-9._~\-/]{1,100}$/.test(p)) return null;
  return p;
}
// Văn bản người dùng nhập: mỗi dòng "/duong-dan" (áp cho mọi domain đã chọn) hoặc "domain.com /duong-dan"
function parseLoginText(text) {
  const out = { global: [], byHost: new Map(), bad: [] };
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split(/[\s,;]+/).filter(Boolean);
    if (parts.length === 1) {
      const p = cleanPath(parts[0]);
      if (p && parts[0].startsWith("/")) out.global.push(p); else out.bad.push(line);
    } else if (parts.length === 2) {
      const host = parts[0].toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
      const p = cleanPath(parts[1]);
      if (host && p) out.byHost.set(host, (out.byHost.get(host) || []).concat(p)); else out.bad.push(line);
    } else out.bad.push(line);
  }
  return out;
}
function loginPathsFor(zone, parsed, saved) {
  const mine = parsed.byHost.get(String(zone.name).toLowerCase()) || [];
  const fromText = [...new Set(mine.concat(parsed.global))];
  // Không nhập gì cho domain này → giữ link đã lưu từ lần áp trước (áp lại không làm mất)
  const list = fromText.length ? fromText : ((saved && saved.cfg && saved.cfg.loginPaths) || []);
  return list.map(cleanPath).filter(Boolean).slice(0, 5);
}

// ---------- IP server gốc: lấy từ bản ghi A/AAAA của domain ----------
function originIpsFromDns(records) {
  const ips = new Set();
  for (const r of records || []) {
    if (r.type !== "A" && r.type !== "AAAA") continue;
    const ip = String(r.content || "").trim();
    if (!net.isIP(ip)) continue;
    if (ip === "192.0.2.1" || ip === "100::") continue; // IP giả dùng cho domain chỉ để chuyển hướng
    if (/^(10\.|127\.|192\.168\.|169\.254\.|0\.)/.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip)) continue;
    ips.add(ip.toLowerCase());
  }
  return [...ips].sort().slice(0, 20);
}

// ---------- Dựng bộ rule ----------
const FLOOD_HEADERS = ["x-cache-bypass", "x-bypass-cache", "x-remote-addr", "x-remote-ip", "x-originating-ip", "x-cache", "x-cache-status"];
function buildRules(keys, { ips = [], loginPaths = [] } = {}) {
  const ipSet = ips.length ? "{" + ips.join(" ") + "}" : "";
  const notOrigin = ipSet ? ` and not ip.src in ${ipSet}` : "";
  const P = "http.request.uri.path";
  const rules = {};

  // 1) Bot tìm kiếm đã xác minh (Google, Bing…) và chính server gốc đi qua Under Attack Mode
  rules.bots = {
    expression: ipSet ? `(cf.client.bot) or (ip.src in ${ipSet})` : "(cf.client.bot)",
    action: "skip",
    action_parameters: { products: ["securityLevel"] },
    logging: { enabled: true },
  };

  // 2) Trang đăng nhập / quản trị WordPress phải qua challenge (trừ admin-ajax.php vì giao diện ngoài hay gọi)
  const loginParts = [`${P} eq "/wp-login.php"`, `starts_with(${P}, "/wp-admin/")`];
  for (const p of loginPaths) loginParts.push(`${P} in {${q(p)} ${q(p + "/")}}`);
  rules.login = {
    expression: `(${loginParts.join(" or ")}) and ${P} ne "/wp-admin/admin-ajax.php" and not cf.client.bot${notOrigin}`,
    action: "managed_challenge",
  };

  // 3) Các đường dẫn công cụ quét lỗ hổng hay dò. Nhóm sau chỉ chặn người CHƯA đăng nhập WordPress
  //    (trình soạn bài gọi /wp-json/wp/v2/users và settings khi đã đăng nhập).
  rules.scanner = {
    expression:
      `(${P} eq "/xmlrpc.php" or ${P} contains "wp-config" or ends_with(${P}, ".sql") or ends_with(${P}, ".bak") or ends_with(${P}, ".env")` +
      ` or (ends_with(${P}, ".zip") and not starts_with(${P}, "/wp-content/uploads/"))` +
      ` or starts_with(${P}, "/wp-content/mu-plugins/")` +
      ` or ((starts_with(${P}, "/wp-json/wp/v2/users") or starts_with(${P}, "/wp-json/wp/v2/settings")` +
      ` or ((starts_with(${P}, "/wp-includes/") or starts_with(${P}, "/wp-content/")) and ends_with(${P}, ".php")))` +
      ` and not http.cookie contains "wordpress_logged_in"))` +
      ` and not cf.client.bot${notOrigin}`,
    action: "block",
  };

  // 4) Flood: gọi thẳng /index.php hoặc mang header của tool flood
  rules.flood = {
    expression:
      `((${P} eq "/index.php") or any(lower(http.request.headers.names[*])[*] in {${FLOOD_HEADERS.map(q).join(" ")}}))` +
      ` and not cf.client.bot${notOrigin}`,
    action: "block",
  };

  return keys.filter((k) => rules[k]).map((k) => Object.assign({ ref: REF_PREFIX + k, description: DESC_PREFIX + LABEL[k], enabled: true }, rules[k]));
}

// ---------- Đọc hiện trạng ----------
const DENIED_RE = /10000|9109|authentication error|unauthorized|not authorized|permission|forbidden/i;
async function readCustom(token, zoneId) {
  try {
    const d = await cf.cf(token, `/zones/${zoneId}/rulesets/phases/${PHASE}/entrypoint`);
    return { ok: true, rules: d.result.rules || [] };
  } catch (e) {
    if (e.cfStatus === 404 || /10003|could not find/i.test(e.message)) return { ok: true, rules: [] };
    return { ok: false, rules: [], error: e.message, denied: e.cfStatus === 403 || DENIED_RE.test(e.message) };
  }
}
async function readLevel(token, zoneId) {
  try {
    return { ok: true, value: (await cf.cf(token, `/zones/${zoneId}/settings/security_level`)).result.value };
  } catch (e) {
    return { ok: false, value: null, error: e.message, denied: e.cfStatus === 403 || DENIED_RE.test(e.message) };
  }
}
// Giữ nguyên mọi trường ghi được của rule cũ, chỉ bỏ trường chỉ-đọc
function slim(r) {
  const o = Object.assign({}, r);
  delete o.version; delete o.last_updated;
  return o;
}
const NO_WAF = msg("Token thiếu quyền Zone → Zone WAF → Edit", "Token lacks the Zone → Zone WAF → Edit permission");
const NO_SET = msg("Token thiếu quyền Zone → Zone Settings → Edit", "Token lacks the Zone → Zone Settings → Edit permission");

// ---------- Tra domain theo id (luôn trong phạm vi owner) ----------
async function resolveZones(owner, zoneIds) {
  const ids = [...new Set((Array.isArray(zoneIds) ? zoneIds : []).map(String))];
  if (!ids.length) throw new DErr(400, "Chưa chọn domain nào", "No domain selected");
  if (ids.length > MAX_PER_CALL) throw new DErr(400, `Tối đa ${MAX_PER_CALL} domain mỗi lần gọi`, `Up to ${MAX_PER_CALL} domains per call`);
  const { zones } = await conns.allZones(owner);
  const byId = new Map(zones.map((z) => [z.id, z]));
  const out = [];
  for (const id of ids) {
    const z = byId.get(id);
    if (!z) throw new DErr(404, "Không tìm thấy domain trong các kết nối Cloudflare của bạn", "Domain not found in your Cloudflare connections");
    out.push(z);
  }
  return out;
}
const tokenCache = () => {
  const m = new Map();
  return async (owner, connId) => {
    if (!m.has(connId)) m.set(connId, conns.tokenFor(owner, connId));
    return m.get(connId);
  };
};

function normKeys(options) {
  const r = (options && options.rules) || {};
  return KEYS.filter((k) => !!r[k]);
}

// ---------- Danh sách domain + cấu hình đã lưu (nhanh, không gọi rule của từng domain) ----------
async function zonesOverview(owner, { refresh = false } = {}) {
  const { zones, errors } = await conns.allZones(owner, { refresh });
  const saved = await sstore.all(owner);
  return {
    zones: zones.map((z) => ({
      id: z.id, name: z.name, status: z.status, plan: z.plan || "", connId: z.connId, connName: z.connName,
      limit: limits(z.plan), cfg: (saved[z.id] && saved[z.id].cfg) || null,
    })),
    errors,
  };
}

// ---------- Trạng thái thật trên Cloudflare của một nhóm domain ----------
async function status(owner, zoneIds) {
  const zones = await resolveZones(owner, zoneIds);
  const tok = tokenCache();
  const items = await mapLimit(zones, 4, async (z) => {
    const token = await tok(owner, z.connId);
    const [rules, level] = await Promise.all([readCustom(token, z.id), readLevel(token, z.id)]);
    const managed = {};
    for (const r of rules.rules) if (isManaged(r)) managed[keyOf(r)] = r.enabled !== false;
    return {
      zoneId: z.id, name: z.name,
      rulesOk: rules.ok, rulesError: rules.ok ? null : (rules.denied ? NO_WAF : msg(rules.error)),
      managed, customCount: rules.rules.length, otherCount: rules.rules.filter((r) => !isManaged(r)).length, limit: limits(z.plan),
      levelOk: level.ok, level: level.value, uam: level.value === "under_attack",
      levelError: level.ok ? null : (level.denied ? NO_SET : msg(level.error)),
    };
  });
  return { items: items.map((it, i) => (it && it.error && !it.zoneId ? { zoneId: zones[i].id, name: zones[i].name, rulesOk: false, rulesError: msg(it.error), managed: {}, levelOk: false } : it)) };
}

// ---------- Lập kế hoạch cho 1 domain ----------
const sameRule = (a, b) =>
  a.expression === b.expression && a.action === b.action && (a.enabled !== false) === (b.enabled !== false) &&
  JSON.stringify(a.action_parameters || null) === JSON.stringify(b.action_parameters || null);

async function planZone(token, zone, keys, parsed, saved) {
  const row = { zoneId: zone.id, name: zone.name, plan: zone.plan || "", limit: limits(zone.plan), issues: [], warnings: [], changes: [], next: null };
  if (zone.status !== "active") {
    row.issues.push(msg("Domain chưa active trên Cloudflare — rule sẽ không có tác dụng", "Domain is not active on Cloudflare — rules would have no effect"));
    return row;
  }
  const cur = await readCustom(token, zone.id);
  if (!cur.ok) { row.issues.push(cur.denied ? NO_WAF : msg(cur.error)); return row; }

  let ips = [];
  try { ips = originIpsFromDns(await cf.listDns(token, zone.id)); }
  catch (e) { row.warnings.push(msg("Không đọc được bản ghi DNS nên không loại trừ được IP server gốc: " + e.message, "Could not read DNS records, so the origin server IP is not exempted: " + e.message)); }
  const loginPaths = loginPathsFor(zone, parsed, saved);
  row.ips = ips; row.loginPaths = loginPaths;

  const want = buildRules(keys, { ips, loginPaths });
  const wantByRef = new Map(want.map((r) => [r.ref, r]));
  const others = cur.rules.filter((r) => !isManaged(r));
  row.otherRules = others.map((r) => r.description || r.expression.slice(0, 80));

  // Giữ nguyên vị trí rule cũ; rule Raccoon đã có thì sửa tại chỗ, rule mới thêm vào cuối
  const next = [];
  const seen = new Set();
  for (const r of cur.rules) {
    if (!isManaged(r)) { next.push(slim(r)); continue; }
    const w = wantByRef.get(r.ref);
    if (!w) { row.changes.push({ key: keyOf(r), op: "remove" }); continue; }
    seen.add(r.ref);
    if (sameRule(r, w)) { row.changes.push({ key: keyOf(r), op: "same" }); next.push(slim(r)); }
    else { row.changes.push({ key: keyOf(r), op: "update" }); next.push(Object.assign({ id: r.id }, w)); }
  }
  for (const w of want) {
    if (seen.has(w.ref)) continue;
    row.changes.push({ key: keyOf(w), op: "add" });
    next.push(w);
  }
  row.changes.sort((a, b) => KEYS.indexOf(a.key) - KEYS.indexOf(b.key));

  if (next.length > row.limit) {
    row.issues.push(msg(
      `Gói hiện tại của domain chỉ cho ${row.limit} custom rule; domain đang có ${others.length} rule khác nên không đủ chỗ cho ${want.length} rule của Raccoon. Bỏ bớt rule trên Cloudflare hoặc bỏ tick bớt loại rule.`,
      `The domain's plan allows ${row.limit} custom rules; it already has ${others.length} other rules, leaving no room for Raccoon's ${want.length}. Remove some rules on Cloudflare or untick some rule types.`));
  }
  if (keys.includes("bots") && !ips.length && !row.warnings.length) {
    row.warnings.push(msg("Không tìm thấy bản ghi A/AAAA nên rule không loại trừ IP server gốc (bot tìm kiếm vẫn được cho qua)", "No A/AAAA record found, so the origin server IP is not exempted (search bots are still allowed)"));
  }
  row.unchanged = row.changes.every((c) => c.op === "same");
  row.next = next;
  return row;
}

async function plan(owner, zoneIds, options) {
  const zones = await resolveZones(owner, zoneIds);
  const keys = normKeys(options);
  const parsed = parseLoginText(options && options.loginPaths);
  const saved = await sstore.all(owner);
  const tok = tokenCache();
  const rows = await mapLimit(zones, 4, async (z) => planZone(await tok(owner, z.connId), z, keys, parsed, saved[z.id]));
  return rows.map((r, i) => (r && r.error && !r.zoneId ? { zoneId: zones[i].id, name: zones[i].name, issues: [msg(r.error)], warnings: [], changes: [] } : r));
}

const pub = (r) => { const o = Object.assign({}, r); delete o.next; return o; };

async function preview(owner, zoneIds, options) {
  const parsed = parseLoginText(options && options.loginPaths);
  return { keys: normKeys(options), rows: (await plan(owner, zoneIds, options)).map(pub), badLoginLines: parsed.bad };
}

// ---------- Áp dụng ----------
async function apply(owner, zoneIds, options) {
  const zones = await resolveZones(owner, zoneIds);
  const keys = normKeys(options);
  const parsed = parseLoginText(options && options.loginPaths);
  const saved = await sstore.all(owner);
  const tok = tokenCache();
  const results = await mapLimit(zones, 3, async (z) => {
    const token = await tok(owner, z.connId);
    const row = await planZone(token, z, keys, parsed, saved[z.id]);
    if (row.issues.length) return Object.assign(pub(row), { ok: false });
    if (!row.unchanged) {
      await cf.cf(token, `/zones/${z.id}/rulesets/phases/${PHASE}/entrypoint`, { method: "PUT", body: { rules: row.next } });
    }
    await sstore.save(owner, z.id, { zoneName: z.name, cfg: { keys, loginPaths: row.loginPaths || [] } });
    return Object.assign(pub(row), { ok: true });
  });
  const rows = results.map((r, i) => (r && r.error && r.ok === undefined ? { zoneId: zones[i].id, name: zones[i].name, ok: false, issues: [msg(r.error)], warnings: [], changes: [] } : r));
  const done = rows.filter((r) => r.ok);
  const count = (op) => done.reduce((n, r) => n + r.changes.filter((c) => c.op === op).length, 0);
  if (done.length) {
    await store.log(owner, "shield.apply",
      `${done.length} domain · rule: ${keys.join(", ") || "—"} · thêm ${count("add")}, sửa ${count("update")}, gỡ ${count("remove")} · ` +
      done.map((r) => r.name).slice(0, 30).join(", ") + (done.length > 30 ? "…" : ""));
  }
  return { keys, rows };
}

// Gỡ toàn bộ rule do Raccoon tạo trên các domain đã chọn (rule khác giữ nguyên)
async function remove(owner, zoneIds) {
  return apply(owner, zoneIds, { rules: {} });
}

// ---------- Under Attack Mode ----------
async function setUam(owner, zoneId, on) {
  const [z] = await resolveZones(owner, [zoneId]);
  const token = await conns.tokenFor(owner, z.connId);
  const cur = await readLevel(token, z.id);
  if (!cur.ok) throw cur.denied ? new DErr(400, NO_SET.vi, NO_SET.en) : new DErr(502, cur.error, cur.error);
  let value;
  if (on) {
    value = "under_attack";
    if (cur.value !== "under_attack") await sstore.save(owner, z.id, { zoneName: z.name, prevLevel: cur.value });
  } else {
    const saved = await sstore.get(owner, z.id);
    value = saved && saved.prevLevel && saved.prevLevel !== "under_attack" ? saved.prevLevel : "medium";
  }
  if (cur.value !== value) {
    try {
      await cf.cf(token, `/zones/${z.id}/settings/security_level`, { method: "PATCH", body: { value } });
    } catch (e) {
      if (e.cfStatus === 403 || DENIED_RE.test(e.message)) throw new DErr(400, NO_SET.vi, NO_SET.en);
      throw e;
    }
    await store.log(owner, on ? "shield.uam_on" : "shield.uam_off", z.name);
  }
  return { zoneId: z.id, name: z.name, level: value, uam: value === "under_attack" };
}

module.exports = {
  KEYS, LABEL, limits, zonesOverview, status, preview, apply, remove, setUam,
  // để test
  buildRules, parseLoginText, cleanPath, originIpsFromDns, planZone,
};
