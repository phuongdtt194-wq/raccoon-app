// Quên mật khẩu: gửi link đặt lại qua email (hạn 30 phút, dùng 1 lần).
// Chỉ lưu MÃ BĂM của token; token thật chỉ nằm trong email gửi cho chủ tài khoản.
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const config = require("../config");
const auth = require("./auth");

let db = null;
try { db = require("./db"); } catch (e) { /* chạy độc lập khi test */ }

const TTL_MIN = parseInt(process.env.RESET_TOKEN_MINUTES || "30", 10);
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
const pool = () => (db && db.getPool ? db.getPool() : null);

// ---------- Lưu token ----------
const mem = new Map(); // fallback khi không có Postgres: hash -> { username, expires, used }
let ready = null;
async function init() {
  const p = pool();
  if (!p) return null;
  if (!ready) {
    ready = p.query(
      "CREATE TABLE IF NOT EXISTS password_resets (" +
      "token_hash TEXT PRIMARY KEY, username TEXT NOT NULL, expires_at TIMESTAMPTZ NOT NULL, used_at TIMESTAMPTZ, " +
      "created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP)"
    ).catch((e) => { ready = null; throw e; });
  }
  await ready;
  return p;
}

async function saveToken(hash, username, expires) {
  const p = await init();
  if (p) {
    // mỗi tài khoản chỉ còn hiệu lực link mới nhất
    await p.query("DELETE FROM password_resets WHERE username = $1 OR expires_at < CURRENT_TIMESTAMP", [username]);
    await p.query("INSERT INTO password_resets (token_hash, username, expires_at) VALUES ($1, $2, $3)", [hash, username, expires.toISOString()]);
    return;
  }
  for (const [k, v] of mem) if (v.username === username || v.expires < Date.now()) mem.delete(k);
  mem.set(hash, { username, expires: expires.getTime(), used: false });
}

// Lấy và "đốt" token trong 1 bước (chỉ dùng được 1 lần)
async function consumeToken(hash) {
  const p = await init();
  if (p) {
    const r = await p.query(
      "UPDATE password_resets SET used_at = CURRENT_TIMESTAMP WHERE token_hash = $1 AND used_at IS NULL AND expires_at > CURRENT_TIMESTAMP RETURNING username",
      [hash]
    );
    return r.rows[0] ? r.rows[0].username : null;
  }
  const v = mem.get(hash);
  if (!v || v.used || v.expires < Date.now()) return null;
  v.used = true;
  return v.username;
}

async function peekToken(hash) {
  const p = await init();
  if (p) {
    const r = await p.query("SELECT username FROM password_resets WHERE token_hash = $1 AND used_at IS NULL AND expires_at > CURRENT_TIMESTAMP", [hash]);
    return r.rows[0] ? r.rows[0].username : null;
  }
  const v = mem.get(hash);
  return v && !v.used && v.expires > Date.now() ? v.username : null;
}

// ---------- Chống lạm dụng ----------
const hits = new Map();
function limited(key, max, windowMs) {
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= max) { hits.set(key, list); return true; }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < 3600e3)) hits.delete(k);
  return false;
}

// ---------- Tìm tài khoản theo email ----------
function findByEmail(email) {
  const e = String(email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return null;
  const pub = auth.listUsers().find((u) => String(u.username).toLowerCase() === e || String(u.email || "").toLowerCase() === e);
  return pub ? auth.findUser(pub.username) : null;
}

// ---------- Email ----------
let transporter = null;
function transport() {
  if (!config.has || !config.has.smtp) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host, port: config.smtp.port, secure: config.smtp.secure,
      auth: { user: config.smtp.user, pass: config.smtp.pass },
    });
  }
  return transporter;
}

function mailBody(lang, name, link) {
  if (lang === "en") {
    return {
      subject: "Reset your Raccoon password",
      text: `Hi ${name || ""},\n\nWe received a request to reset the password of your Raccoon account.\nOpen this link to set a new password (valid for ${TTL_MIN} minutes, single use):\n\n${link}\n\nIf you did not request this, ignore this email — your password stays the same.\n\n— Raccoon`,
    };
  }
  return {
    subject: "Đặt lại mật khẩu Raccoon",
    text: `Chào ${name || "bạn"},\n\nRaccoon vừa nhận yêu cầu đặt lại mật khẩu cho tài khoản của bạn.\nMở link dưới đây để đặt mật khẩu mới (hiệu lực ${TTL_MIN} phút, dùng được 1 lần):\n\n${link}\n\nNếu bạn không yêu cầu, hãy bỏ qua email này — mật khẩu của bạn vẫn giữ nguyên.\n\n— Raccoon`,
  };
}

