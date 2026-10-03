// Đăng nhập nhiều người — không dùng thư viện ngoài, chỉ node:crypto.
// - Mật khẩu băm bằng scrypt (salt:hash).
// - Phiên đăng nhập = token ký HMAC-SHA256 đặt trong cookie httpOnly.
// - Danh sách user: seed từ biến môi trường AUTH_USERS (JSON) + thêm lúc chạy
//   lưu vào data/users.json (lưu ý: ổ đĩa DO App Platform là tạm thời,
//   user thêm lúc chạy sẽ mất khi deploy lại; user trong AUTH_USERS thì bền).
//
// Mỗi user có thể có email riêng và (tuỳ chọn) cấu hình SMTP riêng để gửi
// báo cáo BẰNG CHÍNH HÒM THƯ của họ.

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const config = require("../config");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "..", "data");
const FILE = path.join(DATA_DIR, "users.json");
const COOKIE = "rc_token";

let users = []; // { username, name, email, role, passHash, smtp? }

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString("hex");
  const h = crypto.scryptSync(String(pw), salt, 32).toString("hex");
  return "scrypt$" + salt + "$" + h;
}
function verifyPassword(pw, stored) {
  if (!stored) return false;
  const parts = String(stored).split("$");
  if (parts.length !== 3) return false;
  const h = crypto.scryptSync(String(pw), parts[1], 32).toString("hex");
  const a = Buffer.from(h, "hex"), b = Buffer.from(parts[2], "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function normUser(u, fromSeed) {
  const user = {
    username: String(u.username || "").trim().toLowerCase(),
    name: u.name || u.username || "",
    email: (u.email || "").trim(),
    role: u.role === "admin" ? "admin" : "user",
    passHash: u.passHash || "",
    smtp: u.smtp || null,
  };
  // seed cho phép truyền 'password' thô -> băm ngay trong RAM
  if (fromSeed && u.password && !user.passHash) user.passHash = hashPassword(u.password);
  return user;
}

// Phân tích AUTH_USERS. Hỗ trợ 2 kiểu:
//  1) JSON: [{"username":...,"password":...,"name":...,"email":...,"role":...}]
//  2) Kiểu gạch đứng (tránh dấu ngoặc nhọn vì DigitalOcean không cho { } trong value):
//     mỗi user 1 dòng (hoặc ngăn bằng ';'):  username|password|name|email|role
function parseSeedUsers(raw) {
  const s = String(raw || "").trim();
  if (!s) return [];
  if (s[0] === "[" || s[0] === "{") {
    try { const j = JSON.parse(s); return Array.isArray(j) ? j : [j]; }
    catch (e) { console.error("AUTH_USERS JSON lỗi:", e.message); return []; }
  }
  // kiểu gạch đứng
  return s.split(/[\n;]+/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const p = line.split("|").map((x) => x.trim());
    return { username: p[0], password: p[1], name: p[2] || p[0], email: p[3] || "", role: p[4] || "user" };
  }).filter((u) => u.username && u.password);
}

function load() {
  users = [];
  // 1) seed từ env
  parseSeedUsers(config.authUsers).forEach((u) => { if (u && u.username) users.push(normUser(u, true)); });
  // 2) user thêm lúc chạy (ghi đè/khớp theo username)
  try {
    if (fs.existsSync(FILE)) {
      const extra = JSON.parse(fs.readFileSync(FILE, "utf8"));
      if (Array.isArray(extra)) extra.forEach((u) => {
        if (!u || !u.username) return;
        const nu = normUser(u, false);
        const i = users.findIndex((x) => x.username === nu.username);
        if (i >= 0) users[i] = nu; else users.push(nu);
      });
    }
  } catch (e) { console.error("users.json lỗi:", e.message); }
  return users;
}

function saveRuntime() {
  // Chỉ lưu các user KHÔNG có trong seed env (tránh ghi mật khẩu seed ra đĩa).
  let seedNames = [];
  try { seedNames = (JSON.parse(config.authUsers || "[]") || []).map((u) => String(u.username || "").toLowerCase()); } catch (e) {}
  const runtime = users.filter((u) => !seedNames.includes(u.username));
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(runtime, null, 2)); }
  catch (e) { console.error("auth.saveRuntime lỗi:", e.message); }
}

