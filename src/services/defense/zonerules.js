// Chuyển hướng cấp DOMAIN (zone): Redirect Rules (Single Redirects) và Page Rules (Forwarding URL).
// Hiện ngay trong dashboard Cloudflare của từng domain: Rules → Redirect Rules / Page Rules.
const crypto = require("crypto");
const cf = require("./cf");
const { msg } = require("./common");

const REF_PREFIX = "raccoon_";
const PHASE = "http_request_dynamic_redirect";

// Hạn mức theo gói của zone (theo bảng giới hạn của Cloudflare)
function limits(plan) {
  const p = String(plan || "").toLowerCase();
  if (p.includes("enterprise")) return { rules: 300, pageRules: 125 };
  if (p.includes("business")) return { rules: 50, pageRules: 50 };
  if (p.includes("pro")) return { rules: 25, pageRules: 20 };
  return { rules: 10, pageRules: 3 };
}

const q = (s) => '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
const refOf = (source) => REF_PREFIX + crypto.createHash("sha1").update(String(source).toLowerCase()).digest("hex").slice(0, 16);
const baseOf = (target) => String(target).replace(/\/+$/, "");

// ---------- Dựng rule ----------
function buildRule(row, opt) {
  const r = row.redirect;
  let expression, target;
  if (row.wholeDomain) {
    expression = r.include_subdomains ? `(http.host eq ${q(row.host)} or http.host wildcard ${q("*." + row.host)})` : `http.host eq ${q(row.host)}`;
    target = r.preserve_path_suffix
      ? { expression: `concat(${q(baseOf(row.target))}, http.request.uri.path)` }
      : { value: row.target };
  } else {
    const p = row.source.slice(row.host.length) || "/";
    const alt = p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : null;
    const pathExpr = r.subpath_matching
      ? `starts_with(http.request.uri.path, ${q(alt || p)})`
      : alt ? `http.request.uri.path in {${q(p)} ${q(alt)}}` : `http.request.uri.path eq ${q(p)}`;
    expression = `http.host eq ${q(row.host)} and ${pathExpr}`;
    target = { value: row.target };
  }
  return {
    ref: refOf(row.source),
    description: `Raccoon: ${row.source} → ${row.target}`,
    expression,
    action: "redirect",
    action_parameters: { from_value: { target_url: target, status_code: r.status_code, preserve_query_string: !!r.preserve_query_string } },
    enabled: true,
  };
}

function pagePattern(row) {
  if (row.wholeDomain) return (row.redirect.include_subdomains ? "*" : "") + row.host + "/*";
  return row.source + (row.redirect.subpath_matching ? "*" : "");
}
function buildPageRule(row) {
  const r = row.redirect;
  let url = row.target;
  if (row.wholeDomain && r.preserve_path_suffix) url = baseOf(row.target) + "/$" + (r.include_subdomains ? 2 : 1);
  return {
    targets: [{ target: "url", constraint: { operator: "matches", value: pagePattern(row) } }],
    actions: [{ id: "forwarding_url", value: { url, status_code: r.status_code === 302 || r.status_code === 307 ? 302 : 301 } }],
    status: "active",
  };
}

