// Lưu trữ module Clone & 301: token DigitalOcean (đã mã hoá) + các lượt chạy. Mọi truy vấn lọc theo owner.
// Có DATABASE_URL → Postgres. Không có → file JSON trong DATA_DIR.
const fs = require("fs");
const path = require("path");
let dbMod = null;
try { dbMod = require("../db"); } catch (e) { /* chạy độc lập khi test */ }
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "..", "..", "data");
const FILE = path.join(DATA_DIR, "defense-clone.json");
const pool = () => (dbMod && dbMod.getPool ? dbMod.getPool() : null);
const js = (v) => (typeof v === "string" ? JSON.parse(v) : v);

let ready = null;
function init() {
  const p = pool();
  if (!p) return Promise.resolve();
  if (!ready) {
    ready = (async () => {
      await p.query("CREATE TABLE IF NOT EXISTS defense_do (owner TEXT PRIMARY KEY, token_enc TEXT, email TEXT, info JSONB, updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP)");
      await p.query("CREATE TABLE IF NOT EXISTS defense_clone_jobs (id TEXT PRIMARY KEY, owner TEXT NOT NULL, status TEXT NOT NULL, data JSONB NOT NULL, " +
        "beat TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP)");
      await p.query("CREATE INDEX IF NOT EXISTS defense_clone_jobs_owner ON defense_clone_jobs (owner, created_at)");
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

let mem = null;
function fst() {
  if (!mem) {
    mem = { cfg: {}, jobs: [] };
    try { if (fs.existsSync(FILE)) mem = Object.assign(mem, JSON.parse(fs.readFileSync(FILE, "utf8"))); } catch (e) { console.error("defense-clone.json lỗi:", e.message); }
  }
  return mem;
}
function save() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(mem)); } catch (e) { console.error("defense-clone.json ghi lỗi:", e.message); }
}

async function getCfg(owner) {
  const p = pool();
  if (!p) return fst().cfg[owner] || null;
  await init();
  const r = (await p.query("SELECT * FROM defense_do WHERE owner = $1", [owner])).rows[0];
  return r ? { tokenEnc: r.token_enc, email: r.email || "", info: js(r.info) || {} } : null;
}
async function setCfg(owner, c) {
  const p = pool();
  if (!p) { fst().cfg[owner] = c; save(); return; }
  await init();
  await p.query("INSERT INTO defense_do (owner, token_enc, email, info, updated_at) VALUES ($1,$2,$3,$4,CURRENT_TIMESTAMP) ON CONFLICT (owner) DO UPDATE SET " +
    "token_enc = EXCLUDED.token_enc, email = EXCLUDED.email, info = EXCLUDED.info, updated_at = CURRENT_TIMESTAMP", [owner, c.tokenEnc || null, c.email || null, JSON.stringify(c.info || {})]);
}

// Mỗi lần lưu cũng là một "nhịp tim": lượt chạy không có nhịp quá 3 phút được coi là bị ngắt (máy chủ khởi động lại)
async function saveJob(j) {
  const p = pool();
  if (!p) {
    const s = fst(); const i = s.jobs.findIndex((x) => x.id === j.id);
    const row = { id: j.id, owner: j.owner, status: j.status, data: JSON.parse(JSON.stringify(j)), beat: Date.now() };
    if (i >= 0) s.jobs[i] = row; else s.jobs.push(row);
    if (s.jobs.length > 300) s.jobs = s.jobs.slice(-300);
    save(); return;
  }
  await init();
  await p.query("INSERT INTO defense_clone_jobs (id, owner, status, data) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, data = EXCLUDED.data, beat = CURRENT_TIMESTAMP",
    [j.id, j.owner, j.status, JSON.stringify(j)]);
}
async function getJob(owner, id) {
  const p = pool();
  if (!p) { const x = fst().jobs.find((t) => t.owner === owner && t.id === id); return x ? x.data : null; }
  await init();
  const r = (await p.query("SELECT data FROM defense_clone_jobs WHERE owner = $1 AND id = $2", [owner, id])).rows[0];
  return r ? js(r.data) : null;
}
async function listJobs(owner, limit = 20) {
  const p = pool();
  if (!p) return fst().jobs.filter((t) => t.owner === owner).slice(-limit).reverse().map((t) => t.data);
  await init();
  return (await p.query("SELECT data FROM defense_clone_jobs WHERE owner = $1 ORDER BY created_at DESC LIMIT $2", [owner, limit])).rows.map((r) => js(r.data));
}
// Nhận lại các lượt bị ngắt. UPDATE … RETURNING nên hai máy chủ chạy song song không cùng nhận một lượt.
async function adopt() {
  const p = pool();
  if (!p) return fst().jobs.filter((t) => t.status === "running" && Date.now() - t.beat > 180e3).map((t) => { t.beat = Date.now(); return t.data; });
  await init();
  return (await p.query("UPDATE defense_clone_jobs SET beat = CURRENT_TIMESTAMP WHERE status = 'running' AND beat < CURRENT_TIMESTAMP - INTERVAL '3 minutes' RETURNING data")).rows.map((r) => js(r.data));
}

module.exports = { getCfg, setCfg, saveJob, getJob, listJobs, adopt };
