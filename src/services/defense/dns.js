// Quản lý DNS qua Cloudflare: xem / thêm / sửa / xoá bản ghi của từng domain,
// và "trỏ hàng loạt" nhiều domain về một IP / host (A, AAAA hoặc CNAME, kèm www).
// Dùng chung các kết nối Cloudflare của tài khoản (connections.js). Dữ liệu tách theo owner.
const cf = require("./cf");
const conns = require("./connections");
const store = require("./store");
const { DErr, msg, mapLimit } = require("./common");

// Loại bản ghi sửa được trên Raccoon. Loại khác (SRV, CAA, HTTPS…) chỉ xem — sửa trên Cloudflare.
const EDITABLE = ["A", "AAAA", "CNAME", "TXT", "MX", "NS"];
const PROXYABLE = new Set(["A", "AAAA", "CNAME"]);
const POINT_TYPES = new Set(["A", "AAAA", "CNAME"]);
const MAX_BULK = 200;

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const HOST = /^(?=.{1,253}$)(\*\.)?([a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}$/i;
function isIpv6(s) {
  s = String(s || "");
  if (!/^[0-9a-f:.]+$/i.test(s) || s.indexOf(":") < 0) return false;
  try { return require("net").isIPv6(s); } catch { return false; }
}
function isPrivateV4(ip) {
  return /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
}
const lowerHost = (s) => String(s || "").trim().toLowerCase().replace(/^https?:\/\//, "").split(/[/?#\s]/)[0].replace(/\.$/, "");

async function zoneById(owner, zoneId) {
  const { zones } = await conns.allZones(owner);
  const z = zones.find((x) => x.id === String(zoneId));
  if (!z) throw new DErr(404, "Không tìm thấy domain này trong các kết nối Cloudflare của bạn", "This domain is not in your Cloudflare connections");
  return z;
}

function slim(r) {
  return {
    id: r.id, type: r.type, name: r.name, content: r.content, proxied: !!r.proxied, proxiable: !!r.proxiable,
    ttl: r.ttl, priority: r.priority == null ? null : r.priority, comment: r.comment || "",
    editable: EDITABLE.includes(r.type),
  };
}

async function fetchAll(token, zoneId) {
  const all = [];
  for (let page = 1; page < 60; page++) {
    const d = await cf.cf(token, `/zones/${zoneId}/dns_records?per_page=100&page=${page}`);
    all.push(...d.result.map(slim));
    if (page >= ((d.result_info && d.result_info.total_pages) || 1)) break;
  }
  const order = { A: 1, AAAA: 2, CNAME: 3, MX: 4, TXT: 5, NS: 6 };
  all.sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name) || (order[a.type] || 9) - (order[b.type] || 9));
  return all;
}

// Danh sách bản ghi của 1 domain
async function records(owner, zoneId) {
  const z = await zoneById(owner, zoneId);
  const token = await conns.tokenFor(owner, z.connId);
  return {
    zone: { id: z.id, name: z.name, status: z.status, plan: z.plan, connName: z.connName, accountName: z.accountName, nameServers: z.nameServers || [] },
    records: await fetchAll(token, z.id),
  };
}

