// Đăng nhập + ĐĂNG KÝ nhiều người.
// - Mật khẩu băm scrypt; phiên = token ký HMAC trong cookie httpOnly.
// - Nguồn lưu tài khoản: Postgres (Neon) nếu có DATABASE_URL (bền, dùng cho tự đăng ký);
//   nếu không có DB thì dùng seed env AUTH_USERS + file data/users.json (tạm).
// - Bộ nhớ đệm (cache) `users` để middleware kiểm tra token đồng bộ; nguồn thật là DB.

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const config = require("../config");
const db = require("./db");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "..", "data");
const FILE = path.join(DATA_DIR, "users.json");
const COOKIE = "rc_token";

let users = []; // cache: { username, name, email, role, passHash, smtp? }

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
  if (fromSeed && u.password && !user.passHash) user.passHash = hashPassword(u.password);
  return user;
}

// Seed: JSON hoặc "username|password|name|email|role" (mỗi dòng / ngăn bằng ';').
function parseSeedUsers(raw) {
  const s = String(raw || "").trim();
  if (!s) return [];
  if (s[0] === "[" || s[0] === "{") {
    try { const j = JSON.parse(s); return Array.isArray(j) ? j : [j]; }
    catch (e) { console.error("AUTH_USERS JSON lỗi:", e.message); return []; }
  }
  return s.split(/[\n;]+/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const p = l.split("|").map((x) => x.trim());
    return { username: p[0], password: p[1], name: p[2] || p[0], email: p[3] || "", role: p[4] || "user" };
  }).filter((u) => u.username && u.password);
}

async function load() {
  users = [];
  const seed = parseSeedUsers(config.authUsers).map((u) => normUser(u, true)).filter((u) => u.username);
  if (config.has.db) {
    try {
      await db.init();
      for (const su of seed) { if (!(await db.existsUser(su.username))) await db.upsertUser(su); }
      users = await db.allUsers();
      console.log("Auth: dùng Postgres, " + users.length + " tài khoản.");
    } catch (e) {
      console.error("DB load lỗi, tạm dùng seed trong RAM:", e.message);
      users = seed;
    }
  } else {
    seed.forEach((u) => users.push(u));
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
  }
  return users;
}

function saveRuntime() {
  let seedNames = [];
  try { seedNames = parseSeedUsers(config.authUsers).map((u) => String(u.username || "").toLowerCase()); } catch (e) {}
  const runtime = users.filter((u) => !seedNames.includes(u.username));
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(runtime, null, 2)); }
  catch (e) { console.error("auth.saveRuntime lỗi:", e.message); }
}

async function refreshCache() { if (config.has.db) { try { users = await db.allUsers(); } catch (e) {} } }

function findUser(username) {
  const u = String(username || "").trim().toLowerCase();
  return users.find((x) => x.username === u) || null;
}
function publicUser(u) {
  if (!u) return null;
  return { username: u.username, name: u.name, email: u.email, role: u.role, hasOwnSmtp: !!(u.smtp && u.smtp.host) };
}

function emailOk(email) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email || "")); }
function domainAllowed(email) {
  if (!config.signupDomains.length) return true;
  const d = String(email).split("@")[1].toLowerCase();
  return config.signupDomains.some((x) => d === x || d.endsWith("." + x));
}

// Tự đăng ký bằng email (role = user).
async function register(data) {
  const email = String((data && data.email) || "").trim().toLowerCase();
  const password = (data && data.password) || "";
  const name = String((data && data.name) || "").trim();
  if (!config.signupOpen) return { ok: false, reason: "Tính năng đăng ký đang tắt" };
  if (!emailOk(email)) return { ok: false, reason: "Email không hợp lệ" };
  if (String(password).length < 6) return { ok: false, reason: "Mật khẩu tối thiểu 6 ký tự" };
  if (!domainAllowed(email)) return { ok: false, reason: "Email không thuộc tên miền được phép đăng ký" };
  if (findUser(email)) return { ok: false, reason: "Email này đã được đăng ký" };
  const u = normUser({ username: email, name: name || email.split("@")[0], email: email, role: "user" }, false);
  u.passHash = hashPassword(password);
  if (config.has.db) { await db.upsertUser(u); await refreshCache(); }
  else { users.push(u); saveRuntime(); }
  return { ok: true, user: publicUser(findUser(email)) };
}

async function addOrUpdateUser(data) {
  const nu = normUser(data, false);
  if (!nu.username) return { ok: false, reason: "Thiếu tài khoản" };
  if (data.password) nu.passHash = hashPassword(data.password);
  const existing = findUser(nu.username);
  if (existing) {
    if (!nu.passHash) nu.passHash = existing.passHash;
    if (data.smtp === undefined) nu.smtp = existing.smtp;
  } else if (!nu.passHash) {
    return { ok: false, reason: "Thiếu mật khẩu" };
  }
  if (config.has.db) { await db.upsertUser(nu); await refreshCache(); }
  else {
    const i = users.findIndex((x) => x.username === nu.username);
    if (i >= 0) users[i] = nu; else users.push(nu);
    saveRuntime();
  }
  return { ok: true, user: publicUser(findUser(nu.username)) };
}

async function removeUser(username) {
  const u = String(username || "").toLowerCase();
  if (config.has.db) { const ok = await db.deleteUser(u); if (ok) await refreshCache(); return ok; }
  const n = users.length;
  users = users.filter((x) => x.username !== u);
  if (users.length !== n) { saveRuntime(); return true; }
  return false;
}

async function setOwnSmtp(username, smtp) {
  const u = findUser(username);
  if (!u) return { ok: false, reason: "Không tìm thấy user" };
  const val = (smtp && smtp.host) ? {
    host: String(smtp.host), port: parseInt(smtp.port || "465", 10),
    secure: String(smtp.secure !== false), user: String(smtp.user || ""),
    pass: String(smtp.pass || ""), from: String(smtp.from || smtp.user || ""),
  } : null;
  if (config.has.db) { await db.updateSmtp(u.username, val); await refreshCache(); }
  else { u.smtp = val; saveRuntime(); }
  return { ok: true, user: publicUser(findUser(username)) };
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

// Bật đăng nhập khi có SESSION_SECRET và (đã có user HOẶC đã nối DB để cho đăng ký).
function authEnabled() { return !!(config.sessionSecret && (users.length || config.databaseUrl)); }

const EXEMPT = ["/health", "/auth/login", "/auth/logout", "/auth/register", "/telegram/webhook"];
function middleware(req, res, next) {
  if (!authEnabled()) return next();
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
  register, addOrUpdateUser, removeUser, setOwnSmtp,
  signupInfo: () => ({ open: config.signupOpen, domains: config.signupDomains }),
  listUsers: () => users.map(publicUser),
  parseCookies,
};
