// Chuyển hướng 301 hàng loạt qua Cloudflare Bulk Redirects — theo từng khách
// Trong mỗi tài khoản Cloudflare, Raccoon dùng 1 danh sách riêng "raccoon_redirects" + 1 rule bật danh sách đó.
const crypto = require("crypto");
const cf = require("./cf");
const conns = require("./connections");
const store = require("./store");
const { DErr, msg, mapLimit, cached, clearCache } = require("./common");
const zr = require("./zonerules");

// Kiểu chuyển hướng: "pagerule" = Page Rules Forwarding URL kiểu /$1 (mặc định), "rule" = Redirect Rules theo từng domain, "bulk" = Bulk Redirects cấp tài khoản
const modeOf = (o) => (["rule", "pagerule", "bulk"].includes(o && o.mode) ? o.mode : "pagerule");

const LIST_NAME = "raccoon_redirects";
const RULE_REF = "raccoon_bulk_redirects";
const PLACEHOLDER_IP = "192.0.2.1"; // IP tài liệu (RFC 5737) cho domain chỉ dùng để chuyển hướng
const MAX_LINES = 3000; // body JSON của Raccoon giới hạn 256kb

// ---------- Phân tích dữ liệu nhập ----------
function splitLine(line) {
  const l = line.trim();
  if (!l || l.startsWith("#")) return null;
  let parts = l.split(/\s*(?:->|→|=>|\t|;)\s*/);
  if (parts.length < 2) parts = l.split(/\s*,\s*/);
  if (parts.length < 2) parts = l.split(/\s+/);
  return parts.filter(Boolean);
}
function cleanSource(s) {
  let v = String(s).trim().replace(/^https?:\/\//i, "");
  if (!v.includes("/")) v += "/";
  const host = v.split("/")[0].toLowerCase().replace(/^\*\./, "");
  const pathPart = v.slice(v.indexOf("/"));
  return { source: host + pathPart, host, path: pathPart };
}
function cleanTarget(t) {
  let v = String(t).trim();
  if (!/^https?:\/\//i.test(v)) v = "https://" + v;
  try {
    const u = new URL(v);
    if (!u.hostname.includes(".")) return null;
    return u.toString();
  } catch { return null; }
}
const norm = (u) => String(u).replace(/^https?:\/\//i, "").replace(/\/+$/, "").toLowerCase();

function parse(text, opt = {}) {
  const status = [301, 302, 307, 308].includes(+opt.statusCode) ? +opt.statusCode : 301;
  const rows = [];
  String(text || "").split(/\r?\n/).forEach((raw, i) => {
    const parts = splitLine(raw);
    if (!parts) return;
    const row = { line: i + 1, raw: raw.trim().slice(0, 300), issues: [], warnings: [] };
    if (parts.length < 2) { row.issues.push(msg("Thiếu URL đích", "Missing target URL")); rows.push(row); return; }
    const src = cleanSource(parts[0]);
    const target = cleanTarget(parts[1]);
    if (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i.test(src.host)) row.issues.push(msg("Nguồn không phải tên miền hợp lệ", "Source is not a valid domain"));
    if (src.path.includes("?")) row.issues.push(msg("Nguồn không được chứa query string (?…)", "Source must not contain a query string (?…)"));
    if (!target) row.issues.push(msg("Đích không phải URL hợp lệ", "Target is not a valid URL"));
    const wholeDomain = src.path === "/";
    Object.assign(row, {
      source: src.source, host: src.host, target, wholeDomain,
      redirect: {
        source_url: src.source,
        target_url: target,
        status_code: status,
        preserve_query_string: opt.keepQuery !== false,
        subpath_matching: wholeDomain || !!opt.subpaths,
        preserve_path_suffix: wholeDomain ? opt.keepPath !== false : !!opt.subpaths && opt.keepPath !== false,
        include_subdomains: wholeDomain && opt.includeSubdomains !== false,
      },
    });
    if (target && norm(target) === norm(src.source)) row.issues.push(msg("Nguồn và đích giống nhau (vòng lặp)", "Source equals target (loop)"));
    rows.push(row);
  });
  const seen = new Map();
  for (const r of rows) {
    if (!r.source) continue;
    if (seen.has(r.source)) r.issues.push(msg(`Trùng nguồn với dòng ${seen.get(r.source)}`, `Duplicate source of line ${seen.get(r.source)}`));
    else seen.set(r.source, r.line);
  }
  const sources = new Set(rows.filter((r) => r.source).map((r) => norm(r.source)));
  for (const r of rows) {
    if (r.target && norm(r.target) !== norm(r.source) && sources.has(norm(r.target))) {
      r.warnings.push(msg("Đích lại là nguồn của dòng khác → chuỗi chuyển hướng, nên trỏ thẳng tới đích cuối", "Target is another line's source → redirect chain; point straight to the final target"));
    }
  }
  return rows;
}

// ---------- Danh sách / rule trên Cloudflare ----------
async function findList(token, accountId) {
  const d = await cf.cf(token, `/accounts/${accountId}/rules/lists`);
  return d.result.find((l) => l.name === LIST_NAME && l.kind === "redirect") || null;
}
async function ensureList(token, accountId) {
  const l = await findList(token, accountId);
  if (l) return l;
  return (await cf.cf(token, `/accounts/${accountId}/rules/lists`, {
    method: "POST", body: { name: LIST_NAME, kind: "redirect", description: "Managed by Raccoon - do not edit manually" },
  })).result;
}
async function listItems(token, accountId, listId) {
  const items = [];
  let cursor = "";
  for (let i = 0; i < 200; i++) {
    const d = await cf.cf(token, `/accounts/${accountId}/rules/lists/${listId}/items?per_page=500${cursor ? "&cursor=" + cursor : ""}`);
    items.push(...d.result);
    cursor = d.result_info && d.result_info.cursors && d.result_info.cursors.after;
    if (!cursor) break;
  }
  return items;
}
async function currentItems(token, accountId) {
  const l = await findList(token, accountId);
  return l ? { list: l, items: await listItems(token, accountId, l.id) } : { list: null, items: [] };
}
async function waitOp(token, accountId, opId) {
  for (let i = 0; i < 120; i++) {
    const d = await cf.cf(token, `/accounts/${accountId}/rules/lists/bulk_operations/${opId}`);
    if (d.result.status === "completed") return;
    if (d.result.status === "failed") throw new DErr(400, "Cloudflare: " + (d.result.error || "thao tác thất bại"), "Cloudflare: " + (d.result.error || "operation failed"));
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new DErr(504, "Cloudflare xử lý quá lâu, kiểm tra lại sau ít phút", "Cloudflare is taking too long, check again in a few minutes");
}
async function ensureRule(token, accountId) {
  const p = `/accounts/${accountId}/rulesets/phases/http_request_redirect/entrypoint`;
  let rules = [];
  try {
    rules = (await cf.cf(token, p)).result.rules || [];
  } catch (e) {
    if (e.cfStatus !== 404 && !/10003|not found|could not find/i.test(e.message)) throw e;
  }
  const expression = `http.request.full_uri in $${LIST_NAME}`;
  if (rules.some((r) => r.ref === RULE_REF || r.expression === expression)) return;
  // Giữ nguyên mọi rule khác khách đã có
  const keep = rules.map(({ id, ref, expression, description, action, action_parameters, enabled }) => ({ id, ref, expression, description, action, action_parameters, enabled }));
  keep.push({
    ref: RULE_REF, expression, description: "Raccoon - bulk redirects", action: "redirect",
    action_parameters: { from_list: { name: LIST_NAME, key: "http.request.full_uri" } }, enabled: true,
  });
  await cf.cf(token, p, { method: "PUT", body: { rules: keep } });
}

// Mục Bulk Redirect (danh sách raccoon_redirects) bị nguồn mới đè lên
function bulkHits(it, row) {
  const src = String(it.redirect.source_url || "").toLowerCase();
  if (src === row.source.toLowerCase()) return true;
  return row.wholeDomain && zr.bareHost(src.split("/")[0]) === zr.bareHost(row.host);
}
const bulkLabel = (it) => "Bulk " + it.redirect.source_url + " → " + it.redirect.target_url;
function markBulkConflicts(rows, items, skipSame) {
  for (const r of rows) {
    const lab = items.filter((it) => bulkHits(it, r) && !(skipSame && it.redirect.source_url.toLowerCase() === r.source.toLowerCase())).map(bulkLabel);
    if (!lab.length) continue;
    r.unchanged = false;
    r.overrides = (r.overrides || []).concat(lab);
    r.warnings.push(msg("Sẽ gỡ chuyển hướng cũ: " + lab.join(" · "), "Will remove old redirects: " + lab.join(" · ")));
  }
}
// Xoá các mục Bulk cũ bị đè (bỏ qua nếu token không có quyền Bulk)
async function removeBulkConflicts(token, accountId, rows, keepSame) {
  let ex;
  try { ex = await currentItems(token, accountId); } catch (e) { return 0; }
  if (!ex.list) return 0;
  const del = ex.items.filter((it) => rows.some((r) => bulkHits(it, r) && !(keepSame && it.redirect.source_url.toLowerCase() === r.source.toLowerCase())));
  if (!del.length) return 0;
  const d = await cf.cf(token, `/accounts/${accountId}/rules/lists/${ex.list.id}/items`, { method: "DELETE", body: { items: del.map((it) => ({ id: it.id })) } });
  if (d.result && d.result.operation_id) await waitOp(token, accountId, d.result.operation_id);
  return del.length;
}

// ---------- Xem trước ----------
async function plan(owner, text, opt = {}) {
  const rows = parse(text, opt);
  if (!rows.length) throw new DErr(400, "Chưa nhập dòng nào", "No lines entered");
  if (rows.length > MAX_LINES) throw new DErr(400, `Mỗi lần tối đa ${MAX_LINES} dòng`, `Up to ${MAX_LINES} lines per batch`);
  const { zones, errors } = await conns.allZones(owner);
  if (!zones.length && !errors.length) throw new DErr(400, "Chưa có kết nối Cloudflare nào — thêm ở tab Kết nối Cloudflare", "No Cloudflare connection yet — add one in the Cloudflare connections tab");
  for (const r of rows) {
    if (!r.host || r.issues.length) continue;
    const z = conns.zoneForHost(zones, r.host);
    if (!z) { r.issues.push(msg("Tên miền nguồn không nằm trong tài khoản Cloudflare nào đã kết nối", "Source domain is not in any connected Cloudflare account")); continue; }
    if (!z.accountId && modeOf(opt) === "bulk") { r.issues.push(msg("Không xác định được tài khoản Cloudflare của zone", "Cannot determine the zone's Cloudflare account")); continue; }
    if (z.status !== "active") r.warnings.push(msg(`Zone đang "${z.status}" — chỉ chạy khi zone active`, `Zone is "${z.status}" — redirects only work on active zones`));
    Object.assign(r, { zoneId: z.id, zone: z.name, zoneObj: z, connId: z.connId, connName: z.connName, accountId: z.accountId, accountName: z.accountName });
  }
  const mode = modeOf(opt);
  const groups = group(rows.filter((r) => !r.issues.length && r.connId));
  await mapLimit(Object.values(groupZone(rows.filter((r) => !r.issues.length && r.connId))), 4, async (zg) => {
    const token = await conns.tokenFor(owner, zg.connId);
    const info = await zr.inspect(token, zg.zone);
    if (mode !== "bulk") zr.annotate(zg.rows, zg.zone, info, mode);
    else zr.annotateConflicts(zg.rows, info, "bulk"); // Bulk: gỡ Redirect Rule / Page Rule cũ của cùng domain
  });
  await mapLimit(Object.values(groups), 3, async (g) => {
    const token = await conns.tokenFor(owner, g.connId);
    if (mode === "bulk") try {
      const ex = await currentItems(token, g.accountId);
      g.existing = ex.items.length;
      const byKey = new Map(ex.items.map((it) => [it.redirect.source_url.toLowerCase(), it]));
      for (const r of g.rows) {
        const old = byKey.get(r.source.toLowerCase());
        if (!old) continue;
        if (old.redirect.target_url === r.target && (old.redirect.status_code || 301) === r.redirect.status_code && !(r.overrides || []).length) r.unchanged = true;
        else r.replaces = old.redirect.target_url;
      }
      markBulkConflicts(g.rows, ex.items, true);
    } catch (e) {
      g.permissionError = e.message;
      g.rows.forEach((r) => r.issues.push(msg("Token của kết nối này thiếu quyền chuyển hướng hàng loạt (Account Filter Lists / Bulk URL Redirects)", "This connection's token lacks bulk redirect permissions (Account Filter Lists / Bulk URL Redirects)")));
    }
    else try {
      // Kiểu Redirect Rules / Page Rules: mục Bulk cũ của cùng nguồn cũng bị gỡ
      const ex = await currentItems(token, g.accountId);
      markBulkConflicts(g.rows, ex.items, false);
    } catch (e) { /* token không có quyền Bulk → bỏ qua */ }
    // DNS: tên miền nguồn phải có bản ghi đi qua proxy Cloudflare
    const byZone = {};
    g.rows.forEach((r) => (byZone[r.zoneId] = byZone[r.zoneId] || []).push(r));
    await mapLimit(Object.entries(byZone), 4, async ([zoneId, list]) => {
      let recs;
      try { recs = await cf.listDns(token, zoneId); } catch { return; }
      for (const r of list) {
        const at = recs.filter((x) => x.name === r.host && ["A", "AAAA", "CNAME"].includes(x.type));
        r.dns = !at.length ? "missing" : at.some((x) => x.proxied) ? "ok" : "not_proxied";
      }
    });
  });
  const pubRows = rows.map(({ redirect, zoneObj, ...r }) => Object.assign(r, { statusCode: redirect ? redirect.status_code : undefined }));
  return {
    rows: pubRows,
    mode,
    groups: Object.values(groups).map((g) => ({ connName: g.connName, accountName: mode === "bulk" ? g.accountName : "", count: g.rows.length, existing: g.existing == null ? null : g.existing, permissionError: g.permissionError || null })),
    connectionErrors: errors,
  };
}

function groupZone(rows) {
  const g = {};
  for (const r of rows) {
    if (!g[r.zoneId]) g[r.zoneId] = { connId: r.connId, connName: r.connName, zone: r.zoneObj || { id: r.zoneId, name: r.zone }, rows: [] };
    g[r.zoneId].rows.push(r);
  }
  return g;
}

async function createMissingDns(token, rows) {
  let n = 0;
  const missing = [...new Map(rows.filter((r) => r.dns === "missing").map((r) => [r.host, r])).values()];
  for (const r of missing) {
    try {
      await cf.createDns(token, r.zoneId, { type: "A", name: r.host, content: PLACEHOLDER_IP, proxied: true, ttl: 1, comment: "Raccoon redirect" });
      n++;
    } catch { /* đã có bản ghi khác */ }
  }
  return n;
}

function group(rows) {
  const g = {};
  for (const r of rows) {
    const k = r.connId + ":" + r.accountId;
    if (!g[k]) g[k] = { connId: r.connId, connName: r.connName, accountId: r.accountId, accountName: r.accountName, rows: [] };
    g[k].rows.push(r);
  }
  return g;
}

// ---------- Áp dụng (chạy nền) ----------
const jobs = new Map();
function getJob(owner, id) {
  const j = jobs.get(id);
  if (!j || j.owner !== owner) throw new DErr(404, "Không tìm thấy tác vụ", "Job not found");
  const { owner: _o, ...pub } = j;
  return pub;
}

async function startApply(owner, text, opt = {}) {
  if ([...jobs.values()].some((j) => j.owner === owner && j.status === "running")) {
    throw new DErr(409, "Đang có một lượt áp dụng chạy, đợi xong rồi thử lại", "Another batch is still running, please wait");
  }
  const rows = parse(text, opt);
  if (rows.length > MAX_LINES) throw new DErr(400, `Mỗi lần tối đa ${MAX_LINES} dòng`, `Up to ${MAX_LINES} lines per batch`);
  const id = crypto.randomBytes(8).toString("hex");
  const job = { id, owner, status: "running", step: "plan", total: 0, done: 0, results: [], applied: [], skipped: 0, unchanged: 0, startedAt: Date.now() };
  jobs.set(id, job);
  for (const [k, j] of jobs) if (Date.now() - j.startedAt > 6 * 3600e3) jobs.delete(k);
  run(job, owner, text, opt).catch((e) => { job.status = "error"; job.error = { vi: e.vi || e.message, en: e.en || e.message }; });
  return getJob(owner, id);
}

async function run(job, owner, text, opt) {
  const p = await plan(owner, text, opt);
  const valid = p.rows.filter((r) => !r.issues.length && r.connId && !r.unchanged);
  job.skipped = p.rows.filter((r) => r.issues.length).length;
  job.unchanged = p.rows.filter((r) => r.unchanged).length;
  // dựng lại thông số redirect từ dữ liệu gốc
  const parsed = new Map(parse(text, opt).map((r) => [r.line, r.redirect]));
  const groups = group(valid);
  job.total = valid.length;
  job.step = "apply";
  const mode = modeOf(opt);
  if (mode !== "bulk") {
    const zones = new Map((await conns.allZones(owner)).zones.map((z) => [z.id, z]));
    valid.forEach((r) => { r.redirect = parsed.get(r.line); r.zoneObj = zones.get(r.zoneId); });
    const byConn = {};
    for (const zg of Object.values(groupZone(valid))) {
      const res = byConn[zg.connId] = byConn[zg.connId] || { connName: zg.connName, accountName: "", added: 0, replaced: 0, removed: 0, dnsCreated: 0, error: null, zoneErrors: [], fallback: [] };
      try {
        const token = await conns.tokenFor(owner, zg.connId);
        const o = await zr.applyZone(token, zg.zone, zg.rows, mode);
        res.added += o.added;
        res.replaced += o.replaced;
        res.removed += o.removed || 0;
        if (o.fallback) res.fallback.push(...o.fallback);
        const accId = zg.zone.accountId || (zg.rows[0] && zg.rows[0].accountId);
        if (accId) try { res.removed += await removeBulkConflicts(token, accId, zg.rows, false); } catch (e) { /* bỏ qua */ }
        if (opt.createDns) res.dnsCreated += await createMissingDns(token, zg.rows);
        job.applied.push(...zg.rows.map((r) => ({ source: r.source, target: r.target, statusCode: mode === "pagerule" && r.statusCode !== 302 && r.statusCode !== 307 ? 301 : r.statusCode })));
      } catch (e) {
        res.zoneErrors.push(zg.zone.name + ": " + e.message);
      }
      job.done += zg.rows.length;
    }
    for (const res of Object.values(byConn)) {
      if (res.zoneErrors.length) res.error = { vi: res.zoneErrors.slice(0, 5).join(" · "), en: res.zoneErrors.slice(0, 5).join(" · ") };
      delete res.zoneErrors;
      if (!res.fallback.length) delete res.fallback;
      job.results.push(res);
    }
  }
  if (mode === "bulk") for (const g of Object.values(groups)) {
    const res = { connName: g.connName, accountName: g.accountName, added: 0, replaced: 0, removed: 0, dnsCreated: 0, error: null };
    try {
      const token = await conns.tokenFor(owner, g.connId);
      // Gỡ Redirect Rule / Page Rule cũ của cùng domain (chúng chạy trước Bulk và che mất chuyển hướng mới)
      const zmap = new Map((await conns.allZones(owner)).zones.map((z) => [z.id, z]));
      g.rows.forEach((r) => { r.redirect = r.redirect || parsed.get(r.line); });
      for (const zg of Object.values(groupZone(g.rows))) {
        try { res.removed += await zr.removeConflicts(token, zmap.get(zg.zone.id) || zg.zone, zg.rows, "bulk"); } catch (e) { /* thiếu quyền */ }
      }
      const list = await ensureList(token, g.accountId);
      const existing = await listItems(token, g.accountId, list.id);
      const byKey = new Map(existing.map((it) => [it.redirect.source_url.toLowerCase(), it]));
      const same = new Set(g.rows.map((r) => byKey.get(r.source.toLowerCase())).filter(Boolean));
      const toDelete = existing.filter((it) => same.has(it) || g.rows.some((r) => bulkHits(it, r)));
      res.removed += toDelete.length - same.size;
      if (toDelete.length) {
        const d = await cf.cf(token, `/accounts/${g.accountId}/rules/lists/${list.id}/items`, { method: "DELETE", body: { items: toDelete.map((it) => ({ id: it.id })) } });
        if (d.result && d.result.operation_id) await waitOp(token, g.accountId, d.result.operation_id);
        res.replaced = same.size;
      }
      for (let i = 0; i < g.rows.length; i += 1000) {
        const chunk = g.rows.slice(i, i + 1000);
        const d = await cf.cf(token, `/accounts/${g.accountId}/rules/lists/${list.id}/items`, {
          method: "POST",
          body: chunk.map((r) => ({ redirect: parsed.get(r.line), comment: "Raccoon " + new Date().toISOString().slice(0, 10) })),
        });
        if (d.result && d.result.operation_id) await waitOp(token, g.accountId, d.result.operation_id);
        job.done += chunk.length;
      }
      res.added = g.rows.length - res.replaced;
      await ensureRule(token, g.accountId);
      if (opt.createDns) res.dnsCreated = await createMissingDns(token, g.rows);
      job.applied.push(...g.rows.map((r) => ({ source: r.source, target: r.target, statusCode: r.statusCode })));
    } catch (e) {
      res.error = { vi: e.vi || e.message, en: e.en || e.message };
      job.done += g.rows.length;
    }
    job.results.push(res);
  }
  const n = job.applied.length;
  if (n) await store.log(owner, "redirect.apply", "[" + mode + "] " + n + ": " + job.applied.slice(0, 30).map((x) => x.source + " → " + x.target).join("; "));
  invalidate(owner);
  job.status = "done";
}

// ---------- Đang hoạt động ----------
// Đọc rule của MỌI domain rất tốn thời gian khi khách có hàng trăm domain (2 lệnh Cloudflare / domain)
// → lưu kết quả 10 phút cho mỗi tài khoản; tạo / xoá chuyển hướng hoặc bấm "Tải lại" thì đọc lại.
const READ_TTL = 10 * 60e3;
function invalidate(owner) { clearCache("ra:" + owner); }
async function listAll(owner, { refresh = false } = {}) {
  if (refresh) invalidate(owner);
  const res = await cached("ra:" + owner, READ_TTL, () => readAll(owner));
  const checks = await store.getChecks(owner);
  const items = res.items.map((i) => Object.assign({}, i, { check: i.checkSource ? checks[i.checkSource] || null : null }));
  return { items, errors: res.errors, readAt: res.readAt };
}
async function readAll(owner) {
  const { zones, errors } = await conns.allZones(owner);
  const pairs = new Map();
  for (const z of zones) if (z.accountId) pairs.set(z.connId + ":" + z.accountId, z);
  const items = [];
  const errs = errors.map((e) => ({ connName: e.connName, error: e.error }));
  await mapLimit([...pairs.values()], 3, async (z) => {
    try {
      const token = await conns.tokenFor(owner, z.connId);
      const { items: list } = await currentItems(token, z.accountId);
      for (const it of list) {
        items.push({
          kind: "bulk", managed: true, host: it.redirect.source_url.split("/")[0], checkSource: it.redirect.source_url,
          key: z.connId + ":" + z.accountId, id: it.id, connName: z.connName, accountName: z.accountName,
          source: it.redirect.source_url, target: it.redirect.target_url, statusCode: it.redirect.status_code || 301,
          wholeDomain: !!it.redirect.subpath_matching && /^[^/]+\/$/.test(it.redirect.source_url),
          subpaths: !!it.redirect.subpath_matching, includeSubdomains: !!it.redirect.include_subdomains, createdOn: it.created_on,
        });
      }
    } catch (e) {
      // token không cấp quyền Bulk Redirects (khách chỉ dùng Redirect Rules / Page Rules) → bỏ qua, không báo lỗi
      if (e.cfStatus === 403 || (e.cfCodes || []).includes(10000)) return;
      errs.push({ connName: z.connName, accountName: z.accountName, error: e.message });
    }
  });
  // Chuyển hướng cấp domain: Redirect Rules + Page Rules (kể cả cái tạo tay trên Cloudflare)
  const failByConn = {};
  await mapLimit(zones, 8, async (z) => {
    try {
      const token = await conns.tokenFor(owner, z.connId);
      const r = await zr.listZone(token, z);
      r.items.forEach((it) => items.push(Object.assign(it, { key: z.connId + ":" + z.id, connName: z.connName, accountName: z.accountName })));
      if (r.errors.length === 2) failByConn[z.connName] = (failByConn[z.connName] || 0) + 1; // chỉ báo khi đọc được cả 2 loại đều lỗi
    } catch (e) {
      failByConn[z.connName] = (failByConn[z.connName] || 0) + 1;
    }
  });
  for (const [connName, n] of Object.entries(failByConn)) {
    errs.push({ connName, error: `Không đọc được Redirect Rules / Page Rules của ${n} domain — token có thể thiếu quyền Zone → Single Redirect / Page Rules (Read hoặc Edit)` });
  }
  items.sort((a, b) => a.source.localeCompare(b.source));
  return { items, errors: errs, readAt: new Date().toISOString() };
}

async function remove(owner, list) {
  const byKey = {};
  for (const it of list || []) (byKey[it.key] = byKey[it.key] || []).push(it);
  let removed = 0;
  for (const [key, all] of Object.entries(byKey)) {
    const [connId, accountId] = key.split(":");
    const token = await conns.tokenFor(owner, connId); // ném lỗi nếu kết nối không thuộc owner
    const zoneItems = all.filter((x) => x.kind === "rule" || x.kind === "pagerule");
    if (zoneItems.length) removed += await zr.removeZoneItems(token, accountId /* = zoneId */, zoneItems);
    const its = all.filter((x) => !(x.kind === "rule" || x.kind === "pagerule"));
    if (!its.length) continue;
    const l = await findList(token, accountId);
    if (!l) continue;
    const d = await cf.cf(token, `/accounts/${accountId}/rules/lists/${l.id}/items`, { method: "DELETE", body: { items: its.map((x) => ({ id: String(x.id) })) } });
    if (d.result && d.result.operation_id) await waitOp(token, accountId, d.result.operation_id);
    removed += its.length;
  }
  const sources = (list || []).map((x) => x.checkSource || x.source).filter(Boolean);
  if (sources.length) await store.deleteChecks(owner, sources);
  invalidate(owner);
  if (removed) await store.log(owner, "redirect.remove", removed + ": " + sources.slice(0, 30).join("; "));
  return { removed };
}

// ---------- Kiểm tra thực tế ----------
// Chỉ kiểm tra những nguồn nằm trong zone của chính khách (tránh dùng Raccoon để quét host tùy ý)
async function verify(owner, pairs, { save = true } = {}) {
  const { zones } = await conns.allZones(owner);
  const list = (pairs || []).filter((p) => p && p.source && conns.zoneForHost(zones, String(p.source).replace(/^https?:\/\//, "").split("/")[0])).slice(0, 500);
  const res = await mapLimit(list, 8, async (p) => {
    const src = String(p.source).replace(/^https?:\/\//, "");
    const url = "https://" + src;
    const expected = +p.statusCode || 301;
    try {
      const r = await fetch(url, { redirect: "manual", headers: { "User-Agent": "Raccoon-RedirectCheck/1.0" }, signal: AbortSignal.timeout(15000) });
      const loc = r.headers.get("location");
      const abs = loc ? new URL(loc, url).toString() : null;
      const ok = r.status === expected && !!abs && !!p.target && norm(abs).startsWith(norm(p.target));
      return { source: src, target: p.target, expectedCode: expected, status: r.status, location: abs, ok };
    } catch (e) {
      return { source: src, target: p.target, expectedCode: expected, status: null, location: null, ok: false, error: (e.cause && e.cause.code) || e.message };
    }
  });
  if (save) await store.saveChecks(owner, res);
  return res;
}

module.exports = { parse, plan, startApply, getJob, listAll, remove, verify, LIST_NAME };