// Chuẩn hoá + kiểm tra 1 bản ghi người dùng nhập → body gửi Cloudflare
function clean(zoneName, rec) {
  rec = rec || {};
  const type = String(rec.type || "").toUpperCase();
  if (!EDITABLE.includes(type)) throw new DErr(400, "Loại bản ghi không hỗ trợ: " + type, "Unsupported record type: " + type);
  let name = String(rec.name == null ? "@" : rec.name).trim().toLowerCase().replace(/\.$/, "");
  if (!name || name === "@") name = zoneName;
  else if (name !== zoneName && !name.endsWith("." + zoneName)) name = name + "." + zoneName;
  if (!HOST.test(name)) throw new DErr(400, "Tên bản ghi không hợp lệ: " + name, "Invalid record name: " + name);

  let content = String(rec.content || "").trim();
  if (!content) throw new DErr(400, "Thiếu nội dung (giá trị) bản ghi", "Record content is required");
  if (type === "A" && !IPV4.test(content)) throw new DErr(400, "Bản ghi A cần một địa chỉ IPv4, ví dụ 203.0.113.10", "An A record needs an IPv4 address, e.g. 203.0.113.10");
  if (type === "AAAA" && !isIpv6(content)) throw new DErr(400, "Bản ghi AAAA cần một địa chỉ IPv6", "An AAAA record needs an IPv6 address");
  if (["CNAME", "NS", "MX"].includes(type)) {
    content = lowerHost(content);
    if (!HOST.test(content)) throw new DErr(400, "Bản ghi " + type + " cần một tên miền đích, ví dụ host.example.com", "A " + type + " record needs a target hostname, e.g. host.example.com");
  }
  if (type === "TXT" && content.length > 2048) throw new DErr(400, "Nội dung TXT quá dài (tối đa 2048 ký tự)", "TXT content too long (max 2048 characters)");

  let ttl = parseInt(rec.ttl, 10);
  if (!Number.isFinite(ttl) || ttl <= 1) ttl = 1; // 1 = Auto
  else ttl = Math.max(60, Math.min(86400, ttl));

  const body = { type, name, content, ttl };
  if (PROXYABLE.has(type)) body.proxied = !!rec.proxied;
  if (type === "MX") {
    const pr = parseInt(rec.priority, 10);
    body.priority = Number.isFinite(pr) && pr >= 0 && pr <= 65535 ? pr : 10;
  }
  if (rec.comment != null && String(rec.comment).trim()) body.comment = String(rec.comment).trim().slice(0, 100);
  if (body.proxied) body.ttl = 1; // bản ghi qua proxy luôn TTL Auto
  return body;
}

function describe(b) {
  return b.type + " " + b.name + " → " + b.content + (b.proxied ? " (proxy)" : "");
}

async function create(owner, zoneId, rec) {
  const z = await zoneById(owner, zoneId);
  const token = await conns.tokenFor(owner, z.connId);
  const body = clean(z.name, rec);
  const r = (await cf.cf(token, `/zones/${z.id}/dns_records`, { method: "POST", body })).result;
  await store.log(owner, "dns.create", describe(body));
  return { ok: true, record: slim(r) };
}

async function update(owner, zoneId, recordId, rec) {
  const z = await zoneById(owner, zoneId);
  const token = await conns.tokenFor(owner, z.connId);
  const old = (await cf.cf(token, `/zones/${z.id}/dns_records/${encodeURIComponent(recordId)}`)).result;
  if (!EDITABLE.includes(old.type)) throw new DErr(400, "Bản ghi loại " + old.type + " chỉ sửa được trên Cloudflare", old.type + " records can only be edited on Cloudflare");
  const body = clean(z.name, rec);
  const r = (await cf.cf(token, `/zones/${z.id}/dns_records/${encodeURIComponent(recordId)}`, { method: "PUT", body })).result;
  await store.log(owner, "dns.update", old.type + " " + old.name + " → " + old.content + "  ⇒  " + describe(body));
  return { ok: true, record: slim(r) };
}

async function remove(owner, zoneId, recordId) {
  const z = await zoneById(owner, zoneId);
  const token = await conns.tokenFor(owner, z.connId);
  const old = (await cf.cf(token, `/zones/${z.id}/dns_records/${encodeURIComponent(recordId)}`)).result;
  await cf.cf(token, `/zones/${z.id}/dns_records/${encodeURIComponent(recordId)}`, { method: "DELETE" });
  await store.log(owner, "dns.delete", old.type + " " + old.name + " → " + old.content);
  return { ok: true };
}