// ---------- Đọc hiện trạng 1 zone ----------
async function readRules(token, zoneId) {
  try {
    const d = await cf.cf(token, `/zones/${zoneId}/rulesets/phases/${PHASE}/entrypoint`);
    return { ok: true, rules: d.result.rules || [] };
  } catch (e) {
    if (e.cfStatus === 404 || /10003|could not find/i.test(e.message)) return { ok: true, rules: [] };
    return { ok: false, rules: [], error: e.message };
  }
}
async function readPageRules(token, zoneId) {
  try {
    const d = await cf.cf(token, `/zones/${zoneId}/pagerules`);
    return { ok: true, rules: d.result || [] };
  } catch (e) {
    return { ok: false, rules: [], error: e.message };
  }
}
const pageFwd = (pr) => (pr.actions || []).find((a) => a.id === "forwarding_url");
const pageVal = (pr) => (((pr.targets || [])[0] || {}).constraint || {}).value || "";
// "backup4e.com/*", "*backup4e.com/*", "*.backup4e.com/*", "https://backup4e.com/*" được coi là cùng một nguồn
const pageKey = (v) => String(v).toLowerCase().replace(/^https?:\/\//, "").replace(/^\*\.?/, "");
const findPage = (rules, row) => rules.find((x) => pageFwd(x) && pageKey(pageVal(x)) === pageKey(pagePattern(row)));

// ---------- "Đè" mọi chuyển hướng cũ của cùng nguồn (kể cả rule tạo tay trên Cloudflare) ----------
const reEsc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const bareHost = (h) => String(h || "").toLowerCase().replace(/^www\./, "");
// Redirect Rule có nhắm tới tên miền này không (http.host eq "x.com" / "www.x.com" / wildcard "*.x.com")
// Có tick "Áp dụng cho cả www và subdomain" thì đè cả rule của www./*.; không tick thì chỉ đè rule của đúng tên miền
const withSub = (row) => !!(row.redirect && row.redirect.include_subdomains);
const exprHitsHost = (expr, row) => new RegExp('"' + (withSub(row) ? "(\\*\\.|www\\.)?" : "") + reEsc(String(row.host).toLowerCase()) + '"', "i").test(String(expr || ""));
const pageHostRaw = (pr) => pageKey(pageVal(pr)).split("/")[0].toLowerCase();
function ruleHits(rule, row) {
  if (rule.action !== "redirect") return false;
  if (rule.ref === refOf(row.source)) return true;
  return row.wholeDomain ? exprHitsHost(rule.expression, row) : false;
}
function pageHits(pr, row) {
  if (!pageFwd(pr)) return false;
  if (!row.wholeDomain) return pageKey(pageVal(pr)) === pageKey(pagePattern(row));
  const h = pageHostRaw(pr), host = String(row.host).toLowerCase();
  if (h === host) return true;
  return withSub(row) && bareHost(h) === bareHost(host);
}
const ruleLabel = (x) => {
  const fv = (x.action_parameters && x.action_parameters.from_value) || {};
  const t = fv.target_url ? fv.target_url.value || fv.target_url.expression || "" : "";
  return "Redirect Rule " + (String(x.ref || "").startsWith(REF_PREFIX) ? (x.description || "").replace(/^Raccoon: /, "") : (x.description || x.expression) + (t ? " → " + t : ""));
};
const pageLabel = (pr) => "Page Rule " + pageVal(pr) + " → " + ((pageFwd(pr).value || {}).url || "");
// Các rule cấp domain sẽ bị gỡ khi áp dụng 1 batch. keepRefs = rule Raccoon tạo trong chính batch này (không gỡ lẫn nhau).
function zoneConflicts(info, rows, mode) {
  const keepRefs = mode === "rule" ? new Set(rows.map((r) => refOf(r.source))) : new Set();
  const keepPages = mode === "pagerule" ? new Set(rows.map((r) => (findPage(info.pages.rules, r) || {}).id).filter(Boolean)) : new Set();
  const per = new Map(); // row -> [labels]
  const ruleIds = new Set(), pageIds = new Set();
  for (const r of rows) {
    const lab = [];
    if (info.rules.ok) for (const x of info.rules.rules) {
      if (keepRefs.has(x.ref) || !ruleHits(x, r)) continue;
      ruleIds.add(x.id); lab.push(ruleLabel(x));
    }
    if (info.pages.ok) for (const pr of info.pages.rules) {
      if (keepPages.has(pr.id) || !pageHits(pr, r)) continue;
      pageIds.add(pr.id); lab.push(pageLabel(pr));
    }
    per.set(r, lab);
  }
  return { per, ruleIds, pageIds };
}

async function inspect(token, zone) {
  const [rules, pages] = await Promise.all([readRules(token, zone.id), readPageRules(token, zone.id)]);
  return { rules, pages, limits: limits(zone.plan) };
}

// Đánh dấu dòng nào thay thế / trùng / thiếu quyền / vượt hạn mức — cho một zone
function annotate(rows, zone, info, mode) {
  const L = info.limits;
  const gone = zoneConflicts(info, rows, mode); // rule cũ sẽ bị gỡ → không tính vào hạn mức
  if (mode === "rule") {
    if (!info.rules.ok) {
      rows.forEach((r) => r.issues.push(msg("Token thiếu quyền Single Redirect (Zone → Single Redirect → Edit)", "Token lacks Single Redirect permission (Zone → Single Redirect → Edit)")));
      return;
    }
    const byRef = new Map(info.rules.rules.map((x) => [x.ref, x]));
    let next = info.rules.rules.filter((x) => !gone.ruleIds.has(x.id)).length;
    for (const r of rows) {
      const want = buildRule(r);
      const old = byRef.get(want.ref);
      if (old) {
        const ft = old.action_parameters && old.action_parameters.from_value;
        if (old.expression === want.expression && JSON.stringify(ft && ft.target_url) === JSON.stringify(want.action_parameters.from_value.target_url) && ft.status_code === want.action_parameters.from_value.status_code) r.unchanged = true;
        else r.replaces = ((old.description || "").split("→")[1] || "").trim() || "(rule cũ)";
      } else if (++next > L.rules) {
        r.issues.push(msg(`Domain đã dùng hết ${L.rules} Redirect Rules của gói hiện tại`, `Domain has used all ${L.rules} Redirect Rules of its plan`));
      }
    }
  } else {
    if (!info.pages.ok) {
      rows.forEach((r) => r.issues.push(msg("Token thiếu quyền Page Rules (Zone → Page Rules → Edit)", "Token lacks Page Rules permission (Zone → Page Rules → Edit)")));
      return;
    }
    let next = info.pages.rules.filter((x) => !gone.pageIds.has(x.id)).length;
    for (const r of rows) {
      const want = buildPageRule(r);
      const old = findPage(info.pages.rules, r);
      if (old) {
        const f = pageFwd(old);
        if (f && f.value && f.value.url === want.actions[0].value.url && f.value.status_code === want.actions[0].value.status_code && pageVal(old) === pagePattern(r)) r.unchanged = true;
        else r.replaces = f && f.value ? f.value.url : "(page rule cũ)";
      } else if (++next > L.pageRules) {
        r.issues.push(msg(`Domain đã dùng hết ${L.pageRules} Page Rules của gói hiện tại — dùng kiểu Redirect Rules`, `Domain has used all ${L.pageRules} Page Rules of its plan — use Redirect Rules instead`));
      }
    }
  }
  annotateConflicts(rows, info, mode);
}
// Báo trước những rule cũ sẽ bị gỡ (đè) khi áp dụng
function annotateConflicts(rows, info, mode) {
  const c = zoneConflicts(info, rows, mode);
  for (const r of rows) {
    const lab = c.per.get(r) || [];
    if (lab.length) {
      r.unchanged = false;
      r.overrides = (r.overrides || []).concat(lab);
      r.warnings.push(msg("Sẽ gỡ chuyển hướng cũ: " + lab.join(" · "), "Will remove old redirects: " + lab.join(" · ")));
    }
    // Không đọc được loại rule kia → không đè được, báo rõ
    if (mode !== "rule" && !info.rules.ok) r.warnings.push(msg("Không đọc được Redirect Rules của domain (token thiếu quyền Single Redirect) — nếu domain còn Redirect Rule cũ, nó sẽ chạy trước và che mất rule mới", "Cannot read the domain's Redirect Rules (token lacks Single Redirect permission) — an old Redirect Rule would run first and hide the new one"));
    if (mode !== "pagerule" && !info.pages.ok) r.warnings.push(msg("Không đọc được Page Rules của domain (token thiếu quyền Page Rules) — Page Rule cũ (nếu có) sẽ không được gỡ", "Cannot read the domain's Page Rules (token lacks Page Rules permission) — old Page Rules (if any) won't be removed"));
  }
}

// ---------- Áp dụng cho 1 zone ----------
const slimRule = ({ id, ref, expression, description, action, action_parameters, enabled }) => ({ id, ref, expression, description, action, action_parameters, enabled });

// Gỡ các chuyển hướng cấp domain đè lên nguồn của batch. mode "bulk" = gỡ hết (Redirect Rules + Page Rules).
async function removeConflicts(token, zone, rows, mode, info) {
  info = info || { rules: await readRules(token, zone.id), pages: await readPageRules(token, zone.id) };
  const c = zoneConflicts(info, rows, mode);
  let removed = 0;
  if (c.ruleIds.size) {
    const keep = info.rules.rules.filter((x) => !c.ruleIds.has(x.id)).map(slimRule);
    await cf.cf(token, `/zones/${zone.id}/rulesets/phases/${PHASE}/entrypoint`, { method: "PUT", body: { rules: keep } });
    info.rules.rules = info.rules.rules.filter((x) => !c.ruleIds.has(x.id));
    removed += c.ruleIds.size;
  }
  for (const id of c.pageIds) {
    try { await cf.cf(token, `/zones/${zone.id}/pagerules/${encodeURIComponent(id)}`, { method: "DELETE" }); removed++; } catch (e) { /* thiếu quyền: đã báo ở bước xem trước */ }
  }
  info.pages.rules = info.pages.rules.filter((x) => !c.pageIds.has(x.id));
  return removed;
}

// Lỗi Cloudflare khi domain đã dùng hết lượt Page Rule
const PAGE_QUOTA_RE = /quota|exceed|maximum|limit|1004/i;

async function applyZone(token, zone, rows, mode) {
  const out = { added: 0, replaced: 0, removed: 0 };
  const info = { rules: await readRules(token, zone.id), pages: await readPageRules(token, zone.id) };
  if (mode === "rule") {
    const cur = info.rules;
    if (!cur.ok) throw new Error(cur.error);
    // Gỡ rule cũ (Redirect Rule khác + Page Rule) của cùng nguồn trước
    const c = zoneConflicts(info, rows, mode);
    const rules = cur.rules.filter((x) => !c.ruleIds.has(x.id)).map(slimRule);
    out.removed += c.ruleIds.size;
    for (const r of rows) {
      const want = buildRule(r);
      const i = rules.findIndex((x) => x.ref === want.ref);
      if (i >= 0) { rules[i] = Object.assign({ id: rules[i].id }, want); out.replaced++; }
      else { rules.push(want); out.added++; }
    }
    await cf.cf(token, `/zones/${zone.id}/rulesets/phases/${PHASE}/entrypoint`, { method: "PUT", body: { rules } });
    for (const id of c.pageIds) {
      try { await cf.cf(token, `/zones/${zone.id}/pagerules/${encodeURIComponent(id)}`, { method: "DELETE" }); out.removed++; } catch (e) { /* thiếu quyền Page Rules */ }
    }
  } else {
    const cur = info.pages;
    // Không đọc được Page Rules (token thiếu quyền) → tự dùng Redirect Rules cho cả domain này
    if (!cur.ok) {
      const o = await applyZone(token, zone, rows, "rule");
      o.fallback = rows.map((r) => r.source);
      return o;
    }
    // Gỡ Redirect Rule cũ (chạy trước Page Rule nên phải gỡ) + Page Rule thừa của cùng domain
    out.removed += await removeConflicts(token, zone, rows, mode, info);
    const fb = []; // dòng không tạo được Page Rule vì domain hết lượt (gói Free: 3 Page Rule / domain)
    for (const r of rows) {
      const want = buildPageRule(r);
      const old = findPage(cur.rules, r);
      try {
        if (old) {
          await cf.cf(token, `/zones/${zone.id}/pagerules/${old.id}`, { method: "PUT", body: Object.assign({ priority: old.priority }, want) });
          out.replaced++;
        } else {
          await cf.cf(token, `/zones/${zone.id}/pagerules`, { method: "POST", body: want });
          out.added++;
        }
      } catch (e) {
        if (!old && PAGE_QUOTA_RE.test(e.message)) { fb.push(r); continue; }
        throw e;
      }
    }
    if (fb.length) {
      const o = await applyZone(token, zone, fb, "rule");
      out.added += o.added; out.replaced += o.replaced; out.removed += o.removed;
      out.fallback = fb.map((r) => r.source);
    }
  }
  return out;
}

// ---------- Liệt kê chuyển hướng cấp domain (cả cái tạo tay trên Cloudflare) ----------
async function listZone(token, zone) {
  const items = [];
  const [rules, pages] = await Promise.all([readRules(token, zone.id), readPageRules(token, zone.id)]);
  for (const x of rules.rules) {
    if (x.action !== "redirect") continue;
    const fv = (x.action_parameters && x.action_parameters.from_value) || {};
    const managed = String(x.ref || "").startsWith(REF_PREFIX);
    const m = managed ? String(x.description || "").match(/^Raccoon: (\S+) → (\S+)$/) : null;
    const tgt = fv.target_url ? fv.target_url.value || fv.target_url.expression : "";
    items.push({
      kind: "rule", id: x.id, zoneId: zone.id, zone: zone.name, managed, enabled: x.enabled !== false,
      source: m ? m[1] : x.description || x.expression, target: m ? m[2] : tgt, statusCode: fv.status_code || 301,
      wholeDomain: m ? /^[^/]+\/$/.test(m[1]) : false, host: m ? m[1].split("/")[0] : zone.name,
      checkSource: m ? m[1] : null,
    });
  }
  for (const pr of pages.rules) {
    const f = pageFwd(pr);
    if (!f || !f.value) continue;
    const pat = pageVal(pr);
    const plain = pat.replace(/^\*\.?/, "").replace(/^https?:\/\//, "");
    const whole = /^[^/]+\/\*$/.test(plain);
    items.push({
      kind: "pagerule", id: pr.id, zoneId: zone.id, zone: zone.name, managed: false, enabled: pr.status === "active",
      source: pat, target: f.value.url, statusCode: f.value.status_code || 301, wholeDomain: whole,
      host: plain.split("/")[0], checkSource: whole ? plain.replace(/\*$/, "") : /[*$]/.test(plain) ? null : plain,
      checkTarget: String(f.value.url).replace(/\$\d.*$/, ""),
    });
  }
  return { items, errors: [rules, pages].filter((x) => !x.ok).map((x) => x.error) };
}

// ---------- Xóa ----------
async function removeZoneItems(token, zoneId, items) {
  let removed = 0;
  const ruleIds = items.filter((i) => i.kind === "rule").map((i) => String(i.id));
  if (ruleIds.length) {
    const cur = await readRules(token, zoneId);
    if (!cur.ok) throw new Error(cur.error);
    const keep = cur.rules.filter((x) => !ruleIds.includes(x.id))
      .map(({ id, ref, expression, description, action, action_parameters, enabled }) => ({ id, ref, expression, description, action, action_parameters, enabled }));
    await cf.cf(token, `/zones/${zoneId}/rulesets/phases/${PHASE}/entrypoint`, { method: "PUT", body: { rules: keep } });
    removed += cur.rules.length - keep.length;
  }
  for (const i of items.filter((x) => x.kind === "pagerule")) {
    await cf.cf(token, `/zones/${zoneId}/pagerules/${encodeURIComponent(i.id)}`, { method: "DELETE" });
    removed++;
  }
  return removed;
}

// Kiểm tra quyền cấp domain trên 1 zone mẫu
async function checkPermissions(token, zoneId) {
  const [a, b] = await Promise.all([readRules(token, zoneId), readPageRules(token, zoneId)]);
  return { rules: a.ok, pageRules: b.ok };
}

module.exports = { buildRule, buildPageRule, inspect, annotate, annotateConflicts, applyZone, removeConflicts, listZone, removeZoneItems, checkPermissions, limits, bareHost };
