const express = require("express");
const router = express.Router();

const config = require("../config");
const { cleanDomain, isValidDomain, cleanUrl } = require("../util");
const { lookupDns } = require("../services/dns");
const { lookupRdap } = require("../services/rdap");
const { vtDomain } = require("../services/virustotal");
const { sbLookup } = require("../services/safebrowsing");
const { spamhausCheck } = require("../services/spamhaus");
const { urlhausHost, urlhausSubmit } = require("../services/urlhaus");
const { triageUrl, screenshot, evidenceText } = require("../services/urlscan");
const { sendAbuseEmail, verify: verifySmtp } = require("../services/mailer");
const { blast } = require("../services/blast");
const mailpool = require("../services/mailpool");
const { riskScore, suspiciousName } = require("../services/score");
const { reportLetter, appealLetter } = require("../services/letters");
const { aiDraft } = require("../services/ai");
const store = require("../services/store");
const { runCampaign, handleCallback, handleMessage, testTelegram } = require("../services/monitor");
const { provider: serpProvider } = require("../services/serp");
const { getBotInfo, sendTelegram, answerCallback, editMessageText } = require("../services/telegram");
const auth = require("../services/auth");
const { lookupRegistrar, PORTALS } = require("../registrars");
const sitewatch = require("../services/sitewatch");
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

// ---- Spamhaus (riêng) ----
router.get("/spamhaus", async (req, res) => {
  const domain = cleanDomain(req.query.domain);
  if (!isValidDomain(domain)) return badDomain(res);
  const dnsInfo = await lookupDns(domain);
  res.json(await spamhausCheck(domain, dnsInfo.a));
});