// ---------------- Trỏ hàng loạt ----------------
// Mỗi dòng: "domain" (dùng đích chung) hoặc "domain đích" (đích riêng cho dòng đó).
// Đích là IPv4 → bản ghi A, IPv6 → AAAA, tên miền → CNAME (gốc domain dùng CNAME flattening của Cloudflare).
function targetType(t) {
  if (IPV4.test(t)) return "A";
  if (isIpv6(t)) return "AAAA";
  if (HOST.test(t)) return "CNAME";
  return null;
}

function parseLines(text, defTarget) {
  const rows = [];
  const seen = new Set();
  String(text || "").split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) return;
    const parts = line.split(/[\s,;\t]+/).filter(Boolean);
    const host = lowerHost(parts[0]).replace(/^www\./, "");
    const target = parts[1] ? lowerHost(parts[1]) : lowerHost(defTarget);
    const key = host;
    if (seen.has(key)) return;
    seen.add(key);
    rows.push({ line: i + 1, raw: line, host, target });
  });
  return rows;
}

async function plan(owner, input) {
  input = input || {};
  const rows = parseLines(input.text, input.target);
  if (!rows.length) throw new DErr(400, "Chưa nhập domain nào", "No domains entered");
  if (rows.length > MAX_BULK) throw new DErr(400, `Tối đa ${MAX_BULK} domain mỗi lần`, `Up to ${MAX_BULK} domains at a time`);
  const withWww = input.www !== false;
  const proxied = input.proxied !== false;
  const { zones, errors } = await conns.allZones(owner);

  // Nhóm theo zone để mỗi zone chỉ đọc DNS 1 lần
  const byZone = new Map();
  for (const r of rows) {
    r.issues = [];
    if (!HOST.test(r.host)) { r.issues.push(msg("Tên miền không hợp lệ", "Invalid domain")); continue; }
    const type = targetType(r.target);
    if (!r.target) { r.issues.push(msg("Chưa có đích (IP hoặc host) để trỏ về", "No target (IP or host) to point to")); continue; }
    if (!type) { r.issues.push(msg("Đích không hợp lệ: " + r.target, "Invalid target: " + r.target)); continue; }
    if (type === "A" && isPrivateV4(r.target)) { r.issues.push(msg("IP nội bộ (" + r.target + ") — Internet không vào được", "Private IP (" + r.target + ") — not reachable from the Internet")); continue; }
    r.type = type;
    const z = conns.zoneForHost(zones, r.host);
    if (!z) { r.issues.push(msg("Domain không có trong kết nối Cloudflare nào của bạn", "Domain is not in any of your Cloudflare connections")); continue; }
    if (type === "CNAME" && (r.target === r.host || r.target === "www." + r.host)) { r.issues.push(msg("CNAME không thể trỏ về chính nó", "A CNAME cannot point to itself")); continue; }
    r.zoneId = z.id; r.zoneName = z.name; r.connName = z.connName; r.zoneStatus = z.status;
    r.names = [r.host].concat(withWww && r.host === z.name ? ["www." + r.host] : []);
    if (!byZone.has(z.id)) byZone.set(z.id, { zone: z, rows: [] });
    byZone.get(z.id).rows.push(r);
  }

  await mapLimit([...byZone.values()], 3, async (g) => {
    let recs;
    try {
      const token = await conns.tokenFor(owner, g.zone.connId);
      recs = await fetchAll(token, g.zone.id);
    } catch (e) {
      g.rows.forEach((r) => r.issues.push(msg("Không đọc được DNS: " + e.message, "Cannot read DNS: " + e.message)));
      return;
    }
    for (const r of g.rows) {
      r.actions = [];
      for (const name of r.names) {
        const cur = recs.filter((x) => x.name === name && POINT_TYPES.has(x.type));
        const want = { type: r.type, name, content: r.target, proxied };
        const same = cur.filter((x) => x.type === want.type && x.content.toLowerCase() === want.content && x.proxied === want.proxied);
        if (cur.length === 1 && same.length === 1) { r.actions.push({ op: "keep", name, type: want.type, content: want.content, proxied: want.proxied }); continue; }
        // Giữ lại 1 bản ghi cùng loại để sửa (nếu có), xoá phần còn lại có thể xung đột
        const reuse = cur.find((x) => x.type === want.type) || null;
        cur.filter((x) => x !== reuse).forEach((x) => r.actions.push({ op: "delete", id: x.id, name, type: x.type, content: x.content, proxied: x.proxied }));
        if (reuse) r.actions.push({ op: "update", id: reuse.id, name, type: want.type, content: want.content, proxied: want.proxied, from: reuse.content, fromProxied: reuse.proxied });
        else r.actions.push({ op: "create", name, type: want.type, content: want.content, proxied: want.proxied });
      }
      // Bản ghi đang bị thay mà khác loại (vd A → CNAME): cảnh báo nhẹ
      r.unchanged = r.actions.every((a) => a.op === "keep");
      if (r.zoneStatus && r.zoneStatus !== "active") r.warn = msg("Domain đang ở trạng thái “" + r.zoneStatus + "” trên Cloudflare — cần đổi nameserver thì DNS mới có hiệu lực", "Zone status is “" + r.zoneStatus + "” on Cloudflare — the nameservers must be switched before DNS takes effect");
    }
  });

  return {
    rows: rows.map((r) => ({
      line: r.line, raw: r.raw, host: r.host, target: r.target, type: r.type || null, zoneId: r.zoneId || null, zoneName: r.zoneName || null,
      connName: r.connName || null, issues: r.issues, warn: r.warn || null, actions: r.actions || [], unchanged: !!r.unchanged,
    })),
    options: { www: withWww, proxied },
    connectionErrors: errors,
  };
}

