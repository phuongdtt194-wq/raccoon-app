// XOAY DOMAIN THEO BRAND
// Mỗi brand có một danh sách domain theo thứ tự (A1, A2, A3…) và một con trỏ "domain đang chạy".
// Lệnh xoay (web, hoặc Telegram "#301A"):
//   1. 301 domain đang chạy → domain kế tiếp (mặc định Page Rule cu.com/* → https://moi.com/$1)
//   2. (tuỳ chọn) các domain cũ hơn trong danh sách cũng trỏ thẳng sang domain mới — tránh chuỗi 301 nhiều bước
//   3. (tuỳ chọn) bật canonical tự trỏ cho domain mới (site nhân bản thường còn canonical về domain cũ)
//   4. Dời con trỏ sang domain mới
// Danh sách nhập tay trên web, tải file Excel lên, hoặc đọc từ Google Sheet: tên sheet = tên brand, mỗi hàng một domain (kèm số thứ tự).
const store = require("./store");
const redirects = require("./redirects");
const canonical = require("./canonical");
const { DErr } = require("./common");
const { readXlsx } = require("./xlsx");

const BRAND_RE = /^[A-Z0-9][A-Z0-9_-]{0,23}$/;
const DOMAIN_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
const CANON_MODES = ["all", "off"];

