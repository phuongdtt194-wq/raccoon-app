// Lưu cấu hình module "Chống DDoS" theo từng domain — MỌI truy vấn đều lọc theo owner (tài khoản Raccoon).
// Có DATABASE_URL → Postgres (dùng chung pool của Raccoon). Không có → file JSON trong DATA_DIR.
const fs = require("fs");
const path = require("path");

let dbMod = null;
try { dbMod = require("../db"); } catch (e) { /* chạy độc lập khi test */ }

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "..", "..", "data");
const FILE = path.join(DATA_DIR, "defense-shield.json");

function pool() { return dbMod && dbMod.getPool ? dbMod.getPool() : null; }
const parseJson = (v, d) => (v == null ? d : typeof v === "string" ? JSON.parse(v) : v);

let ready = null;
async function init() {
  const p = pool();
  if (!p) return;
  if (!ready) {
    ready = (async () => {
      // cfg: { keys: ["bots","login",...], loginPaths: ["/voday"] } — bộ rule đã áp cho domain
      // prev_level: mức Security Level trước khi bật Under Attack Mode (để tắt thì trả về đúng mức cũ)
      await p.query("CREATE TABLE IF NOT EXISTS defense_shield (" +
        "owner TEXT NOT NULL, zone_id TEXT NOT NULL, zone_name TEXT, cfg JSONB, prev_level TEXT, " +
        "updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (owner, zone_id))");
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

let mem = null;
function fileState() {
  if (!mem) {
    mem = { shield: [] };
    try { if (fs.existsSync(FILE)) mem = Object.assign(mem, JSON.parse(fs.readFileSync(FILE, "utf8"))); } catch (e) { console.error("defense-shield.json lỗi:", e.message); }
  }
  return mem;
}
function fileSave() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(mem, null, 2)); }
  catch (e) { console.error("defense-shield.json ghi lỗi:", e.message); }
}

const row = (r) => ({
  zoneId: r.zone_id, zoneName: r.zone_name || "", cfg: parseJson(r.cfg, null), prevLevel: r.prev_level || null, updatedAt: r.updated_at || null,
});

// Cấu hình của mọi domain thuộc owner → { zoneId: {...} }
async function all(owner) {
  const p = pool();
  let rows;
  if (p) {
    await init();
    rows = (await p.query("SELECT * FROM defense_shield WHERE owner = $1", [owner])).rows;
  } else {
    rows = fileState().shield.filter((x) => x.owner === owner);
  }
  const out = {};
  for (const r of rows) out[r.zone_id] = row(r);
  return out;
}

async function get(owner, zoneId) {
  const p = pool();
  if (p) {
    await init();
    const r = await p.query("SELECT * FROM defense_shield WHERE owner = $1 AND zone_id = $2", [owner, zoneId]);
    return r.rows[0] ? row(r.rows[0]) : null;
  }
  const x = fileState().shield.find((s) => s.owner === owner && s.zone_id === zoneId);
  return x ? row(x) : null;
}

// patch: { zoneName?, cfg?, prevLevel? } — chỉ ghi các trường có trong patch (undefined = giữ nguyên)
async function save(owner, zoneId, patch) {
  const cur = (await get(owner, zoneId)) || { zoneName: "", cfg: null, prevLevel: null };
  const next = {
    zoneName: patch.zoneName !== undefined ? patch.zoneName : cur.zoneName,
    cfg: patch.cfg !== undefined ? patch.cfg : cur.cfg,
    prevLevel: patch.prevLevel !== undefined ? patch.prevLevel : cur.prevLevel,
  };
  const p = pool();
  if (p) {
    await init();
    await p.query(
      "INSERT INTO defense_shield (owner, zone_id, zone_name, cfg, prev_level, updated_at) VALUES ($1,$2,$3,$4,$5,CURRENT_TIMESTAMP) " +
      "ON CONFLICT (owner, zone_id) DO UPDATE SET zone_name = EXCLUDED.zone_name, cfg = EXCLUDED.cfg, prev_level = EXCLUDED.prev_level, updated_at = CURRENT_TIMESTAMP",
      [owner, zoneId, next.zoneName || null, next.cfg == null ? null : JSON.stringify(next.cfg), next.prevLevel || null]
    );
    return next;
  }
  const s = fileState();
  s.shield = s.shield.filter((x) => !(x.owner === owner && x.zone_id === zoneId));
  s.shield.push({ owner, zone_id: zoneId, zone_name: next.zoneName || null, cfg: next.cfg, prev_level: next.prevLevel || null, updated_at: new Date().toISOString() });
  fileSave();
  return next;
}

module.exports = { init, all, get, save, _reset: () => { mem = null; ready = null; } };