async function preview(owner, input) {
  return plan(owner, input);
}

async function apply(owner, input) {
  const p = await plan(owner, input);
  const todo = p.rows.filter((r) => !r.issues.length && !r.unchanged);
  const { zones } = await conns.allZones(owner);
  const tokens = new Map();
  const tokenOf = (connId) => { if (!tokens.has(connId)) tokens.set(connId, conns.tokenFor(owner, connId)); return tokens.get(connId); };
  await mapLimit(todo, 3, async (r) => {
    const z = zones.find((x) => x.id === r.zoneId);
    const token = await tokenOf(z.connId);
    r.done = [];
    try {
      // Xoá trước (CNAME không được đứng chung tên với A/AAAA), rồi sửa / tạo
      for (const a of r.actions.filter((x) => x.op === "delete")) {
        await cf.cf(token, `/zones/${z.id}/dns_records/${a.id}`, { method: "DELETE" });
        r.done.push(a);
      }
      for (const a of r.actions.filter((x) => x.op === "update" || x.op === "create")) {
        const body = { type: a.type, name: a.name, content: a.content, ttl: 1, proxied: !!a.proxied };
        if (a.op === "update") await cf.cf(token, `/zones/${z.id}/dns_records/${a.id}`, { method: "PUT", body });
        else await cf.cf(token, `/zones/${z.id}/dns_records`, { method: "POST", body });
        r.done.push(a);
      }
      r.ok = true;
    } catch (e) {
      r.ok = false;
      r.error = e.message;
    }
  });
  const ok = todo.filter((r) => r.ok);
  if (ok.length) {
    await store.log(owner, "dns.bulk", ok.length + " domain → " + [...new Set(ok.map((r) => r.target))].slice(0, 5).join(", ") +
      ": " + ok.slice(0, 40).map((r) => r.host).join(", ") + (ok.length > 40 ? "…" : ""));
  }
  return {
    rows: p.rows.map((r) => Object.assign({}, r, { ok: r.issues.length ? false : r.unchanged ? true : !!r.ok, error: r.error || null })),
    options: p.options,
    connectionErrors: p.connectionErrors,
  };
}

module.exports = { records, create, update, remove, preview, apply, _test: { clean, parseLines, targetType } };
