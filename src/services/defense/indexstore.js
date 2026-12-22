// Lưu trữ module Ép index: API key SpeedyIndex (đã mã hoá) + các lần gửi. Mọi truy vấn lọc theo owner.
// Có DATABASE_URL → Postgres. Không có → file JSON trong DATA_DIR.
const fs = require("fs");
const path = require("path");
let dbMod = null;
try { dbMod = require("../db"); } catch (e) { /* chạy độc lập khi test */ }
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "..", "..", "data");
const FILE = path.join(DATA_DIR, "defense-index.json");
const pool = () => (dbMod && dbMod.getPool ? dbMod.getPool() : null);
const js = (v) => (typeof v === "string" ? JSON.parse(v) : v);

let ready = null;
function init() {
  const p = pool();
  if (!p) return Promise.resolve();
  if (!ready) {
    ready = (async () => {
      await p.query("CREATE TABLE IF NOT EXISTS defense_index_cfg (owner TEXT PRIMARY KEY, key_enc TEXT, info JSONB, updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP)");
      await p.query("CREATE TABLE IF NOT EXISTS defense_index_tasks (id TEXT PRIMARY KEY, owner TEXT NOT NULL, status TEXT NOT NULL, due_at TIMESTAMPTZ, data JSONB NOT NULL, created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP)");
      await p.query("CREATE INDEX IF NOT EXISTS defense_index_tasks_owner ON defense_index_tasks (owner, created_at)");
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}
let mem = null;
function fst() {
  if (!mem) {
    mem = { cfg: {}, tasks: [] };
    try { if (fs.existsSync(FILE)) mem = Object.assign(mem, JSON.parse(fs.readFileSync(FILE, "utf8"))); } catch (e) { console.error("defense-index.json lỗi:", e.message); }
  }
  return mem;
}
function save() { try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(mem)); } catch (e) { console.error("defense-index.json ghi lỗi:", e.message); } }

async function getCfg(owner) {
  const p = pool();
  if (!p) return fst().cfg[owner] || null;
  await init();
  const r = (await p.query("SELECT * FROM defense_index_cfg WHERE owner = $1", [owner])).rows[0];
  return r ? { keyEnc: r.key_enc, info: js(r.info) || {} } : null;
}
async function setCfg(owner, c) {
  const p = pool();
  if (!p) { fst().cfg[owner] = c; save(); return; }
  await init();
  await p.query("INSERT INTO defense_index_cfg (owner, key_enc, info, updated_at) VALUES ($1,$2,$3,CURRENT_TIMESTAMP) ON CONFLICT (owner) DO UPDATE SET key_enc = EXCLUDED.key_enc, info = EXCLUDED.info, updated_at = CURRENT_TIMESTAMP",
    [owner, c.keyEnc || null, JSON.stringify(c.info || {})]);
}
async function saveTask(t) {
  const p = pool();
  if (!p) { const s = fst(), i = s.tasks.findIndex((x) => x.id === t.id), c = JSON.parse(JSON.stringify(t)); if (i >= 0) s.tasks[i] = c; else s.tasks.push(c); save(); return; }
  await init();
  await p.query("INSERT INTO defense_index_tasks (id, owner, status, due_at, data, created_at) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, due_at = EXCLUDED.due_at, data = EXCLUDED.data",
    [t.id, t.owner, t.status, t.dueAt || null, JSON.stringify(t), t.at]);
}
async function listTasks(owner, limit = 200) {
  const p = pool();
  if (!p) return fst().tasks.filter((t) => t.owner === owner).slice(-limit).reverse();
  await init();
  return (await p.query("SELECT data FROM defense_index_tasks WHERE owner = $1 ORDER BY created_at DESC LIMIT $2", [owner, limit])).rows.map((r) => js(r.data));
}
async function since(owner, iso) {
  const p = pool();
  if (!p) return fst().tasks.filter((t) => t.owner === owner && t.at > iso);
  await init();
  return (await p.query("SELECT data FROM defense_index_tasks WHERE owner = $1 AND created_at > $2", [owner, iso])).rows.map((r) => js(r.data));
}
async function getTask(owner, id) {
  const p = pool();
  if (!p) return fst().tasks.find((t) => t.owner === owner && t.id === id) || null;
  await init();
  const r = (await p.query("SELECT data FROM defense_index_tasks WHERE owner = $1 AND id = $2", [owner, id])).rows[0];
  return r ? js(r.data) : null;
}
// Lấy các lần gửi tới hạn và dời hạn 30 phút ngay trong cùng câu lệnh → hai máy chủ không cùng xử lý một lần gửi
async function claimDue() {
  const p = pool(), next = new Date(Date.now() + 30 * 60e3).toISOString(), nowIso = new Date().toISOString();
  if (!p) return fst().tasks.filter((t) => t.dueAt && t.dueAt <= nowIso).map((t) => { t.dueAt = next; return JSON.parse(JSON.stringify(t)); });
  await init();
  return (await p.query("UPDATE defense_index_tasks SET due_at = $1 WHERE due_at IS NOT NULL AND due_at <= $2 RETURNING data", [next, nowIso])).rows.map((r) => js(r.data));
}
module.exports = { getCfg, setCfg, saveTask, listTasks, since, getTask, claimDue };
