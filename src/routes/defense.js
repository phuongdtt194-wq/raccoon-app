// API module "Domain phòng thủ" — gắn tại /api/defense (sau middleware đăng nhập).
// Mọi dữ liệu tách theo tài khoản đăng nhập: owner = username của Raccoon.
const express = require("express");
const conns = require("../services/defense/connections");
const redirects = require("../services/defense/redirects");
const store = require("../services/defense/store");
const monitor = require("../services/defense/monitor");
const rotation = require("../services/defense/rotation");

const router = express.Router();

function lang(req) {
  return String(req.get("x-rc-lang") || "").toLowerCase() === "en" ? "en" : "vi";
}
function owner(req) {
  // Khi Raccoon tắt đăng nhập (chạy thử nội bộ) → dùng chung một chủ "_local"
  return (req.user && (req.user.username || req.user.email)) || "_local";
}
const ah = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((e) => {
    const status = e.status || 500;
    if (status >= 500) console.error("defense:", e);
    res.status(status).json({ error: lang(req) === "en" ? e.en || e.message : e.vi || e.message });
  });

// Khi Raccoon bật đăng nhập mà chưa đăng nhập → chặn (an toàn kép, middleware gốc đã chặn)
let authSvc = null;
try { authSvc = require("../services/auth"); } catch (e) { /* chạy độc lập khi test */ }
router.use((req, res, next) => {
  const authOn = authSvc && authSvc.authEnabled ? authSvc.authEnabled() : false;
  if (authOn && !req.user) return res.status(401).json({ error: "Chưa đăng nhập", needLogin: true });
  next();
});

// ---- Kết nối Cloudflare ----
router.get("/connections", ah(async (req, res) => res.json({ connections: await conns.list(owner(req)) })));
router.post("/connections", ah(async (req, res) => res.json({ ok: true, connection: await conns.add(owner(req), req.body || {}) })));
router.put("/connections/:id", ah(async (req, res) => res.json({ ok: true, connection: await conns.update(owner(req), req.params.id, req.body || {}) })));
router.post("/connections/:id/test", ah(async (req, res) => res.json({ ok: true, connection: await conns.test(owner(req), req.params.id) })));
router.post("/connections/:id/main", ah(async (req, res) => res.json({ ok: true, connection: await conns.setMain(owner(req), req.params.id) })));
router.delete("/connections/:id", ah(async (req, res) => { await conns.remove(owner(req), req.params.id); res.json({ ok: true }); }));

// ---- Domain (gộp mọi kết nối) ----
router.get("/domains", ah(async (req, res) => {
  const o = owner(req);
  const { zones, errors } = await conns.allZones(o, { refresh: req.query.refresh === "1" });
  res.json({ domains: zones, errors });
}));

// ---- 301 hàng loạt ----
// ---------- Xoay domain theo brand ----------
router.get("/rotation", ah(async (req, res) => res.json(await rotation.list(owner(req)))));
router.post("/rotation", ah(async (req, res) => res.json(await rotation.save(owner(req), req.body || {}))));
router.post("/rotation/cfg", ah(async (req, res) => res.json(await rotation.saveCfg(owner(req), req.body || {}))));
router.post("/rotation/import", ah(async (req, res) => {
  const b64 = String((req.body || {}).data || "");
  if (!b64) return res.status(400).json({ error: "Chưa có file" });
  res.json(await rotation.importXlsx(owner(req), Buffer.from(b64, "base64")));
}));
router.post("/rotation/sync", ah(async (req, res) => res.json(await rotation.syncSheet(owner(req), { url: (req.body || {}).url }))));
router.post("/rotation/:brand/delete", ah(async (req, res) => res.json(await rotation.remove(owner(req), req.params.brand))));
router.post("/rotation/:brand/rotate", ah(async (req, res) => res.json(await rotation.rotate(owner(req), req.params.brand, { by: "web · " + owner(req) }))));

