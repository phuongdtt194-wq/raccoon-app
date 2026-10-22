// API Quên mật khẩu — gắn tại /api/recover, KHÔNG cần đăng nhập.
const express = require("express");
const config = require("../config");
const recover = require("../services/recover");

const router = express.Router();
const lang = (req) => (String((req.body && req.body.lang) || req.get("x-rc-lang") || "").toLowerCase() === "en" ? "en" : "vi");
const pick = (req, m) => (lang(req) === "en" ? m.en : m.vi);

// Link trong email dùng PUBLIC_URL (không tin header Host do người gửi request tự đặt)
function baseUrl(req) {
  if (config.publicUrl) return config.publicUrl;
  const proto = (req.get("x-forwarded-proto") || req.protocol || "https").split(",")[0];
  return proto + "://" + req.get("host");
}

router.post("/request", async (req, res) => {
  try {
    const r = await recover.requestReset({ email: (req.body || {}).email, lang: lang(req), ip: req.ip, baseUrl: baseUrl(req) });
    res.status(r.status || 200).json({ ok: r.ok, message: pick(req, r.msg) });
  } catch (e) {
    console.error("recover/request:", e);
    res.status(500).json({ ok: false, message: lang(req) === "en" ? "Server error" : "Lỗi máy chủ" });
  }
});

router.post("/check", async (req, res) => {
  try { res.json({ valid: await recover.checkToken((req.body || {}).token) }); }
  catch (e) { res.status(500).json({ valid: false }); }
});

router.post("/reset", async (req, res) => {
  try {
    const b = req.body || {};
    const r = await recover.resetPassword({ token: b.token, password: b.password, ip: req.ip });
    res.status(r.status || 200).json({ ok: r.ok, message: pick(req, r.msg), username: r.username });
  } catch (e) {
    console.error("recover/reset:", e);
    res.status(500).json({ ok: false, message: lang(req) === "en" ? "Server error" : "Lỗi máy chủ" });
  }
});

module.exports = router;
