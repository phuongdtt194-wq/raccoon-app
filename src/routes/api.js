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
const { triageUrl } = require("../services/urlscan");
const { sendAbuseEmail, verify: verifySmtp } = require("../services/mailer");
const { riskScore, suspiciousName } = require("../services/score");
const { reportLetter, appealLetter } = require("../services/letters");
const { lookupRegistrar, PORTALS } = require("../registrars");

// Trạng thái cấu hình — frontend dùng để biết tính năng nào đã bật
router.get("/health", (req, res) => {
  res.json({ ok: true, features: config.has });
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

// ---- Soạn đơn (không gửi) ----
router.post("/letter/report", (req, res) => {
  const { domain, brand, evidence, receiver, target } = req.body || {};
  res.json({ text: reportLetter({ domain: cleanDomain(domain), brand, evidence, receiver, target }) });
});
router.post("/letter/appeal", (req, res) => {
  const { domain, target, evidence } = req.body || {};
  res.json({ text: appealLetter({ domain: cleanDomain(domain), target, evidence }) });
});

// ---- Gửi email báo cáo abuse (kênh trực tiếp hợp lệ) ----
router.post("/report/email", async (req, res) => {
  const { to, subject, body, replyTo } = req.body || {};
  const result = await sendAbuseEmail({ to, subject, text: body, replyTo });
  res.status(result.ok ? 200 : 400).json(result);
});
router.get("/smtp/verify", async (req, res) => { res.json(await verifySmtp()); });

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

module.exports = router;