function brandKey(b) {
  const k = String(b || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "D").trim().toUpperCase().replace(/\s+/g, "");
  if (!BRAND_RE.test(k)) throw new DErr(400, `Tên brand "${b}" không hợp lệ — chỉ chữ, số, - và _ (tối đa 24 ký tự)`, `Invalid brand name "${b}" — letters, digits, - and _ only (max 24)`);
  return k;
}
function cleanDomain(s) {
  let v = String(s || "").trim().toLowerCase();
  if (!v) return "";
  v = v.replace(/^https?:\/\//, "").split(/[/?#\s]/)[0].replace(/^www\./, "").replace(/\.$/, "");
  return DOMAIN_RE.test(v) ? v : "";
}
function cleanList(arr) {
  const out = [];
  for (const x of arr || []) { const d = cleanDomain(x); if (d && out.indexOf(d) < 0) out.push(d); }
  return out;
}

// ---------- Google Sheet ----------
function sheetCsvUrl(url) {
  const u = String(url || "").trim();
  if (!u) return "";
  const m = u.match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (m) {
    const gid = (u.match(/[#&?]gid=(\d+)/) || [])[1];
    if (/\/pub\b|output=csv/.test(u)) return u; // link "Xuất bản lên web" dạng CSV
    return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv${gid ? "&gid=" + gid : ""}`;
  }
  if (/^https:\/\//i.test(u) && /\.csv(\?|$)|output=csv/i.test(u)) return u;
  throw new DErr(400, "Link không phải Google Sheet hoặc file CSV", "Not a Google Sheet or CSV link");
}
function parseCsv(text) {
  const rows = []; let row = [], cell = "", q = false;
  const s = String(text || "").replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((x) => x.trim()));
}
// Hai kiểu bảng: (1) mỗi CỘT một brand — hàng đầu là tên brand; (2) mỗi HÀNG "brand, domain" (domain theo thứ tự xuất hiện)
function brandsFromRows(rows) {
  const out = {};
  const head = rows[0] || [];
  const headIsBrands = head.some((c) => c && !cleanDomain(c)) && rows.slice(1).some((r) => r.some((c) => cleanDomain(c)));
  const twoCol = rows.length && rows.every((r) => r.filter(Boolean).length <= 2) && rows.filter((r) => r[0] && !cleanDomain(r[0]) && cleanDomain(r[1])).length >= Math.max(1, rows.length - 1);
  if (twoCol && !(headIsBrands && head.filter(Boolean).length > 2)) {
    for (const r of rows) {
      const d = cleanDomain(r[1]);
      if (!r[0] || !d) continue;
      let b; try { b = brandKey(r[0]); } catch { continue; }
      (out[b] = out[b] || []).push(d);
    }
  } else if (headIsBrands) {
    head.forEach((h, col) => {
      if (!h) return;
      let b; try { b = brandKey(h); } catch { return; }
      out[b] = cleanList(rows.slice(1).map((r) => r[col]));
    });
  }
  for (const k of Object.keys(out)) { out[k] = cleanList(out[k]); if (!out[k].length) delete out[k]; }
  return out;
}

// File Excel / Google Sheet nhiều trang: TÊN SHEET = tên brand. Trong mỗi sheet, mỗi hàng một domain;
// nếu hàng có cột số thứ tự (1, 2, 3…) thì xếp theo số đó, không thì theo thứ tự hàng. Hàng tiêu đề (STT, Domain…) tự bỏ qua.
function domainsFromSheetRows(rows) {
  const items = [];
  rows.forEach((r, i) => {
    let d = "", n = null;
    for (const c of r || []) {
      if (!d) { const x = cleanDomain(c); if (x) { d = x; continue; } }
      if (n == null && /^\d{1,6}(?:\.0+)?$/.test(String(c || "").trim())) n = parseFloat(c);
    }
    if (d) items.push({ d, n, i });
  });
  const numbered = items.length && items.every((x) => x.n != null);
  if (numbered) items.sort((a, b) => a.n - b.n || a.i - b.i);
  return cleanList(items.map((x) => x.d));
}
function brandsFromWorkbook(sheets) {
  const out = {}, skipped = [];
  // Kiểu cũ: một sheet duy nhất, mỗi cột một brand (hàng đầu là tên brand)
  if (sheets.length === 1) {
    const legacy = brandsFromRows(sheets[0].rows);
    if (Object.keys(legacy).length >= 2) return { brands: legacy, skipped };
  }
  for (const sh of sheets) {
    let b; try { b = brandKey(sh.name); } catch { skipped.push(sh.name); continue; }
    const list = domainsFromSheetRows(sh.rows);
    if (list.length) out[b] = list; else skipped.push(sh.name);
  }
  return { brands: out, skipped };
}
function sheetXlsxUrl(url) {
  const m = String(url || "").match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (!m || /\/d\/e\//.test(url)) return "";
  return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=xlsx`;
}

// Ghi danh sách brand vào kho — giữ "domain đang chạy" theo tên domain
async function applyBrands(owner, brands) {
  const changes = [];
  for (const b of Object.keys(brands)) {
    const old = await store.rotGet(owner, b);
    const domains = brands[b];
    let idx = 0;
    if (old) {
      const cur = old.domains[old.idx];
      const at = domains.indexOf(cur);
      idx = at >= 0 ? at : Math.min(old.idx, domains.length - 1);
      if (JSON.stringify(old.domains) === JSON.stringify(domains) && idx === old.idx) continue;
    }
    await store.rotSave(owner, { brand: b, domains, idx, lastAt: old && old.lastAt, lastBy: old && old.lastBy });
    changes.push({ brand: b, count: domains.length, current: domains[idx], isNew: !old });
  }
  return changes;
}

// Tải file Excel lên (web) — nhập một lần, không tự đồng bộ
async function importXlsx(owner, buf) {
  let sheets;
  try { sheets = readXlsx(buf); } catch (e) { throw new DErr(400, "File không phải Excel .xlsx hợp lệ (" + e.message + ")", "Not a valid .xlsx file"); }
  const { brands, skipped } = brandsFromWorkbook(sheets);
  if (!Object.keys(brands).length) throw new DErr(400, "Không thấy brand nào — mỗi sheet đặt tên theo brand, trong sheet mỗi hàng một domain (có thể kèm số thứ tự)", "No brands found — name each sheet after a brand, one domain per row");
  const changes = await applyBrands(owner, brands);
  await store.log(owner, "rotation.save", "Excel: " + Object.keys(brands).length + " brand");
  return { brands: Object.keys(brands).length, changes, skipped };
}

async function syncSheet(owner, { url } = {}) {
  const cfg = await store.rotCfg(owner);
  const src = url != null ? url : cfg.sheetUrl;
  if (!src) throw new DErr(400, "Chưa có link Google Sheet", "No Google Sheet link yet");
  const csvUrl = sheetCsvUrl(src), xUrl = sheetXlsxUrl(src);
  let text, sheets = null;
  try {
    const r = await fetch(xUrl || csvUrl, { redirect: "follow", signal: AbortSignal.timeout(20000), headers: { "User-Agent": "Raccoon-Rotation/1.0" } });
    if (xUrl) {
      const buf = Buffer.from(await r.arrayBuffer());
      if (!r.ok || buf[0] !== 0x50 || buf[1] !== 0x4b) throw new Error("HTTP " + r.status);
      sheets = readXlsx(buf);
    } else {
      text = await r.text();
      if (!r.ok || /^\s*<(!doctype|html)/i.test(text)) throw new Error("HTTP " + r.status);
    }
  } catch (e) {
    const err = "Không đọc được Sheet — mở Chia sẻ › “Bất kỳ ai có đường liên kết” › Người xem (" + (e.message || e) + ")";
    await store.rotCfgSave(owner, Object.assign({}, cfg, { sheetUrl: src, syncError: err }));
    throw new DErr(400, err, "Cannot read the Sheet — set Share › “Anyone with the link” › Viewer");
  }
  const parsed = sheets ? brandsFromWorkbook(sheets) : { brands: brandsFromRows(parseCsv(text)), skipped: [] };
  const brands = parsed.brands;
  const names = Object.keys(brands);
  if (!names.length) {
    const err = "Không thấy brand nào trong Sheet — mỗi trang (sheet) đặt tên theo brand, trong đó mỗi hàng một domain theo số thứ tự";
    await store.rotCfgSave(owner, Object.assign({}, cfg, { sheetUrl: src, syncError: err }));
    throw new DErr(400, err, "No brands found — first row = brand names, each column = ordered domains");
  }
  const changes = await applyBrands(owner, brands);
  await store.rotCfgSave(owner, Object.assign({}, cfg, { sheetUrl: src, syncedAt: new Date().toISOString(), syncError: "" }));
  return { brands: names.length, changes, skipped: parsed.skipped };
}

// ---------- Danh sách ----------
function view(r) {
  const cur = r.domains[r.idx] || null;
  return Object.assign({}, r, { current: cur, next: r.domains[r.idx + 1] || null, remaining: Math.max(0, r.domains.length - r.idx - 1), previous: r.domains.slice(0, r.idx) });
}
async function list(owner) {
  return { cfg: await store.rotCfg(owner), brands: (await store.rotList(owner)).map(view) };
}
async function save(owner, b) {
  const brand = brandKey(b.brand);
  const domains = cleanList(Array.isArray(b.domains) ? b.domains : String(b.domains || "").split(/[\s,;]+/));
  if (domains.length < 2) throw new DErr(400, "Mỗi brand cần ít nhất 2 domain", "Each brand needs at least 2 domains");
  let idx = Number.isInteger(+b.idx) ? +b.idx : 0;
  if (b.current) { const at = domains.indexOf(cleanDomain(b.current)); if (at >= 0) idx = at; }
  idx = Math.max(0, Math.min(idx, domains.length - 1));
  const old = await store.rotGet(owner, brand);
  if (b.oldBrand && b.oldBrand !== brand) await store.rotDelete(owner, brandKey(b.oldBrand));
  await store.rotSave(owner, { brand, domains, idx, lastAt: old && old.lastAt, lastBy: old && old.lastBy });
  await store.log(owner, "rotation.save", brand + ": " + domains.length + " domain, đang chạy " + domains[idx]);
  return view(await store.rotGet(owner, brand));
}
async function remove(owner, brand) {
  const k = brandKey(brand);
  const ok = await store.rotDelete(owner, k);
  if (ok) await store.log(owner, "rotation.delete", k);
  return { ok };
}
async function saveCfg(owner, c) {
  const cur = await store.rotCfg(owner);
  const next = Object.assign({}, cur);
  if (c.sheetUrl != null) { const u = String(c.sheetUrl).trim(); if (u) sheetCsvUrl(u); next.sheetUrl = u; if (!u) { next.syncedAt = null; next.syncError = ""; } }
  if (c.chain != null) next.chain = !!c.chain;
  if (c.canonMode != null) { if (!CANON_MODES.includes(c.canonMode)) throw new DErr(400, "Chế độ canonical không hợp lệ", "Invalid canonical mode"); next.canonMode = c.canonMode; }
  await store.rotCfgSave(owner, next);
  return next;
}

// ---------- Xoay ----------
const locks = new Set();
async function applyAndWait(owner, text, opt) {
  let j = await redirects.startApply(owner, text, opt);
  const t0 = Date.now();
  while (j.status === "running" && Date.now() - t0 < 8 * 60e3) {
    await new Promise((r) => setTimeout(r, 1500));
    j = redirects.getJob(owner, j.id);
  }
  return j;
}

// Xem trước (không đổi gì): domain hiện tại, kế tiếp, các domain cũ sẽ trỏ lại
async function preview(owner, brand, { sync = false } = {}) {
  const k = brandKey(brand);
  if (sync) { const c = await store.rotCfg(owner); if (c.sheetUrl) { try { await syncSheet(owner); } catch (e) { /* dùng danh sách đã lưu */ } } }
  const r = await store.rotGet(owner, k);
  if (!r) throw new DErr(404, `Chưa có brand ${k} — thêm danh sách ở tab Xoay domain hoặc đồng bộ Google Sheet`, `Brand ${k} not found`);
  return Object.assign(view(r), { cfg: await store.rotCfg(owner) });
}

async function rotate(owner, brand, { by = "web", skipSync = false } = {}) {
  const k = brandKey(brand);
  const lockKey = owner + "|" + k;
  if (locks.has(lockKey)) throw new DErr(409, `Brand ${k} đang được xoay, đợi xong rồi thử lại`, `Brand ${k} is already rotating`);
  locks.add(lockKey);
  try {
    const cfg = await store.rotCfg(owner);
    let syncWarn = null;
    if (cfg.sheetUrl && !skipSync) { try { await syncSheet(owner); } catch (e) { syncWarn = e.vi || e.message; } }
    const r = await store.rotGet(owner, k);
    if (!r) throw new DErr(404, `Chưa có brand ${k} — thêm danh sách ở tab Xoay domain hoặc đồng bộ Google Sheet`, `Brand ${k} not found`);
    const from = r.domains[r.idx], to = r.domains[r.idx + 1];
    if (!to) throw new DErr(400, `Brand ${k} đang ở domain cuối (${from}) — thêm domain dự phòng vào danh sách trước`, `Brand ${k} is on its last domain (${from}) — add a spare domain first`);
    // Chỉ đụng 2 domain liền nhau: domain đang chạy → domain kế tiếp. Domain cũ hơn giữ nguyên rule cũ.
    const older = [];
    const text = [from].concat(older).map((d) => d + " " + to).join("\n");
    const opt = { mode: "pagerule", statusCode: 301, keepQuery: true, keepPath: true, includeSubdomains: false, subpaths: false, createDns: true };
    const job = await applyAndWait(owner, text, opt);
    if (job.status === "error") throw new DErr(500, "Không tạo được chuyển hướng: " + ((job.error && job.error.vi) || ""), "Redirect failed");
    const okMain = (job.applied || []).some((a) => String(a.source).split("/")[0] === from);
    let canon = null;
    if (okMain && cfg.canonMode === "all") {
      try { await canonical.setMode(owner, to, "all", false); canon = { ok: true }; }
      catch (e) { canon = { ok: false, error: e.vi || e.message }; }
    }
    if (okMain) {
      await store.rotSave(owner, { brand: k, domains: r.domains, idx: r.idx + 1, lastAt: new Date().toISOString(), lastBy: by });
      await store.log(owner, "rotation.rotate", `${k}: ${from} → ${to}` + (older.length ? ` (+${older.length} domain cũ)` : "") + ` · ${by}`);
    }
    return {
      ok: okMain, brand: k, from, to, older, job: { applied: job.applied || [], results: job.results || [], skipped: job.skipped || 0, status: job.status },
      canonical: canon, canonMode: cfg.canonMode, syncWarn,
      next: okMain ? r.domains[r.idx + 2] || null : to, remaining: okMain ? Math.max(0, r.domains.length - r.idx - 2) : r.domains.length - r.idx - 1,
    };
  } finally { locks.delete(lockKey); }
}

module.exports = { list, save, remove, saveCfg, syncSheet, importXlsx, preview, rotate, brandKey, _test: { parseCsv, brandsFromRows, brandsFromWorkbook, domainsFromSheetRows, sheetCsvUrl, cleanDomain } };