// ---------- Lệnh 301 qua Telegram ----------
router.get("/telegram", ah(async (req, res) => {
  const bots = [];
  try {
    const r = await require("../services/telegram").getBotInfo();
    if (r.ok) bots.push({ kind: "main", username: r.username, name: r.name });
  } catch (e) { /* chưa cấu hình */ }
  try {
    const cfg = require("../config");
    if (cfg.sitewatchBotToken) {
      const fx = require("../util").fetchWithTimeout;
      const d = await (await fx("https://api.telegram.org/bot" + cfg.sitewatchBotToken + "/getMe", {}, 8000)).json();
      if (d && d.ok) bots.push({ kind: "sitewatch", username: d.result.username, name: d.result.first_name });
    }
  } catch (e) { /* bỏ qua */ }
  let webhook = false;
  try { webhook = !!require("../config").publicUrl; } catch (e) {}
  res.json({ bots, webhook, links: await store.tgList(owner(req)) });
}));
router.post("/telegram/code", ah(async (req, res) => res.json(require("../services/defense/tg301").newLinkCode(owner(req)))));
router.post("/telegram/unlink", ah(async (req, res) => {
  const b = req.body || {};
  const ok = await store.tgUnlink(owner(req), b.chatId, b.userId);
  if (ok) await store.log(owner(req), "telegram.unlink", String(b.title || b.chatId));
  res.json({ ok });
}));

router.post("/redirects/preview", ah(async (req, res) => {
  const b = req.body || {};
  res.json(await redirects.plan(owner(req), b.text, b.options || {}));
}));
router.post("/redirects/apply", ah(async (req, res) => {
  const b = req.body || {};
  res.json(await redirects.startApply(owner(req), b.text, b.options || {}));
}));
router.get("/jobs/:id", ah(async (req, res) => res.json(redirects.getJob(owner(req), req.params.id))));
router.get("/redirects", ah(async (req, res) => res.json(await redirects.listAll(owner(req), { refresh: req.query.refresh === "1" }))));
router.post("/redirects/delete", ah(async (req, res) => res.json(await redirects.remove(owner(req), (req.body || {}).items))));
router.post("/redirects/verify", ah(async (req, res) => res.json({ results: await redirects.verify(owner(req), (req.body || {}).pairs) })));

// ---- Canonical qua Cloudflare Worker (mọi loại web) ----
const canonical = require("../services/defense/canonical");
router.get("/canonical", ah(async (req, res) => res.json({ domains: await canonical.overview(owner(req)) })));
router.get("/canonical/:domain", ah(async (req, res) => res.json(await canonical.status(owner(req), req.params.domain))));
router.post("/canonical/:domain/rules", ah(async (req, res) => res.json(await canonical.setRules(owner(req), req.params.domain, (req.body || {}).items))));
router.post("/canonical-multi", ah(async (req, res) => res.json(await canonical.setRulesMulti(owner(req), (req.body || {}).items, (req.body || {}).domain))));
router.post("/canonical/:domain/clear", ah(async (req, res) => res.json(await canonical.clearRules(owner(req), req.params.domain))));
router.post("/canonical/:domain/mode", ah(async (req, res) => res.json(await canonical.setMode(owner(req), req.params.domain, String((req.body || {}).mode || ""), !!(req.body || {}).keepQuery))));
router.post("/canonical/:domain/deploy", ah(async (req, res) => res.json(await canonical.redeploy(owner(req), req.params.domain))));
router.post("/canonical-audit", ah(async (req, res) => res.json({ results: await canonical.audit(owner(req), null, (req.body || {}).list) })));
router.get("/canonical-history", ah(async (req, res) => res.json({ log: (await store.getLog(owner(req), 1000)).filter((l) => String(l.action).startsWith("canonical.")).slice(0, 300) })));
router.post("/canonical/:domain/audit", ah(async (req, res) => res.json({ results: await canonical.audit(owner(req), req.params.domain, (req.body || {}).list) })));

