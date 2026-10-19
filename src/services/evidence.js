// Lưu ẢNH BẰNG CHỨNG người dùng tải lên / dán (Ctrl+V) và phục vụ qua link công khai /e/<id>.
// Lưu trong Postgres (bền qua các lần deploy — ổ đĩa App Platform bị xoá mỗi lần deploy).
// Không có DATABASE_URL thì giữ tạm trong RAM (mất khi khởi động lại).
const crypto = require("crypto");
const { getPool } = require("./db");

const MAX_BYTES = 6 * 1024 * 1024;
const ALLOWED = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
const mem = new Map();
let ready = null;

async function ensureTable() {
  const p = getPool();
  if (!p) return null;
  if (!ready) {
    ready = p.query(
      "CREATE TABLE IF NOT EXISTS evidence_files (" +
      "id TEXT PRIMARY KEY, mime TEXT NOT NULL, data BYTEA NOT NULL, domain TEXT, owner TEXT, created_at TIMESTAMPTZ DEFAULT now())"
    ).catch((e) => { ready = null; throw e; });
  }
  await ready;
  return p;
}

// dataUrl: "data:image/png;base64,...."
async function saveImage({ dataUrl, domain, owner }) {
  const m = /^data:(image\/[a-z+]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(dataUrl || ""));
  if (!m) return { ok: false, reason: "File không phải ảnh hợp lệ" };
  const mime = m[1].toLowerCase();
  if (!ALLOWED[mime]) return { ok: false, reason: "Chỉ nhận ảnh PNG, JPG, WEBP, GIF" };
  const buf = Buffer.from(m[2], "base64");
  if (!buf.length) return { ok: false, reason: "Ảnh rỗng" };
  if (buf.length > MAX_BYTES) return { ok: false, reason: "Ảnh quá lớn (tối đa 6MB)" };
  const id = crypto.randomBytes(12).toString("hex") + "." + ALLOWED[mime];
  const p = await ensureTable().catch(() => null);
  if (p) {
    await p.query("INSERT INTO evidence_files (id,mime,data,domain,owner) VALUES ($1,$2,$3,$4,$5)",
      [id, mime, buf, domain || null, owner || null]);
  } else {
    mem.set(id, { mime, data: buf });
  }
  return { ok: true, id: id, bytes: buf.length, persisted: !!p };
}

async function getImage(id) {
  if (!/^[a-f0-9]{24}\.(png|jpg|webp|gif)$/.test(String(id || ""))) return null;
  if (mem.has(id)) return mem.get(id);
  const p = await ensureTable().catch(() => null);
  if (!p) return null;
  const r = await p.query("SELECT mime, data FROM evidence_files WHERE id=$1", [id]);
  return r.rowCount ? { mime: r.rows[0].mime, data: r.rows[0].data } : null;
}

module.exports = { saveImage, getImage };
