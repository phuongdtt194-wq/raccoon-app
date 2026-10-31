// /api/migrate — chuyển dữ liệu một tài khoản giữa các máy chủ Raccoon.
//  - Xuất: chỉ quản trị viên.
//  - Nhập: quản trị viên; HOẶC máy chủ mới tinh (chưa có tài khoản nào) + đúng SETUP_CODE trong biến môi trường
//    → để người cài nhập dữ liệu ngay trên web, không phải chạy lệnh.
const crypto = require("crypto");
const express = require("express");
const auth = require("../services/auth");
const db = require("../services/db");
const { encrypt, decrypt } = require("../services/defense/common");
const migrate = require("../services/migrate");

const router = express.Router();

async function userCount() {
  const p = db.getPool();
  if (!p) return -1;
  await db.init();
  const r = await p.query("SELECT count(*)::int AS n FROM users");
  return r.rows[0].n;
}
const sameCode = (a, b) => {
  const x = Buffer.from(String(a || "")), y = Buffer.from(String(b || ""));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// Trạng thái cho trang migrate.html (công khai, không lộ gì ngoài "máy chủ mới tinh hay không")
router.get("/status", async (req, res) => {
  try {
    const n = await userCount();
    res.json({ db: n >= 0, fresh: n === 0, setup: n === 0 && String(process.env.SETUP_CODE || "").length >= 8 });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

let fails = 0;
router.post("/import", async (req, res, next) => {
  try {
    const n = await userCount();
    if (n < 0) return res.status(400).json({ error: "Máy chủ chưa nối Postgres (DATABASE_URL)" });
    if (n === 0) {
      const code = String(process.env.SETUP_CODE || "");
      if (code.length < 8) return res.status(403).json({ error: "Máy chủ mới: đặt biến môi trường SETUP_CODE (≥ 8 ký tự) rồi thử lại" });
      if (fails >= 10) return res.status(429).json({ error: "Sai mã quá nhiều lần — khởi động lại app để thử tiếp" });
      if (!sameCode(req.body && req.body.setupCode, code)) { fails++; return res.status(403).json({ error: "Sai mã cài đặt (SETUP_CODE)" }); }
      req.setupMode = true;
      return next();
    }
    auth.middleware(req, res, () => auth.requireAdmin(req, res, next));
  } catch (e) { res.status(500).json({ error: e.message }); }
}, async (req, res) => {
  try {
    const b = req.body || {};
    await migrate.prepareTables();
    const r = await migrate.importFile(db.getPool(), b.file, b.passphrase, { encrypt, makeAdmin: req.setupMode || !b.keepRole, overwrite: !!b.overwrite });
    await migrate.reloadAfterImport();
    console.log(`migrate: đã nhập tài khoản ${r.owner}` + (req.setupMode ? " (cài đặt lần đầu)" : ` bởi ${req.user && req.user.username}`), JSON.stringify(r.summary));
    res.json(r);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// Từ đây trở xuống: chỉ quản trị viên
router.use(auth.middleware, auth.requireAdmin);

router.get("/accounts", (req, res) => {
  res.json({ accounts: auth.listUsers().map((u) => ({ username: u.username, name: u.name, role: u.role })) });
});

router.post("/export", async (req, res) => {
  try {
    const b = req.body || {};
    const file = await migrate.exportOwner(db.getPool(), b.username, b.passphrase, { decrypt, by: req.user && req.user.username });
    console.log(`migrate: ${req.user && req.user.username} đã xuất dữ liệu tài khoản ${file.owner}`, JSON.stringify(file.counts));
    const name = "raccoon-export-" + file.owner.replace(/[^a-z0-9]+/gi, "-") + "-" + file.createdAt.slice(0, 10) + ".json";
    res.set("Content-Disposition", `attachment; filename="${name}"`);
    res.json(file);
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

module.exports = router;