// ---- URLhaus: tra + gửi (1 URL, có người duyệt) ----
router.get("/urlhaus", async (req, res) => {
  const host = cleanDomain(req.query.domain || req.query.host);
  if (!isValidDomain(host)) return badDomain(res);
  res.json(await urlhausHost(host));
});
router.post("/urlhaus/report", async (req, res) => {
  const url = cleanUrl(req.body && req.body.url);
  if (!url) return res.status(400).json({ error: "URL không hợp lệ" });
  const { threat, tags, anonymous } = req.body || {};
  res.json(await urlhausSubmit({ url, threat, tags, anonymous }));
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

// ================= GIÁM SÁT THƯƠNG HIỆU (chiến dịch) =================
function toList(v) {
  if (Array.isArray(v)) return v.map((s) => String(s).trim()).filter(Boolean);
  if (typeof v === "string") return v.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
  return [];
}

router.get("/campaigns", (req, res) => {
  res.json({
    campaigns: store.getCampaigns(),
    status: {
      serp: config.has.serp, serpProvider: serpProvider(),
      telegram: config.has.telegram, ai: config.has.ai,
      intervalMin: config.monitorIntervalMin,
    },
  });
});

router.post("/campaigns", (req, res) => {
  const b = req.body || {};
  const name = (b.name || "").trim();
  if (!name) return res.status(400).json({ error: "Thiếu tên chiến dịch/brand" });
  const c = store.addCampaign({
    name,
    keywords: toList(b.keywords),
    brandTerms: toList(b.brandTerms),
    whitelist: toList(b.whitelist).map(cleanDomain).filter(Boolean),
    excludeDomains: toList(b.excludeDomains).map(cleanDomain).filter(Boolean),
    country: (b.country || "vn").trim().toLowerCase(),
    city: (b.city || "").trim(),
    brandMatchOnly: !!b.brandMatchOnly,
    telegramChatId: (b.telegramChatId || "").trim(),
    reportTarget: b.reportTarget || "registrar",
    useAI: !!b.useAI,
    active: b.active !== false,
  });
  res.json({ ok: true, campaign: c });
});

router.put("/campaigns/:id", (req, res) => {
  const b = req.body || {};
  const patch = {};
  if (b.name !== undefined) patch.name = String(b.name).trim();
  if (b.keywords !== undefined) patch.keywords = toList(b.keywords);
  if (b.brandTerms !== undefined) patch.brandTerms = toList(b.brandTerms);
  if (b.whitelist !== undefined) patch.whitelist = toList(b.whitelist).map(cleanDomain).filter(Boolean);
  if (b.excludeDomains !== undefined) patch.excludeDomains = toList(b.excludeDomains).map(cleanDomain).filter(Boolean);
  if (b.country !== undefined) patch.country = String(b.country).trim().toLowerCase();
  if (b.city !== undefined) patch.city = String(b.city).trim();
  if (b.brandMatchOnly !== undefined) patch.brandMatchOnly = !!b.brandMatchOnly;
  if (b.telegramChatId !== undefined) patch.telegramChatId = String(b.telegramChatId).trim();
  if (b.reportTarget !== undefined) patch.reportTarget = b.reportTarget;
  if (b.useAI !== undefined) patch.useAI = !!b.useAI;
  if (b.active !== undefined) patch.active = !!b.active;
  const c = store.updateCampaign(req.params.id, patch);
  if (!c) return res.status(404).json({ error: "Không tìm thấy chiến dịch" });
  res.json({ ok: true, campaign: c });
});

router.delete("/campaigns/:id", (req, res) => {
  const ok = store.removeCampaign(req.params.id);
  res.status(ok ? 200 : 404).json(ok ? { ok: true } : { error: "Không tìm thấy chiến dịch" });
});

// Quét ngay một chiến dịch
router.post("/campaigns/:id/run", async (req, res) => {
  const c = store.getCampaign(req.params.id);
  if (!c) return res.status(404).json({ error: "Không tìm thấy chiến dịch" });
  if (!serpProvider()) return res.status(400).json({ error: "Chưa cấu hình nguồn tìm kiếm (Google CSE hoặc SerpAPI)" });
  try {
    const r = await runCampaign(c);
    res.json({ ok: true, result: r, campaign: c });
  } catch (e) {
    res.status(500).json({ error: String(e && e.message || e) });
  }
});

// Gửi test Telegram cho chiến dịch (kiểm tra cấu hình kênh)
router.post("/campaigns/:id/test-telegram", async (req, res) => {
  const c = store.getCampaign(req.params.id);
  if (!c) return res.status(404).json({ error: "Không tìm thấy chiến dịch" });
  const r = await testTelegram(c);
  res.status(r.ok ? 200 : 400).json(r);
});

// Bỏ qua / đổi trạng thái một phát hiện
router.post("/campaigns/:id/finding", (req, res) => {
  const c = store.getCampaign(req.params.id);
  if (!c) return res.status(404).json({ error: "Không tìm thấy chiến dịch" });
  const { key, status, remove } = req.body || {};
  const idx = c.findings.findIndex((f) => f.key === key);
  if (idx < 0) return res.status(404).json({ error: "Không tìm thấy mục phát hiện" });
  if (remove) c.findings.splice(idx, 1);
  else if (status) c.findings[idx].status = status;
  store.save();
  res.json({ ok: true, campaign: c });
});

// ================= GIÁM SÁT WEBSITE CÔNG TY =================
// Mỗi tài khoản chỉ thấy & thao tác domain của mình (owner = username đăng nhập).
function swOwner(req) { return req.user ? String(req.user.username || "").toLowerCase() : ""; }
router.get("/sitewatch", (req, res) => {
  const o = swOwner(req);
  res.json({ sites: sitewatch.list(o), status: sitewatch.status(o), runs: sitewatch.getRuns(o, 30) });
});
// Trạng thái nhẹ để giao diện hỏi liên tục khi đang quét (thanh tiến trình).
router.get("/sitewatch/status", (req, res) => { res.json(sitewatch.status(swOwner(req))); });
// Kết quả đầy đủ của 1 lần quét (chỉ của tài khoản đang đăng nhập).
router.get("/sitewatch/runs/:id", (req, res) => {
  const r = sitewatch.getRun(swOwner(req), req.params.id);
  if (!r) return res.status(404).json({ error: "Không tìm thấy lần quét" });
  res.json({ run: r });
});
// Cài đặt riêng của tài khoản: Telegram Chat ID nhận cảnh báo (trống = chỉ xem trên web).
router.get("/sitewatch/settings", (req, res) => { res.json(sitewatch.getSettings(swOwner(req))); });
router.put("/sitewatch/settings", (req, res) => {
  res.json({ ok: true, settings: sitewatch.setSettings(swOwner(req), { tgChat: (req.body || {}).tgChat }) });
});
router.post("/sitewatch/settings/test", async (req, res) => {
  const chats = sitewatch.chatsFor(swOwner(req));
  if (!chats.length) return res.status(400).json({ ok: false, reason: "Chưa nhập Telegram Chat ID" });
  const r = await sitewatchBot.testChats(chats);
  res.status(r.ok ? 200 : 400).json({ ok: !!r.ok, reason: r.reason });
});
// Thêm hàng loạt: { domains: "a.com\nb.com" | [..], group: "Brand A" }
router.post("/sitewatch", (req, res) => {
  const b = req.body || {};
  const r = sitewatch.addMany(swOwner(req), b.domains, b.group);
  if (!r.added.length && !r.existed.length) return res.status(400).json({ error: "Không có tên miền hợp lệ" });
  res.json(Object.assign({ ok: true }, r));
});
// Quét tất cả domain CỦA TÀI KHOẢN NÀY (chạy nền, giao diện hỏi tiến trình)
router.post("/sitewatch/run", (req, res) => {
  const o = swOwner(req);
  if (sitewatch.status(o).running) return res.json({ ok: true, running: true });
  sitewatch.runAll({ owner: o, trigger: (req.user && (req.user.name || req.user.username)) || "web" })
    .catch((e) => console.error("sitewatch.run lỗi:", e.message));
  res.json({ ok: true, started: true });
});
router.put("/sitewatch/:domain", (req, res) => {
  const s = sitewatch.setGroup(swOwner(req), req.params.domain, (req.body || {}).group);
  if (!s) return res.status(404).json({ error: "Không tìm thấy tên miền" });
  res.json({ ok: true, site: s });
});
router.delete("/sitewatch/:domain", (req, res) => {
  const ok = sitewatch.remove(swOwner(req), req.params.domain);
  res.status(ok ? 200 : 404).json(ok ? { ok: true } : { error: "Không tìm thấy tên miền" });
});
router.post("/sitewatch/:domain/allow-target", (req, res) => {
  const s = sitewatch.allowTarget(swOwner(req), req.params.domain);
  if (!s) return res.status(404).json({ error: "Không tìm thấy tên miền hoặc chưa có domain đích" });
  res.json({ ok: true, site: s });
});
router.post("/sitewatch/:domain/check", async (req, res) => {
  const r = await sitewatch.checkOne(swOwner(req), req.params.domain, (req.user && (req.user.name || req.user.username)) || "web");
  res.status(r.ok ? 200 : 404).json(r);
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
