const express = require("express");
const router = express.Router();

const config = require("../config");
const { cleanDomain, isValidDomain, cleanUrl } = require("../util");
const { lookupDns } = require("../services/dns");
const { lookupRdap } = require("../services/rdap");
const { vtDomain } = require("../services/virustotal");
const { sbLookup } = require("../services/safebrowsing");
const { spamhausCheck } = require("../services/spamhaus");
const { triageUrl, screenshot, evidenceText } = require("../services/urlscan");
const { sendAbuseEmail, verify: verifySmtp } = require("../services/mailer");
const { blast } = require("../services/blast");
const mailpool = require("../services/mailpool");
const { riskScore, suspiciousName } = require("../services/score");
const { reportLetter, appealLetter } = require("../services/letters");
const { aiDraft } = require("../services/ai");
const { handleCallback, handleMessage } = require("../services/monitor");
const { getBotInfo, sendTelegram, answerCallback, editMessageText } = require("../services/telegram");
const auth = require("../services/auth");
const { lookupRegistrar, PORTALS } = require("../registrars");
const sitewatchBot = require("../services/sitewatchbot");

// Trạng thái cấu hình — frontend dùng để biết tính năng nào đã bật
router.get("/health", (req, res) => {
  res.json({ ok: true, features: config.has, auth: auth.authEnabled() });
});

// Webhook của bot Telegram riêng cho giám sát website (đặt TRƯỚC middleware đăng nhập — Telegram gọi vào không có cookie).
router.post("/sitewatch/telegram", (req, res) => {
  if (config.sitewatchWebhookSecret && req.get("x-telegram-bot-api-secret-token") !== config.sitewatchWebhookSecret) {
    return res.status(401).json({ ok: false });
  }
  res.json({ ok: true }); // trả lời ngay để Telegram không gửi lại
  sitewatchBot.handleUpdate(req.body || {}).catch((e) => console.error("sitewatch bot:", e.message));
});
// ===== Đăng nhập =====
// Gác /api cho các route phía dưới (các path trong EXEMPT được bỏ qua).
router.use(auth.middleware);

router.post("/auth/login", (req, res) => {
  const { username, password } = req.body || {};
  const u = auth.findUser(username);
  if (!u || !auth.verifyPassword(password, u.passHash)) {
    return res.status(401).json({ error: "Sai tài khoản hoặc mật khẩu" });
  }
  const token = auth.signToken(u.username);
  res.cookie(auth.COOKIE, token, { httpOnly: true, sameSite: "lax", secure: true, maxAge: 7 * 24 * 3600 * 1000 });
  res.json({ ok: true, user: auth.publicUser(u) });
});
router.post("/auth/logout", (req, res) => {
  res.clearCookie(auth.COOKIE);
  res.json({ ok: true });
});
// Tự đăng ký bằng email -> tạo tài khoản rồi đăng nhập luôn
router.post("/auth/register", async (req, res) => {
  const { email, password, name } = req.body || {};
  const r = await auth.register({ email, password, name });
  if (!r.ok) return res.status(400).json(r);
  const token = auth.signToken(r.user.username);
  res.cookie(auth.COOKIE, token, { httpOnly: true, sameSite: "lax", secure: true, maxAge: 7 * 24 * 3600 * 1000 });
  res.json(r);
});
router.get("/auth/me", (req, res) => {
  res.json({ enabled: auth.authEnabled(), user: auth.publicUser(req.user), signup: auth.signupInfo() });
});
// Người dùng tự đặt SMTP riêng để gửi báo cáo bằng hòm thư của mình
router.post("/auth/smtp", async (req, res) => {
  if (auth.authEnabled() && !req.user) return res.status(401).json({ error: "Chưa đăng nhập" });
  if (!req.user) return res.status(400).json({ error: "Cần bật đăng nhập để dùng SMTP cá nhân" });
  res.json(await auth.setOwnSmtp(req.user.username, req.body && req.body.smtp));
});

// ===== Quản lý user (chỉ admin) =====
router.get("/users", auth.requireAdmin, (req, res) => res.json({ users: auth.listUsers() }));
router.post("/users", auth.requireAdmin, async (req, res) => res.json(await auth.addOrUpdateUser(req.body || {})));
router.delete("/users/:username", auth.requireAdmin, async (req, res) => {
  const ok = await auth.removeUser(req.params.username);
  res.status(ok ? 200 : 404).json(ok ? { ok: true } : { error: "Không tìm thấy user" });
});

function badDomain(res) { return res.status(400).json({ error: "Tên miền không hợp lệ" }); }

