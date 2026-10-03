// Nhật ký báo cáo đã gửi — CHỐNG GỬI TRÙNG cùng một domain tới cùng một hòm abuse
// trong khoảng thời gian chờ (mặc định 7 ngày). Gửi lặp dễ bị coi là spam và làm
// hỏng uy tín email người gửi.
// Lưu trong Postgres (bảng report_log) nếu có DATABASE_URL, không thì giữ trong bộ nhớ.

const db = require("./db");

const COOLDOWN_DAYS = Number(process.env.REPORT_COOLDOWN_DAYS || 7);
const mem = new Map(); // key -> ms
let ready = false;

function key(domain, to) { return String(domain || "").toLowerCase() + "|" + String(to || "").toLowerCase(); }

async function init() {
  if (ready) return;
  ready = true;
  const p = db.getPool && db.getPool();
  if (!p) return;
  try {
    await p.query("CREATE TABLE IF NOT EXISTS report_log (k TEXT PRIMARY KEY, sent_at TIMESTAMPTZ NOT NULL DEFAULT now())");
  } catch (e) { console.error("report_log init:", e.message); }
}

// Đã gửi gần đây chưa? Trả về Date lần gửi gần nhất nếu còn trong thời gian chờ, ngược lại null.
async function recentlySent(domain, to) {
  await init();
  const k = key(domain, to);
  const limit = Date.now() - COOLDOWN_DAYS * 86400000;
  const m = mem.get(k);
  if (m && m > limit) return new Date(m);
  const p = db.getPool && db.getPool();
  if (!p) return null;
  try {
    const r = await p.query("SELECT sent_at FROM report_log WHERE k=$1", [k]);
    if (r.rows[0]) {
      const t = new Date(r.rows[0].sent_at).getTime();
      mem.set(k, t);
      if (t > limit) return new Date(t);
    }
  } catch (e) {}
  return null;
}

async function markSent(domain, to) {
  await init();
  const k = key(domain, to);
  mem.set(k, Date.now());
  const p = db.getPool && db.getPool();
  if (!p) return;
  try {
    await p.query("INSERT INTO report_log (k, sent_at) VALUES ($1, now()) ON CONFLICT (k) DO UPDATE SET sent_at=now()", [k]);
  } catch (e) {}
}

module.exports = { recentlySent, markSent, COOLDOWN_DAYS };