// ---- Chống DDoS: bộ custom rule chuẩn cho nhiều domain + Under Attack Mode ----
// Nạp trong try/catch: nếu module này lỗi thì chỉ tắt riêng nó, 301 / canonical vẫn chạy.
try {
  const shield = require("../services/defense/shield");
  router.get("/shield/zones", ah(async (req, res) => res.json(await shield.zonesOverview(owner(req), { refresh: req.query.refresh === "1" }))));
  router.post("/shield/status", ah(async (req, res) => res.json(await shield.status(owner(req), (req.body || {}).zoneIds))));
  router.post("/shield/preview", ah(async (req, res) => res.json(await shield.preview(owner(req), (req.body || {}).zoneIds, (req.body || {}).options || {}))));
  router.post("/shield/apply", ah(async (req, res) => res.json(await shield.apply(owner(req), (req.body || {}).zoneIds, (req.body || {}).options || {}))));
  router.post("/shield/remove", ah(async (req, res) => res.json(await shield.remove(owner(req), (req.body || {}).zoneIds))));
  router.post("/shield/uam", ah(async (req, res) => res.json(await shield.setUam(owner(req), String((req.body || {}).zoneId || ""), !!(req.body || {}).on))));
} catch (e) { console.error("  Module chống DDoS lỗi, tạm tắt:", e.message); }

// ---- Quản lý DNS: xem / thêm / sửa / xoá bản ghi + trỏ hàng loạt ----
// Nạp trong try/catch: nếu module này lỗi thì chỉ tắt riêng nó.
try {
  const dns = require("../services/defense/dns");
  router.get("/dns/:zoneId/records", ah(async (req, res) => res.json(await dns.records(owner(req), req.params.zoneId))));
  router.post("/dns/:zoneId/records", ah(async (req, res) => res.json(await dns.create(owner(req), req.params.zoneId, req.body || {}))));
  router.put("/dns/:zoneId/records/:id", ah(async (req, res) => res.json(await dns.update(owner(req), req.params.zoneId, req.params.id, req.body || {}))));
  router.delete("/dns/:zoneId/records/:id", ah(async (req, res) => res.json(await dns.remove(owner(req), req.params.zoneId, req.params.id))));
  router.post("/dns/bulk/preview", ah(async (req, res) => res.json(await dns.preview(owner(req), req.body || {}))));
  router.post("/dns/bulk/apply", ah(async (req, res) => res.json(await dns.apply(owner(req), req.body || {}))));
} catch (e) { console.error("  Module DNS lỗi, tạm tắt:", e.message); }

// ---- Clone & 301 + xoá droplet (DigitalOcean) ----
// Nạp trong try/catch: nếu module này lỗi thì chỉ tắt riêng nó.
try {
  const clone = require("../services/defense/clone");
  router.get("/clone/config", ah(async (req, res) => res.json(await clone.config(owner(req)))));
  router.post("/clone/config", ah(async (req, res) => res.json(await clone.saveConfig(owner(req), (req.body || {})))));
  router.delete("/clone/config", ah(async (req, res) => res.json(await clone.removeToken(owner(req)))));
  router.post("/clone/ssh", ah(async (req, res) => res.json(await clone.createSshKey(owner(req)))));
  router.get("/clone/droplets", ah(async (req, res) => res.json({ droplets: await clone.listDroplets(owner(req), { refresh: req.query.refresh === "1" }) })));
  router.post("/clone/droplets/check", ah(async (req, res) => res.json(await clone.startCheck(owner(req), (req.body || {}).ids))));
  router.get("/clone/droplets/check/:id", ah(async (req, res) => res.json(await clone.getCheck(owner(req), req.params.id))));
  router.post("/clone/droplets/delete", ah(async (req, res) => res.json(await clone.startDelete(owner(req), (req.body || {}), owner(req)))));
  router.get("/clone/droplets/:id/sizes", ah(async (req, res) => res.json(await clone.resizeInfo(owner(req), req.params.id))));
  router.post("/clone/droplets/resize", ah(async (req, res) => res.json(await clone.startResize(owner(req), [req.body || {}], owner(req)))));
  router.post("/clone/preview", ah(async (req, res) => res.json(await clone.preview(owner(req), (req.body || {})))));
  router.post("/clone/apply", ah(async (req, res) => res.json(await clone.start(owner(req), (req.body || {}), owner(req)))));
  router.get("/clone/jobs", ah(async (req, res) => res.json({ jobs: await clone.jobs(owner(req)) })));
  router.get("/clone/jobs/:id", ah(async (req, res) => res.json(await clone.getJob(owner(req), req.params.id))));
  router.post("/clone/jobs/:id/retry", ah(async (req, res) => res.json(await clone.retry(owner(req), req.params.id))));
  router.post("/clone/jobs/:id/wp-login", ah(async (req, res) => { res.set("Cache-Control", "no-store"); res.json(await clone.wpLogin(owner(req), req.params.id, (req.body || {}).item, owner(req))); }));
  router.get("/clone/log", ah(async (req, res) => res.json({ log: await clone.history(owner(req)) })));
  clone.boot();
} catch (e) { console.error("  Module Clone & 301 lỗi, tạm tắt:", e.message); }