// ---------- Nghiệp vụ ----------
const MSG = {
  sent: { vi: "Nếu email này có tài khoản Raccoon, chúng tôi đã gửi link đặt lại mật khẩu. Kiểm tra hộp thư (cả mục Spam).", en: "If this email has a Raccoon account, we've sent a password reset link. Check your inbox (and Spam)." },
  tooMany: { vi: "Bạn thử quá nhiều lần. Vui lòng đợi 15 phút.", en: "Too many attempts. Please wait 15 minutes." },
  noSmtp: { vi: "Hệ thống chưa cấu hình gửi email. Vui lòng liên hệ quản trị viên.", en: "Email sending is not configured. Please contact the administrator." },
  badEmail: { vi: "Email không hợp lệ", en: "Invalid email" },
  badToken: { vi: "Link đặt lại đã hết hạn hoặc đã được dùng. Hãy yêu cầu link mới.", en: "This reset link has expired or was already used. Please request a new one." },
  shortPw: { vi: "Mật khẩu tối thiểu 8 ký tự", en: "Password must be at least 8 characters" },
  done: { vi: "Đã đặt mật khẩu mới. Hãy đăng nhập lại.", en: "Your password has been reset. Please log in." },
};

async function requestReset({ email, lang, ip, baseUrl }) {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email || "").trim())) return { ok: false, status: 400, msg: MSG.badEmail };
  const e = String(email).trim().toLowerCase();
  if (limited("ip:" + ip, 5, 15 * 60e3) || limited("em:" + e, 3, 60 * 60e3)) return { ok: false, status: 429, msg: MSG.tooMany };
  const t = transport();
  if (!t) return { ok: false, status: 503, msg: MSG.noSmtp };
  const user = findByEmail(e);
  // Luôn trả cùng một câu → không lộ email nào có tài khoản
  if (!user) return { ok: true, msg: MSG.sent };
  const to = /@/.test(user.email || "") ? user.email : user.username;
  if (!/@/.test(to)) return { ok: true, msg: MSG.sent };
  const token = crypto.randomBytes(32).toString("hex");
  await saveToken(sha(token), user.username, new Date(Date.now() + TTL_MIN * 60e3));
  const link = `${baseUrl}/?reset=${token}`;
  const body = mailBody(lang, user.name, link);
  try {
    await t.sendMail({ from: config.smtp.from, to, subject: body.subject, text: body.text });
  } catch (err) {
    console.error("recover: gửi email lỗi:", err.message);
  }
  return { ok: true, msg: MSG.sent };
}

async function checkToken(token) {
  if (!/^[a-f0-9]{64}$/.test(String(token || ""))) return false;
  return !!(await peekToken(sha(token)));
}

async function resetPassword({ token, password, ip }) {
  if (limited("rs:" + ip, 10, 15 * 60e3)) return { ok: false, status: 429, msg: MSG.tooMany };
  if (String(password || "").length < 8) return { ok: false, status: 400, msg: MSG.shortPw };
  if (!/^[a-f0-9]{64}$/.test(String(token || ""))) return { ok: false, status: 400, msg: MSG.badToken };
  const username = await consumeToken(sha(token));
  if (!username) return { ok: false, status: 400, msg: MSG.badToken };
  const u = auth.findUser(username);
  if (!u) return { ok: false, status: 400, msg: MSG.badToken };
  // Dùng đúng hàm của Raccoon: giữ nguyên tên, email, quyền, SMTP riêng — chỉ đổi mật khẩu
  const r = await auth.addOrUpdateUser({ username: u.username, name: u.name, email: u.email, role: u.role, password: String(password) });
  if (!r || !r.ok) return { ok: false, status: 500, msg: { vi: "Không lưu được mật khẩu mới", en: "Could not save the new password" } };
  console.log("recover: đã đặt lại mật khẩu cho", u.username);
  return { ok: true, msg: MSG.done, username: u.username };
}

module.exports = { requestReset, checkToken, resetPassword, _limited: limited };
