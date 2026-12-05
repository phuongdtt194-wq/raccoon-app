// Lưu tài khoản người dùng vào Postgres (Neon) — bền vững qua các lần deploy.
// Nếu không có DATABASE_URL thì các hàm trả rỗng (auth.js sẽ tự dùng file/env).

const config = require("../config");

let pool = null;
let Pool = null;
function getPool() {
  if (!config.databaseUrl) return null;
  if (!pool) {
    try { Pool = Pool || require("pg").Pool; }
    catch (e) { console.error("Thiếu thư viện 'pg' — chạy npm install:", e.message); return null; }
    pool = new Pool({
      // Bỏ "sslmode" trong URL (DigitalOcean thêm sslmode=require, pg sẽ hiểu là bắt kiểm tra chứng chỉ và lỗi self-signed).
      // Vẫn dùng SSL theo tuỳ chọn ssl bên dưới.
      connectionString: String(config.databaseUrl).replace(/([?&])sslmode=[^&]*&?/i, "$1").replace(/[?&]$/, ""),
      ssl: { rejectUnauthorized: false }, // Neon yêu cầu SSL
      max: 3,
    });
    pool.on("error", (e) => console.error("PG pool error:", e.message));
  }
  return pool;
}

async function init() {
  const p = getPool();
  if (!p) return false;
  await p.query(
    "CREATE TABLE IF NOT EXISTS users (" +
    "username TEXT PRIMARY KEY, name TEXT, email TEXT, role TEXT DEFAULT 'user', " +
    "pass_hash TEXT NOT NULL, smtp JSONB, created_at TIMESTAMPTZ DEFAULT now())"
  );
  return true;
}

function rowToUser(r) {
  return { username: r.username, name: r.name, email: r.email, role: r.role, passHash: r.pass_hash, smtp: r.smtp || null };
}

async function allUsers() {
  const p = getPool();
  if (!p) return [];
  const r = await p.query("SELECT username,name,email,role,pass_hash,smtp FROM users ORDER BY created_at ASC");
  return r.rows.map(rowToUser);
}

async function existsUser(username) {
  const p = getPool();
  if (!p) return false;
  const r = await p.query("SELECT 1 FROM users WHERE username=$1", [String(username).toLowerCase()]);
  return r.rowCount > 0;
}

// Thêm mới hoặc cập nhật (giữ pass_hash cũ nếu truyền rỗng)
async function upsertUser(u) {
  const p = getPool();
  if (!p) return;
  await p.query(
    "INSERT INTO users (username,name,email,role,pass_hash,smtp) VALUES ($1,$2,$3,$4,$5,$6::jsonb) " +
    "ON CONFLICT (username) DO UPDATE SET name=EXCLUDED.name, email=EXCLUDED.email, role=EXCLUDED.role, " +
    "pass_hash=COALESCE(NULLIF(EXCLUDED.pass_hash,''), users.pass_hash), " +
    "smtp=EXCLUDED.smtp",
    [String(u.username).toLowerCase(), u.name || "", u.email || "", u.role || "user", u.passHash || "", JSON.stringify(u.smtp || null)]
  );
}

async function updateSmtp(username, smtp) {
  const p = getPool();
  if (!p) return;
  await p.query("UPDATE users SET smtp=$2::jsonb WHERE username=$1", [String(username).toLowerCase(), JSON.stringify(smtp || null)]);
}

async function deleteUser(username) {
  const p = getPool();
  if (!p) return false;
  const r = await p.query("DELETE FROM users WHERE username=$1", [String(username).toLowerCase()]);
  return r.rowCount > 0;
}

/* ===================== CHIẾN DỊCH GIÁM SÁT ===================== */
// Lưu nguyên object chiến dịch dưới dạng JSONB (linh hoạt khi schema thay đổi).

async function initCampaigns() {
  const p = getPool();
  if (!p) return false;
  await p.query(
    "CREATE TABLE IF NOT EXISTS campaigns (" +
    "id TEXT PRIMARY KEY, data JSONB NOT NULL, updated_at TIMESTAMPTZ DEFAULT now())"
  );
  return true;
}

async function allCampaigns() {
  const p = getPool();
  if (!p) return [];
  // Sắp xếp theo thời điểm tạo (mới nhất trước) để khớp giao diện.
  const r = await p.query("SELECT data FROM campaigns ORDER BY (data->>'createdAt') DESC NULLS LAST");
  return r.rows.map((x) => x.data);
}

async function upsertCampaign(c) {
  const p = getPool();
  if (!p) return;
  await p.query(
    "INSERT INTO campaigns (id,data,updated_at) VALUES ($1,$2::jsonb,now()) " +
    "ON CONFLICT (id) DO UPDATE SET data=EXCLUDED.data, updated_at=now()",
    [c.id, JSON.stringify(c)]
  );
}

async function deleteCampaign(id) {
  const p = getPool();
  if (!p) return false;
  const r = await p.query("DELETE FROM campaigns WHERE id=$1", [id]);
  return r.rowCount > 0;
}

/* ===================== HỘP THƯ GỬI BÁO CÁO (MAIL POOL) ===================== */
// Mỗi hộp thư là một object JSONB: email, SMTP, proxy riêng, kênh phụ trách, quota/ngày.

async function initMailboxes() {
  const p = getPool();
  if (!p) return false;
  await p.query(
    "CREATE TABLE IF NOT EXISTS mailboxes (" +
    "id TEXT PRIMARY KEY, data JSONB NOT NULL, updated_at TIMESTAMPTZ DEFAULT now())"
  );
  return true;
}

async function allMailboxes() {
  const p = getPool();
  if (!p) return [];
  const r = await p.query("SELECT data FROM mailboxes ORDER BY updated_at ASC");
  return r.rows.map((x) => x.data);
}

async function upsertMailbox(m) {
  const p = getPool();
  if (!p) return;
  await p.query(
    "INSERT INTO mailboxes (id,data,updated_at) VALUES ($1,$2::jsonb,now()) " +
    "ON CONFLICT (id) DO UPDATE SET data=EXCLUDED.data, updated_at=now()",
    [m.id, JSON.stringify(m)]
  );
}

async function deleteMailbox(id) {
  const p = getPool();
  if (!p) return false;
  const r = await p.query("DELETE FROM mailboxes WHERE id=$1", [id]);
  return r.rowCount > 0;
}

module.exports = {
  init, allUsers, existsUser, upsertUser, updateSmtp, deleteUser, getPool,
  initCampaigns, allCampaigns, upsertCampaign, deleteCampaign,
  initMailboxes, allMailboxes, upsertMailbox, deleteMailbox,
};
