// API Gói & Thanh toán.
//   router  → gắn tại /api/billing (CẦN đăng nhập)
//   hooks   → gắn tại /api/billing-hook (KHÔNG cần đăng nhập — cổng thanh toán gọi về, xác thực bằng chữ ký)
const express = require("express");
const billing = require("../services/billing");
const auth = require("../services/auth");

const lang = (req) => (String(req.get("x-rc-lang") || "").toLowerCase() === "en" ? "en" : "vi");
const owner = (req) => (req.user ? String(req.user.username || "").toLowerCase() : "");
const isAdmin = (req) => !auth.authEnabled() || (req.user && req.user.role === "admin");
const wrap = (fn) => async (req, res) => {
  try { res.json(await fn(req)); }
  catch (e) {
    if (!(e instanceof billing.BErr)) console.error("billing:", e);
    res.status(e.status || 500).json({ error: lang(req) === "en" ? e.en || e.message : e.vi || e.message });
  }
};
const admin = (req, res, next) => (isAdmin(req) ? next() : res.status(403).json({ error: lang(req) === "en" ? "Admins only" : "Chỉ quản trị viên" }));

const router = express.Router();
router.get("/", wrap((req) => billing.overview(owner(req), isAdmin(req))));
router.post("/checkout", wrap((req) => billing.checkout(owner(req), req.body || {})));
router.post("/confirm", wrap((req) => billing.confirm(owner(req), (req.body || {}).pid)));
router.post("/cancel", wrap((req) => billing.cancel(owner(req), (req.body || {}).pid)));
router.get("/admin", admin, wrap(() => billing.adminOverview()));
router.put("/admin/plans", admin, wrap(async (req) => ({ plans: await billing.setPlans((req.body || {}).plans) })));
router.post("/admin/grant", admin, wrap(async (req) => ({ payment: await billing.grant(req.user && req.user.username, req.body || {}) })));

const hooks = express.Router();
hooks.post("/nowpayments", async (req, res) => {
  try { res.json(await billing.nowpaymentsIpn(req.body || {}, req.get("x-nowpayments-sig"))); }
  catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});

module.exports = router;
module.exports.hooks = hooks;