function findUser(username) {
  const u = String(username || "").trim().toLowerCase();
  return users.find((x) => x.username === u) || null;
}

function publicUser(u) {
  if (!u) return null;
  return { username: u.username, name: u.name, email: u.email, role: u.role, hasOwnSmtp: !!(u.smtp && u.smtp.host) };
}

function addOrUpdateUser(data) {
  const nu = normUser(data, false);
  if (!nu.username) return { ok: false, reason: "Thiếu username" };
  if (data.password) nu.passHash = hashPassword(data.password);
  const i = users.findIndex((x) => x.username === nu.username);
  if (i >= 0) {
    // giữ passHash cũ nếu không đổi mật khẩu; giữ smtp cũ nếu không truyền
    if (!nu.passHash) nu.passHash = users[i].passHash;
    if (data.smtp === undefined) nu.smtp = users[i].smtp;
    users[i] = nu;
  } else {
    if (!nu.passHash) return { ok: false, reason: "Thiếu mật khẩu" };
    users.push(nu);
  }
  saveRuntime();
  return { ok: true, user: publicUser(nu) };
}

function removeUser(username) {
  const u = String(username || "").toLowerCase();
  const n = users.length;
  users = users.filter((x) => x.username !== u);
  if (users.length !== n) { saveRuntime(); return true; }
  return false;
}

function setOwnSmtp(username, smtp) {
  const u = findUser(username);
  if (!u) return { ok: false, reason: "Không tìm thấy user" };
  u.smtp = (smtp && smtp.host) ? {
    host: String(smtp.host), port: parseInt(smtp.port || "465", 10),
    secure: String(smtp.secure !== false), user: String(smtp.user || ""),
    pass: String(smtp.pass || ""), from: String(smtp.from || smtp.user || ""),
  } : null;
  saveRuntime();
  return { ok: true, user: publicUser(u) };
}

// ---- Token (HMAC) ----
function b64url(buf) { return Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function signToken(username) {
  if (!config.sessionSecret) return null;
  const payload = b64url(JSON.stringify({ u: username, iat: Date.now() }));
  const sig = b64url(crypto.createHmac("sha256", config.sessionSecret).update(payload).digest());
  return payload + "." + sig;
}
function verifyTokenStr(token) {
  if (!token || !config.sessionSecret) return null;
  const parts = String(token).split(".");
  if (parts.length !== 2) return null;
  const expected = b64url(crypto.createHmac("sha256", config.sessionSecret).update(parts[0]).digest());
  const a = Buffer.from(parts[1]), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(parts[0].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString());
    // hết hạn sau 7 ngày
    if (!data.iat || (Date.now() - data.iat) > 7 * 24 * 3600 * 1000) return null;
    return findUser(data.u);
  } catch (e) { return null; }
}

function parseCookies(req) {
  const out = {};
  const raw = req.headers && req.headers.cookie;
  if (!raw) return out;
  raw.split(";").forEach((p) => {
    const i = p.indexOf("=");
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}

// Bật đăng nhập khi đã có SESSION_SECRET và ít nhất 1 user.
function authEnabled() { return !!(config.sessionSecret && users.length); }

const EXEMPT = ["/health", "/auth/login", "/auth/logout", "/telegram/webhook"];
function middleware(req, res, next) {
  if (!authEnabled()) return next(); // chưa cấu hình -> mở (tương thích ngược)
  if (EXEMPT.includes(req.path)) return next();
  const token = parseCookies(req)[COOKIE];
  const user = verifyTokenStr(token);
  if (!user) return res.status(401).json({ error: "Chưa đăng nhập", needLogin: true });
  req.user = user;
  next();
}

function requireAdmin(req, res, next) {
  if (!authEnabled()) return next();
  if (!req.user || req.user.role !== "admin") return res.status(403).json({ error: "Chỉ quản trị viên" });
  next();
}

module.exports = {
  COOKIE, load, authEnabled, middleware, requireAdmin,
  findUser, verifyPassword, signToken, verifyTokenStr, publicUser,
  addOrUpdateUser, removeUser, setOwnSmtp,
  listUsers: () => users.map(publicUser),
  parseCookies,
};