// ---- Tra cứu tổng hợp: DNS + RDAP + Spamhaus + điểm rủi ro ----
router.get("/recon", async (req, res) => {
  const domain = cleanDomain(req.query.domain);
  if (!isValidDomain(domain)) return badDomain(res);
  try {
    const dnsInfo = await lookupDns(domain);
    const rdap = await lookupRdap(domain);
    const sh = await spamhausCheck(domain, dnsInfo.a).catch(() => ({ dbl: false, zen: false }));
    const reg = lookupRegistrar(rdap.registrar);
    const risk = riskScore({
      ageDays: rdap.ageDays,
      hasMX: dnsInfo.hasMX,
      blacklisted: sh.dbl || sh.zen,
      suspiciousName: suspiciousName(domain),
    });
    res.json({
      domain,
      dns: dnsInfo,
      rdap,
      registrar: {
        name: rdap.registrar || (reg && reg.name) || "—",
        abuse: rdap.abuseEmail || (reg && reg.abuse) || null,
        portal: reg && reg.portal || null,
      },
      spamhaus: sh,
      risk,
    });
  } catch (e) {
    res.status(500).json({ error: String(e && e.message || e) });
  }
});

// ---- VirusTotal ----
router.get("/virustotal", async (req, res) => {
  const domain = cleanDomain(req.query.domain);
  if (!isValidDomain(domain)) return badDomain(res);
  res.json(await vtDomain(domain));
});

// ---- Google Safe Browsing ----
router.get("/safebrowsing", async (req, res) => {
  const url = cleanUrl(req.query.url || req.query.domain);
  if (!url) return res.status(400).json({ error: "URL không hợp lệ" });
  res.json(await sbLookup(url));
});

// ---- Triage sandbox (urlscan.io) ----
router.get("/triage", async (req, res) => {
  const url = cleanUrl(req.query.url || req.query.domain);
  if (!url) return res.status(400).json({ error: "URL không hợp lệ" });
  res.json(await triageUrl(url));
});

// ---- Bằng chứng: chụp màn hình trang chủ website bị báo cáo ----
router.post("/evidence/screenshot", async (req, res) => {
  const url = cleanUrl((req.body || {}).domain || (req.body || {}).url);
  if (!url) return res.status(400).json({ ok: false, reason: "URL không hợp lệ" });
  const b = req.body || {};
  const attempt = Number.isInteger(b.attempt) ? b.attempt : 0;
  const shot = await screenshot(url, { attempt: attempt, force: !!b.force });
  if (shot.ok) shot.text = evidenceText(Object.assign({}, shot, { blocked: false }), b.lang === "en");
  res.json(shot);
});

// ---- Bằng chứng: ảnh người dùng tải lên / dán từ clipboard ----
const { saveImage } = require("../services/evidence");
router.post("/evidence/upload", async (req, res) => {
  const b = req.body || {};
  try {
    const r = await saveImage({ dataUrl: b.image, domain: cleanDomain(b.domain || ""), owner: req.user && (req.user.username || req.user.email) });
    if (!r.ok) return res.status(400).json(r);
    const proto = (req.get("x-forwarded-proto") || req.protocol || "https").split(",")[0];
    r.url = proto + "://" + req.get("host") + "/e/" + r.id;
    res.json(r);
  } catch (e) { res.status(500).json({ ok: false, reason: String(e && e.message || e) }); }
});

// ---- Registrar thật của tên miền (RDAP) — để điền đúng "Kính gửi" trong đơn ----
router.get("/whois", async (req, res) => {
  const d = cleanDomain(req.query.domain || "");
  if (!d) return res.status(400).json({ ok: false, reason: "Tên miền không hợp lệ" });
  const r = await lookupRdap(d).catch((e) => ({ ok: false, error: String(e && e.message || e) }));
  res.json({ ok: !!r.ok, domain: d, registrar: r.registrar || null, abuseEmail: r.abuseEmail || null, abusePhone: r.abusePhone || null, registrarIana: r.registrarIana || null, error: r.error || null });
});

// ---- Soạn đơn (không gửi) ----
router.post("/letter/report", (req, res) => {
  const { domain, brand, evidence, receiver, target } = req.body || {};
  res.json({ text: reportLetter({ domain: cleanDomain(domain), brand, evidence, receiver, target }) });
});
router.post("/letter/appeal", (req, res) => {
  const { domain, target, evidence } = req.body || {};
  res.json({ text: appealLetter({ domain: cleanDomain(domain), target, evidence }) });
});
// ---- Soạn đơn bằng AI (tuỳ chọn; mỗi lần một bản khác nhau) ----
router.post("/letter/ai", async (req, res) => {
  const { kind, domain, brand, evidence, receiver, target, instructions, lang, current } = req.body || {};
  const d = cleanDomain(domain);
  if (!isValidDomain(d)) return badDomain(res);
  const r = await aiDraft({ kind, domain: d, brand, evidence, receiver, target, instructions, lang, current });
  res.status(r.ok ? 200 : 400).json(r);
});

