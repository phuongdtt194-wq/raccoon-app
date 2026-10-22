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

async function inspect(token, zone) {
  const [rules, pages] = await Promise.all([readRules(token, zone.id), readPageRules(token, zone.id)]);
  return { rules, pages, limits: limits(zone.plan) };
}

// Đánh dấu dòng nào thay thế / trùng / thiếu quyền / vượt hạn mức — cho một zone
function annotate(rows, zone, info, mode) {
  const L = info.limits;
  if (mode === "rule") {
    if (!info.rules.ok) {
      rows.forEach((r) => r.issues.push(msg("Token thiếu quyền Single Redirect (Zone → Single Redirect → Edit)", "Token lacks Single Redirect permission (Zone → Single Redirect → Edit)")));
      return;
    }
    const byRef = new Map(info.rules.rules.map((x) => [x.ref, x]));
    let next = info.rules.rules.length;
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
    let next = info.pages.rules.length;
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
  // Cảnh báo chồng chéo với chuyển hướng kiểu còn lại đang có sẵn
  for (const r of rows) {
    if (mode === "rule" && info.pages.ok) {
      const pr = info.pages.rules.find((x) => pageFwd(x) && pageVal(x).replace(/^\*/, "").startsWith(r.host + "/"));
      if (pr) r.warnings.push(msg(`Domain đang có Page Rule chuyển về ${pageFwd(pr).value.url} — Redirect Rule mới sẽ được ưu tiên, nên gỡ Page Rule cũ cho gọn`, `Domain already has a Page Rule redirecting to ${pageFwd(pr).value.url} — the new Redirect Rule takes priority; consider removing the old Page Rule`));
    }
    if (mode === "pagerule" && info.rules.ok && info.rules.rules.some((x) => x.ref === refOf(r.source))) {
      r.warnings.push(msg("Domain đang có Redirect Rule cho nguồn này — Redirect Rule chạy trước Page Rule", "Domain already has a Redirect Rule for this source — it runs before Page Rules"));
    }
  }
}

// ---------- Áp dụng cho 1 zone ----------
async function applyZone(token, zone, rows, mode) {
  const out = { added: 0, replaced: 0 };
  if (mode === "rule") {
    const cur = await readRules(token, zone.id);
    if (!cur.ok) throw new Error(cur.error);
    const rules = cur.rules.map(({ id, ref, expression, description, action, action_parameters, enabled }) => ({ id, ref, expression, description, action, action_parameters, enabled }));
    for (const r of rows) {
      const want = buildRule(r);
      const i = rules.findIndex((x) => x.ref === want.ref);
      if (i >= 0) { rules[i] = Object.assign({ id: rules[i].id }, want); out.replaced++; }
      else { rules.push(want); out.added++; }
    }
    await cf.cf(token, `/zones/${zone.id}/rulesets/phases/${PHASE}/entrypoint`, { method: "PUT", body: { rules } });
  } else {
    const cur = await readPageRules(token, zone.id);
    if (!cur.ok) throw new Error(cur.error);
    for (const r of rows) {
      const want = buildPageRule(r);
      const old = findPage(cur.rules, r);
      if (old) {
        await cf.cf(token, `/zones/${zone.id}/pagerules/${old.id}`, { method: "PUT", body: Object.assign({ priority: old.priority }, want) });
        out.replaced++;
      } else {
        await cf.cf(token, `/zones/${zone.id}/pagerules`, { method: "POST", body: want });
        out.added++;
      }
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

module.exports = { buildRule, buildPageRule, inspect, annotate, applyZone, listZone, removeZoneItems, checkPermissions, limits };
