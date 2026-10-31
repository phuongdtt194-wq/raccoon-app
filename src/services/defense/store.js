// Lưu trữ module Domain phòng thủ — MỌI truy vấn đều lọc theo owner (tài khoản Raccoon).
// Có DATABASE_URL → Postgres (dùng chung pool của Raccoon). Không có → file JSON trong DATA_DIR.
const fs = require("fs");
const path = require("path");

let dbMod = null;
try { dbMod = require("../db"); } catch (e) { /* chạy độc lập khi test */ }

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "..", "..", "data");
const FILE = path.join(DATA_DIR, "defense.json");

function pool() { return dbMod && dbMod.getPool ? dbMod.getPool() : null; }
const parseJson = (v, d) => (v == null ? d : typeof v === "string" ? JSON.parse(v) : v);

let ready = null;
async function init() {
  const p = pool();
  if (!p) return;
  if (!ready) {
    ready = (async () => {
      await p.query("CREATE TABLE IF NOT EXISTS defense_cf (" +
        "id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, token_enc TEXT NOT NULL, note TEXT, " +
        "accounts JSONB, zone_count INTEGER, last_ok_at TIMESTAMPTZ, last_error TEXT, created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP)");
      await p.query("CREATE INDEX IF NOT EXISTS defense_cf_owner ON defense_cf (owner)");
      await p.query("CREATE TABLE IF NOT EXISTS defense_checks (" +
        "owner TEXT NOT NULL, source TEXT NOT NULL, target TEXT, expected_code INTEGER, status_code INTEGER, location TEXT, " +
        "ok BOOLEAN, error TEXT, checked_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (owner, source))");
      await p.query("CREATE TABLE IF NOT EXISTS defense_log (" +
        "id TEXT PRIMARY KEY, owner TEXT NOT NULL, action TEXT NOT NULL, detail TEXT, created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP)");
      await p.query("CREATE INDEX IF NOT EXISTS defense_log_owner ON defense_log (owner, created_at)");
      await p.query("CREATE TABLE IF NOT EXISTS defense_canonical (" +
        "owner TEXT NOT NULL, zone_id TEXT NOT NULL, path TEXT NOT NULL, canonical TEXT NOT NULL, updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, " +
        "PRIMARY KEY (owner, zone_id, path))");
      await p.query("CREATE TABLE IF NOT EXISTS defense_canonical_cfg (" +
        "owner TEXT NOT NULL, zone_id TEXT NOT NULL, mode TEXT NOT NULL DEFAULT 'off', keep_query BOOLEAN DEFAULT FALSE, PRIMARY KEY (owner, zone_id))");
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

// ---------- Fallback file ----------
let mem = null;
function fileState() {
  if (!mem) {
    mem = { cf: [], checks: [], log: [], canon: [], canonCfg: [] };
    try { if (fs.existsSync(FILE)) mem = Object.assign(mem, JSON.parse(fs.readFileSync(FILE, "utf8"))); } catch (e) { console.error("defense.json lỗi:", e.message); }
  }
  return mem;
}
function fileSave() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(mem, null, 2)); }
  catch (e) { console.error("defense.json ghi lỗi:", e.message); }
}

function rowCf(r) {
  return {
    id: r.id, owner: r.owner, name: r.name, tokenEnc: r.token_enc, note: r.note || "",
    accounts: parseJson(r.accounts, []), zoneCount: r.zone_count == null ? null : Number(r.zone_count),
    lastOkAt: r.last_ok_at || null, lastError: r.last_error || null, createdAt: r.created_at || null,
  };
}

// ---------- Kết nối Cloudflare ----------
async function listCf(owner) {
  const p = pool();
  if (p) {
    await init();
    const r = await p.query("SELECT * FROM defense_cf WHERE owner = $1 ORDER BY created_at ASC", [owner]);
    return r.rows.map(rowCf);
  }
  return fileState().cf.filter((x) => x.owner === owner).map(rowCf);
}

async function getCf(owner, id) {
  const p = pool();
  if (p) {
    await init();
    const r = await p.query("SELECT * FROM defense_cf WHERE owner = $1 AND id = $2", [owner, id]);
    return r.rows[0] ? rowCf(r.rows[0]) : null;
  }
  const x = fileState().cf.find((c) => c.owner === owner && c.id === id);
  return x ? rowCf(x) : null;
}

async function saveCf(c) {
  const row = {
    id: c.id, owner: c.owner, name: c.name, token_enc: c.tokenEnc, note: c.note || null,
    accounts: JSON.stringify(c.accounts || []), zone_count: c.zoneCount == null ? null : c.zoneCount,
    last_ok_at: c.lastOkAt || null, last_error: c.lastError || null,
  };
  const p = pool();
  if (p) {
    await init();
    await p.query(
      "INSERT INTO defense_cf (id, owner, name, token_enc, note, accounts, zone_count, last_ok_at, last_error) " +
      "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, token_enc = EXCLUDED.token_enc, " +
      "note = EXCLUDED.note, accounts = EXCLUDED.accounts, zone_count = EXCLUDED.zone_count, last_ok_at = EXCLUDED.last_ok_at, last_error = EXCLUDED.last_error",
      [row.id, row.owner, row.name, row.token_enc, row.note, row.accounts, row.zone_count, row.last_ok_at, row.last_error]
    );
    return;
  }
  const s = fileState();
  const i = s.cf.findIndex((x) => x.id === c.id && x.owner === c.owner);
  const full = Object.assign({ created_at: new Date().toISOString() }, i >= 0 ? s.cf[i] : {}, row, { accounts: c.accounts || [] });
  if (i >= 0) s.cf[i] = full; else s.cf.push(full);
  fileSave();
}

async function deleteCf(owner, id) {
  const p = pool();
  if (p) {
    await init();
    const r = await p.query("DELETE FROM defense_cf WHERE owner = $1 AND id = $2", [owner, id]);
    return r.rowCount > 0;
  }
  const s = fileState();
  const n = s.cf.length;
  s.cf = s.cf.filter((x) => !(x.owner === owner && x.id === id));
  fileSave();
  return s.cf.length !== n;
}

async function owners() {
  const p = pool();
  if (p) {
    await init();
    return (await p.query("SELECT DISTINCT owner FROM defense_cf")).rows.map((r) => r.owner);
  }
  return [...new Set(fileState().cf.map((x) => x.owner))];
}

// ---------- Kết quả kiểm tra chuyển hướng ----------
async function saveChecks(owner, rows) {
  const p = pool();
  if (p) {
    await init();
    for (const r of rows) {
      await p.query(
        "INSERT INTO defense_checks (owner, source, target, expected_code, status_code, location, ok, error, checked_at) " +
        "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,CURRENT_TIMESTAMP) ON CONFLICT (owner, source) DO UPDATE SET target = EXCLUDED.target, " +
        "expected_code = EXCLUDED.expected_code, status_code = EXCLUDED.status_code, location = EXCLUDED.location, ok = EXCLUDED.ok, " +
        "error = EXCLUDED.error, checked_at = EXCLUDED.checked_at",
        [owner, r.source, r.target || null, r.expectedCode || null, r.status == null ? null : r.status, r.location || null, !!r.ok, r.error || null]
      );
    }
    return;
  }
  const s = fileState();
  const now = new Date().toISOString();
  for (const r of rows) {
    const row = { owner, source: r.source, target: r.target || null, expected_code: r.expectedCode || null, status_code: r.status == null ? null : r.status, location: r.location || null, ok: !!r.ok, error: r.error || null, checked_at: now };
    const i = s.checks.findIndex((x) => x.owner === owner && x.source === r.source);
    if (i >= 0) s.checks[i] = row; else s.checks.push(row);
  }
  fileSave();
}

async function getChecks(owner) {
  const p = pool();
  let rows;
  if (p) {
    await init();
    rows = (await p.query("SELECT * FROM defense_checks WHERE owner = $1", [owner])).rows;
  } else rows = fileState().checks.filter((x) => x.owner === owner);
  const m = {};
  for (const r of rows) m[r.source] = { status: r.status_code == null ? null : Number(r.status_code), location: r.location, ok: !!r.ok, error: r.error, checkedAt: r.checked_at };
  return m;
}

async function deleteChecks(owner, sources) {
  const p = pool();
  if (p) {
    await init();
    for (const src of sources) await p.query("DELETE FROM defense_checks WHERE owner = $1 AND source = $2", [owner, src]);
    return;
  }
  const s = fileState();
  s.checks = s.checks.filter((x) => !(x.owner === owner && sources.includes(x.source)));
  fileSave();
}

// ---------- Nhật ký ----------
async function log(owner, action, detail) {
  const id = "lg_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const d = detail ? String(detail).slice(0, 2000) : null;
  const p = pool();
  try {
    if (p) {
      await init();
      await p.query("INSERT INTO defense_log (id, owner, action, detail) VALUES ($1,$2,$3,$4)", [id, owner, action, d]);
      return;
    }
    const s = fileState();
    s.log.push({ id, owner, action, detail: d, created_at: new Date().toISOString() });
    if (s.log.length > 5000) s.log = s.log.slice(-5000);
    fileSave();
  } catch (e) { console.error("defense log lỗi:", e.message); }
}

async function getLog(owner, limit = 100) {
  const p = pool();
  if (p) {
    await init();
    return (await p.query("SELECT action, detail, created_at FROM defense_log WHERE owner = $1 ORDER BY created_at DESC LIMIT $2", [owner, limit])).rows;
  }
  return fileState().log.filter((x) => x.owner === owner).slice(-limit).reverse().map(({ action, detail, created_at }) => ({ action, detail, created_at }));
}

// ---------- Canonical qua Worker ----------
async function listCanon(owner, zoneId) {
  const p = pool();
  if (p) {
    await init();
    return (await p.query("SELECT path, canonical, updated_at FROM defense_canonical WHERE owner = $1 AND zone_id = $2 ORDER BY path", [owner, zoneId])).rows;
  }
  return fileState().canon.filter((x) => x.owner === owner && x.zone_id === zoneId).sort((a, b) => a.path.localeCompare(b.path))
    .map(({ path, canonical, updated_at }) => ({ path, canonical, updated_at }));
}
async function countCanon(owner) {
  const p = pool();
  let rows;
  if (p) {
    await init();
    rows = (await p.query("SELECT zone_id, COUNT(*) AS n FROM defense_canonical WHERE owner = $1 GROUP BY zone_id", [owner])).rows;
  } else {
    const m = {};
    fileState().canon.filter((x) => x.owner === owner).forEach((x) => { m[x.zone_id] = (m[x.zone_id] || 0) + 1; });
    rows = Object.entries(m).map(([zone_id, n]) => ({ zone_id, n }));
  }
  return Object.fromEntries(rows.map((r) => [r.zone_id, Number(r.n)]));
}
// Số quy tắc + lần cập nhật gần nhất của từng domain (zone)
async function canonStats(owner) {
  const p = pool();
  let rows;
  if (p) {
    await init();
    rows = (await p.query("SELECT zone_id, COUNT(*) AS n, MAX(updated_at) AS last FROM defense_canonical WHERE owner = $1 GROUP BY zone_id", [owner])).rows;
  } else {
    const m = {};
    fileState().canon.filter((x) => x.owner === owner).forEach((x) => {
      const o = m[x.zone_id] || (m[x.zone_id] = { zone_id: x.zone_id, n: 0, last: null });
      o.n++; if (!o.last || String(x.updated_at) > String(o.last)) o.last = x.updated_at;
    });
    rows = Object.values(m);
  }
  return Object.fromEntries(rows.map((r) => [r.zone_id, { n: Number(r.n), last: r.last || null }]));
}
// items: [{ path, canonical }] — canonical rỗng = xóa quy tắc
async function saveCanon(owner, zoneId, items) {
  const p = pool();
  if (p) {
    await init();
    for (const it of items) {
      if (it.canonical) {
        await p.query("INSERT INTO defense_canonical (owner, zone_id, path, canonical, updated_at) VALUES ($1,$2,$3,$4,CURRENT_TIMESTAMP) " +
          "ON CONFLICT (owner, zone_id, path) DO UPDATE SET canonical = EXCLUDED.canonical, updated_at = EXCLUDED.updated_at", [owner, zoneId, it.path, it.canonical]);
      } else {
        await p.query("DELETE FROM defense_canonical WHERE owner = $1 AND zone_id = $2 AND path = $3", [owner, zoneId, it.path]);
      }
    }
    return;
  }
  const s = fileState();
  for (const it of items) {
    s.canon = s.canon.filter((x) => !(x.owner === owner && x.zone_id === zoneId && x.path === it.path));
    if (it.canonical) s.canon.push({ owner, zone_id: zoneId, path: it.path, canonical: it.canonical, updated_at: new Date().toISOString() });
  }
  fileSave();
}
async function getCanonCfg(owner, zoneId) {
  const p = pool();
  let r;
  if (p) {
    await init();
    r = (await p.query("SELECT mode, keep_query FROM defense_canonical_cfg WHERE owner = $1 AND zone_id = $2", [owner, zoneId])).rows[0];
  } else r = fileState().canonCfg.find((x) => x.owner === owner && x.zone_id === zoneId);
  return { mode: (r && r.mode) || "off", keepQuery: !!(r && r.keep_query) };
}
async function allCanonCfg(owner) {
  const p = pool();
  let rows;
  if (p) {
    await init();
    rows = (await p.query("SELECT zone_id, mode, keep_query FROM defense_canonical_cfg WHERE owner = $1", [owner])).rows;
  } else rows = fileState().canonCfg.filter((x) => x.owner === owner);
  return Object.fromEntries(rows.map((r) => [r.zone_id, { mode: r.mode, keepQuery: !!r.keep_query }]));
}
async function setCanonCfg(owner, zoneId, { mode, keepQuery }) {
  const p = pool();
  if (p) {
    await init();
    await p.query("INSERT INTO defense_canonical_cfg (owner, zone_id, mode, keep_query) VALUES ($1,$2,$3,$4) " +
      "ON CONFLICT (owner, zone_id) DO UPDATE SET mode = EXCLUDED.mode, keep_query = EXCLUDED.keep_query", [owner, zoneId, mode, !!keepQuery]);
    return;
  }
  const s = fileState();
  s.canonCfg = s.canonCfg.filter((x) => !(x.owner === owner && x.zone_id === zoneId));
  s.canonCfg.push({ owner, zone_id: zoneId, mode, keep_query: !!keepQuery });
  fileSave();
}

module.exports = { listCanon, countCanon, canonStats, saveCanon, getCanonCfg, allCanonCfg, setCanonCfg, init, listCf, getCf, saveCf, deleteCf, owners, saveChecks, getChecks, deleteChecks, log, getLog, _reset: () => { mem = null; ready = null; } };