// ---- Gửi email báo cáo abuse (kênh trực tiếp hợp lệ) ----
router.post("/report/email", async (req, res) => {
  const { to, subject, body, replyTo } = req.body || {};
  const u = req.user; // có khi bật đăng nhập -> gửi bằng danh tính của user
  const result = await sendAbuseEmail({
    to, subject, text: body,
    replyTo: (u && u.email) || replyTo,
    from: u && u.email,
    smtp: u && u.smtp,
  });
  res.status(result.ok ? 200 : 400).json(result);
});
router.get("/smtp/verify", async (req, res) => { res.json(await verifySmtp()); });

// ---- Báo cáo ĐỒNG LOẠT tới nhiều nền tảng (VirusTotal + Netcraft + email abuse desk) ----
router.post("/report/blast", async (req, res) => {
  const { domain, brand, evidence, target, lang } = req.body || {};
  const d = cleanDomain(domain);
  if (!isValidDomain(d)) return badDomain(res);
  const r = await blast({ domain: d, brand, evidence, target, lang, user: req.user });
  res.json(r);
});

// ---- Báo cáo HÀNG LOẠT nhiều domain trong một lượt (dùng mail pool: nhiều hộp + proxy) ----
router.post("/report/blast-bulk", async (req, res) => {
  const body = req.body || {};
  let domains = body.domains || [];
  if (typeof domains === "string") domains = domains.match(/[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi) || [];
  domains = [...new Set(domains.map(cleanDomain).filter(isValidDomain))].slice(0, 20);
  if (!domains.length) return res.status(400).json({ ok: false, error: "Danh sách tên miền trống" });

  const out = new Array(domains.length);
  let cursor = 0;
  async function worker() {
    while (cursor < domains.length) {
      const i = cursor++;
      const d = domains[i];
      try {
        const r = await blast({
          domain: d, brand: body.brand, evidence: body.evidence,
          target: body.target, lang: body.lang, user: req.user, emailOnly: true,
        });
        const mails = (r.results || []).filter((x) => x.channel === "email");
        out[i] = {
          domain: d,
          ok: mails.some((x) => x.ok),
          sent: mails.filter((x) => x.ok).length,
          total: mails.length,
          results: mails,
          host: r.host,
        };
      } catch (e) {
        out[i] = { domain: d, ok: false, sent: 0, total: 0, error: String((e && e.message) || e) };
      }
    }
  }
  await Promise.all([0, 1, 2].map(worker));
  res.json({ ok: true, domains: domains.length, results: out });
});

// ---- Hộp thư gửi báo cáo (mail pool): nhiều SMTP + proxy riêng từng hộp ----
router.get("/mailboxes", auth.requireAdmin, async (req, res) => {
  try {
    res.json({ ok: true, configured: mailpool.configured(), mailboxes: await mailpool.list() });
  } catch (e) {
    res.status(500).json({ ok: false, error: String((e && e.message) || e) });
  }
});

router.post("/mailboxes", auth.requireAdmin, async (req, res) => {
  const b = req.body || {};
  if (!b.email || String(b.email).indexOf("@") < 1) {
    return res.status(400).json({ ok: false, error: "Email hộp thư không hợp lệ" });
  }
  if (!b.host || !b.user) {
    return res.status(400).json({ ok: false, error: "Thiếu SMTP host hoặc tài khoản" });
  }
  try {
    const m = await mailpool.upsert(b);
    res.json({ ok: true, mailbox: m });
  } catch (e) {
    res.status(500).json({ ok: false, error: String((e && e.message) || e) });
  }
});

router.delete("/mailboxes/:id", auth.requireAdmin, async (req, res) => {
  res.json({ ok: await mailpool.remove(req.params.id) });
});

router.post("/mailboxes/test", auth.requireAdmin, async (req, res) => {
  const r = await mailpool.test((req.body || {}).id);
  res.status(r.ok ? 200 : 400).json(r);
});

router.post("/mailboxes/reset-proxy", auth.requireAdmin, async (req, res) => {
  res.json({ ok: await mailpool.resetProxy((req.body || {}).id) });
});

// ---- Gửi THƯ KHÁNG CÁO trực tiếp qua email (chỉ kênh registrar — tra WHOIS domain của bạn) ----
// Google/Cloudflare/Spamhaus/URLhaus bắt buộc qua cổng web (đăng nhập/CAPTCHA) nên không gửi email tự động được.
router.post("/appeal/send", async (req, res) => {
  const { domain, target, body } = req.body || {};
  const d = cleanDomain(domain);
  if (!isValidDomain(d)) return badDomain(res);
  if (target !== "registrar") {
    return res.status(400).json({ ok: false, reason: "Kênh này phải gửi qua cổng web (đăng nhập/CAPTCHA) — không gửi email tự động được." });
  }
  if (!config.has.smtp) return res.status(400).json({ ok: false, reason: "Chưa cấu hình SMTP ở backend." });
  let to = null;
  try {
    const rdap = await lookupRdap(d);
    const reg = lookupRegistrar(rdap && rdap.registrar);
    to = (rdap && rdap.abuseEmail) || (reg && reg.abuse) || null;
  } catch (e) {}
  if (!to || String(to).indexOf("@") < 0) {
    return res.status(400).json({ ok: false, reason: "Không tra được email registrar cho tên miền này — gửi qua cổng web giúp nhé." });
  }
  const u = req.user;
  const r = await sendAbuseEmail({
    to, subject: "Appeal / false-positive removal request: " + d, text: body,
    replyTo: (u && u.email) || undefined, from: u && u.email, smtp: u && u.smtp,
  });
  res.status(r && r.ok ? 200 : 400).json(Object.assign({ to }, r));
});

// ---- Xử lý hàng loạt: recon nhẹ cho từng domain ----
router.post("/batch", async (req, res) => {
  let domains = (req.body && req.body.domains) || [];
  if (typeof domains === "string") domains = domains.match(/[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi) || [];
  domains = [...new Set(domains.map(cleanDomain).filter(isValidDomain))].slice(0, 25);
  if (!domains.length) return res.status(400).json({ error: "Danh sách tên miền trống" });

  const rows = [];
  for (const domain of domains) {
    try {
      const dnsInfo = await lookupDns(domain);
      const rdap = await lookupRdap(domain);
      const sh = await spamhausCheck(domain, dnsInfo.a).catch(() => ({ dbl: false, zen: false }));
      const reg = lookupRegistrar(rdap.registrar);
      const abuse = rdap.abuseEmail || (reg && reg.abuse) || null;
      const risk = riskScore({
        ageDays: rdap.ageDays, hasMX: dnsInfo.hasMX,
        blacklisted: sh.dbl || sh.zen, suspiciousName: suspiciousName(domain),
      });
      rows.push({
        domain, score: risk.score, level: risk.level,
        registrar: rdap.registrar || (reg && reg.name) || "—",
        abuse, via: abuse ? "Email" : "Cổng web",
        channel: risk.score >= 70 ? "Registrar + Safe Browsing" : risk.score >= 45 ? "Registrar" : "Theo dõi",
      });
    } catch (e) {
      rows.push({ domain, error: String(e && e.message || e) });
    }
  }
  res.json({ count: rows.length, rows, portals: PORTALS });
});

// Webhook Telegram nhận lệnh bấm nút (Duyệt & gửi). Xác thực bằng secret token.
// Bot Telegram đang dùng (để trang hướng dẫn hiển thị @username). Không trả token.
router.get("/telegram/info", async (req, res) => {
  const r = await getBotInfo();
  res.json(r.ok ? { ok: true, username: r.username, name: r.name, webhook: !!config.publicUrl } : { ok: false, reason: r.reason });
});

router.post("/telegram/webhook", async (req, res) => {
  if (config.telegramWebhookSecret) {
    const got = req.get("x-telegram-bot-api-secret-token");
    if (got !== config.telegramWebhookSecret) return res.status(401).json({ ok: false });
  }
  res.json({ ok: true }); // trả lời nhanh để Telegram không gửi lại
  const upd = req.body || {};
  try {
    // Lệnh 301 (/301, /301ds, /lienket…) và nút Áp dụng / Huỷ của nó
    let tg301 = null;
    try { tg301 = require("../services/defense/tg301"); } catch (e) { /* module chưa có */ }
    if (tg301 && await tg301.handle(upd, {
      send: (chatId, text, buttons) => sendTelegram(text, chatId, buttons),
      answer: (id, text) => answerCallback(id, text),
      edit: (chatId, msgId, text) => editMessageText(chatId, msgId, text),
    })) return;
    if (upd.callback_query) await handleCallback(upd);     // nút bấm (Duyệt & gửi / Bỏ qua)
    else if (upd.message) await handleMessage(upd);        // lệnh text (/quet, /baocao, /ds)
  } catch (e) { console.error("telegram webhook:", e.message); }
});

module.exports = router;