// ---- Nhật ký ----
router.get("/log", ah(async (req, res) => res.json({ log: await store.getLog(owner(req), 100) })));

// Bật giám sát định kỳ khi module được nạp
monitor.start();

// ---- Ép index (SpeedyIndex) ----
try {
  const indexer = require("../services/defense/indexer");
  router.get("/index/config", ah(async (req, res) => res.json(await indexer.config(owner(req)))));
  router.post("/index/config", ah(async (req, res) => res.json(await indexer.saveConfig(owner(req), req.body || {}))));
  router.delete("/index/config", ah(async (req, res) => res.json(await indexer.removeKey(owner(req)))));
  router.post("/index/preview", ah(async (req, res) => res.json(await indexer.preview(owner(req), req.body || {}))));
  router.post("/index/send", ah(async (req, res) => res.json(await indexer.send(owner(req), (req.body || {}).id, owner(req)))));
  router.get("/index/tasks", ah(async (req, res) => res.json({ tasks: await indexer.tasks(owner(req)) })));
  router.post("/index/tasks/:id/refresh", ah(async (req, res) => res.json(await indexer.refresh(owner(req), req.params.id))));
  router.get("/index/log", ah(async (req, res) => res.json({ log: await indexer.history(owner(req)) })));
  indexer.boot();
} catch (e) { console.error("  Module Ép index lỗi, tạm tắt:", e.message); }

// ---- Google Search Console ----
try {
  const gsc = require("../services/defense/gsc");
  const back = (req) => (require("../config").publicUrl || "https://" + req.get("host")) + "/gsc-callback.html";
  router.get("/gsc/config", ah(async (req, res) => res.json(await gsc.config(owner(req), back(req)))));
  router.post("/gsc/config", ah(async (req, res) => res.json(await gsc.saveConfig(owner(req), req.body || {}, back(req)))));
  router.delete("/gsc/config", ah(async (req, res) => res.json(await gsc.disconnect(owner(req), back(req)))));
  router.post("/gsc/connect", ah(async (req, res) => res.json(await gsc.authUrl(owner(req), back(req)))));
  router.post("/gsc/oauth", ah(async (req, res) => res.json(await gsc.exchange(owner(req), req.body || {}))));
  router.get("/gsc/tasks", ah(async (req, res) => res.json({ tasks: await gsc.tasks(owner(req)) })));
  router.post("/gsc/tasks/:id/retry", ah(async (req, res) => res.json(await gsc.retry(owner(req), req.params.id))));
  gsc.boot();
} catch (e) { console.error("  Module Search Console lỗi, tạm tắt:", e.message); }

module.exports = router;
