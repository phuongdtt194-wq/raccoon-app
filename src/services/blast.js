// Báo cáo ĐỒNG LOẠT một domain lừa đảo/giả mạo tới nhiều nền tảng cùng lúc.
//
// TỰ ĐỘNG (không cần mở Gmail, không cần copy/paste):
//   - Nạp URL lên VirusTotal qua API -> buộc TẤT CẢ engine của VirusTotal quét lại,
//     kèm bình luận cộng đồng gắn cờ phishing/scam.
//   - Gửi email tới các abuse desk qua SMTP: địa chỉ registrar tra tự động từ WHOIS,
//     + APWG (liên minh chống lừa đảo, nuôi dữ liệu cho nhiều trình duyệt).
//
// THỦ CÔNG (bắt buộc điền form web — KHÔNG nền tảng nào cho gửi tự động qua API công khai):
//   - Trả về danh sách cổng + nội dung đơn đã soạn sẵn để mở 1-click rồi dán.
//
// An toàn: địa chỉ người nhận chỉ lấy từ WHOIS (server tự tra) và endpoint cố định,
// KHÔNG lấy từ nội dung do bên ngoài cung cấp.

const config = require("../config");
const { screenshot, evidenceText } = require("./urlscan");
const { fetchWithTimeout, cleanDomain } = require("../util");
const { lookupRdap, lookupIp } = require("./rdap");
const { lookupDns } = require("./dns");
const { lookupRegistrar } = require("../registrars");
const { sendAbuseEmail } = require("./mailer");
const mailpool = require("./mailpool");
const { reportLetter } = require("./letters");
const { recentlySent, markSent, COOLDOWN_DAYS } = require("./reportlog");

const APWG_EMAIL = "reportphishing@apwg.org";

function toUrl(d) { return /^https?:\/\//i.test(d) ? d : "https://" + d; }

// Nạp URL lên VirusTotal để mọi engine quét lại + gắn cờ (bình luận cộng đồng).
async function submitVirusTotal(url, domain) {
  if (!config.vtKey) return { platform: "VirusTotal", channel: "api", ok: false, skipped: true, reason: "chưa cấu hình VT_API_KEY" };
  try {
    const res = await fetchWithTimeout("https://www.virustotal.com/api/v3/urls", {
      method: "POST",
      headers: { "x-apikey": config.vtKey, "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: "url=" + encodeURIComponent(url),
    }, 20000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { platform: "VirusTotal", channel: "api", ok: false, reason: (data && data.error && data.error.message) || ("HTTP " + res.status) };
    // Bình luận cộng đồng gắn cờ phishing/scam (tùy chọn — lỗi thì bỏ qua).
    try {
      await fetchWithTimeout("https://www.virustotal.com/api/v3/domains/" + encodeURIComponent(domain) + "/comments", {
        method: "POST",
        headers: { "x-apikey": config.vtKey, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ data: { type: "comment", attributes: { text: "#phishing #scam Trang gia mao/lua dao thuong hieu, thu thap thong tin nguoi dung. De nghi gan co." } } }),
      }, 15000);
    } catch (e) {}
    return { platform: "VirusTotal", channel: "api", ok: true, detail: "đã nạp lại — toàn bộ engine của VirusTotal sẽ quét", link: "https://www.virustotal.com/gui/domain/" + encodeURIComponent(domain) };
  } catch (e) {
    return { platform: "VirusTotal", channel: "api", ok: false, reason: String((e && e.message) || e) };
  }
}

// Netcraft nhận báo cáo TỰ ĐỘNG qua API (không cần đăng nhập, chỉ cần email nhận cập nhật).
// Đây là một trong những nguồn chống lừa đảo lớn nhất, nuôi dữ liệu cho nhiều trình duyệt.
async function submitNetcraft(url, reporterEmail, reason) {
  if (!reporterEmail || reporterEmail.indexOf("@") < 0) {
    return { platform: "Netcraft", channel: "api", ok: false, skipped: true, reason: "cần email người báo cáo (đăng nhập bằng email, hoặc thêm email cho tài khoản)" };
  }
  try {
    const res = await fetchWithTimeout("https://report.netcraft.com/api/v3/report/urls", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ email: reporterEmail, urls: [{ url: url, reason: reason || "Phishing / brand impersonation / scam site" }] }),
    }, 20000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { platform: "Netcraft", channel: "api", ok: false, reason: (data && (data.message || data.error)) || ("HTTP " + res.status) };
    return { platform: "Netcraft", channel: "api", ok: true, detail: "đã gửi — Netcraft sẽ xác minh & chặn", link: data && data.uuid ? ("https://report.netcraft.com/report/" + data.uuid) : undefined };
  } catch (e) {
    return { platform: "Netcraft", channel: "api", ok: false, reason: String((e && e.message) || e) };
  }
}

// Tra ĐÍCH BÁO CÁO ngay lúc gửi (từ WHOIS/DNS, KHÔNG lấy từ nội dung ngoài) và
// XẾP HẠNG theo sức mạnh thu hồi:
//   tier "takedown" (thu hồi tận gốc): registrar (khoá tên miền) + hosting/IP (gỡ nội dung) + CDN.
//   tier "blocklist" (chặn/cảnh báo nhanh, không thu hồi): APWG, VirusTotal, Netcraft...
async function resolveTargets(domain, en) {
  const emails = []; // { email, label, tier, kind }
  const seen = new Set();
  const add = (email, label, tier, kind) => {
    if (!email || String(email).indexOf("@") < 0) return;
    const e = String(email).toLowerCase();
    if (seen.has(e)) return;
    seen.add(e);
    emails.push({ email: e, label, tier, kind: kind || (tier === "blocklist" ? "blocklist" : "registrar") });
  };

  let behindCloudflare = false, ip = null, hostOrg = null, registrar = "registrar";

  // Registrar — đòn thu hồi mạnh nhất (khoá/suspend chính tên miền).
  let rdap = {};
  try { rdap = await lookupRdap(domain); } catch (e) {}
  const reg = lookupRegistrar(rdap && rdap.registrar);
  registrar = (rdap && rdap.registrar) || (reg && reg.name) || "registrar";
  const regLabel = en ? ("Registrar " + registrar + " — request to LOCK/suspend the domain")
    : ("Registrar " + registrar + " — đề nghị KHOÁ/suspend tên miền");
  add(rdap && rdap.abuseEmail, regLabel, "takedown", "registrar");
  if (reg && reg.abuse) add(reg.abuse, regLabel, "takedown", "registrar");

  // Hosting/IP — đòn thu hồi mạnh thứ 2 (gỡ nội dung / tạm ngừng dịch vụ).
  try {
    const dnsInfo = await lookupDns(domain);
    const ns = (dnsInfo.ns || []).map((x) => String(x).toLowerCase());
    behindCloudflare = ns.some((n) => n.endsWith("cloudflare.com"));
    ip = (dnsInfo.a || [])[0] || null;
    if (ip) {
      const ipr = await lookupIp(ip);
      hostOrg = (ipr && (ipr.org || ipr.name)) || null;
      if (/cloudflare/i.test(hostOrg || "")) behindCloudflare = true;
      if (ipr && ipr.abuseEmail) {
        const label = behindCloudflare
          ? (en ? "Cloudflare (CDN hiding the real host) — forward to origin" : "Cloudflare (CDN che host thật) — chuyển tới host gốc")
          : (en ? ("Hosting " + (hostOrg || ip) + " — request to REMOVE content/suspend") : ("Hosting " + (hostOrg || ip) + " — đề nghị GỠ nội dung/tạm ngừng"));
        add(ipr.abuseEmail, label, "takedown", "hosting");
      }
    }
  } catch (e) {}

  // APWG — blocklist trình duyệt (bảo vệ người dùng nhanh, KHÔNG thu hồi domain).
  add(APWG_EMAIL, en ? "APWG — add to browser blocklist" : "APWG — đưa vào blocklist trình duyệt", "blocklist", "blocklist");

  return { emails, behindCloudflare, ip, hostOrg, registrar };
}

// Cổng web bắt buộc điền tay — form có CAPTCHA/đăng nhập nên KHÔNG nền tảng nào
// (kể cả dịch vụ thương mại) gửi tự động qua API công khai được. Mục tùy chọn.
function webPortals(url, behindCloudflare, en) {
  const captcha = en ? "has CAPTCHA" : "form có CAPTCHA";
  const login = en ? "needs login" : "cần đăng nhập";
  const list = [
    { platform: "Google Safe Browsing", url: "https://safebrowsing.google.com/safebrowsing/report_phish/?url=" + encodeURIComponent(url), note: captcha, tier: "blocklist" },
    { platform: "Microsoft SmartScreen", url: "https://www.microsoft.com/en-us/wdsi/support/report-unsafe-site", note: captcha, tier: "blocklist" },
    { platform: "PhishTank", url: "https://www.phishtank.com/add_web_phish.php", note: login, tier: "blocklist" },
  ];
  // Cloudflare abuse: ưu tiên lên đầu nếu site nấp sau Cloudflare (giúp lộ/chuyển host gốc).
  list.unshift({
    platform: "Cloudflare Abuse",
    url: "https://abuse.cloudflare.com/",
    note: behindCloudflare
      ? (en ? "⚠ site hides behind Cloudflare — report to expose/forward origin" : "⚠ site đang nấp sau Cloudflare — báo để lộ/chuyển host gốc")
      : (en ? "only if the site uses Cloudflare" : "chỉ cần nếu site dùng Cloudflare"),
    tier: behindCloudflare ? "takedown" : "blocklist",
  });
  return list;
}

// Lá đơn tiếng Anh gọn cho blast (khi UI đang ở EN).
function englishLetter(d, brand, evidence, target) {
  const gambling = target === "scam";
  const lines = [
    "ABUSE REPORT",
    "",
    "Reported domain: " + d,
  ];
  if (brand && !gambling) lines.push("Impersonated brand: " + brand);
  lines.push("");
  if (gambling) {
    lines.push("The website at " + d + " is operating/promoting ILLEGAL GAMBLING and/or SCAM activity to defraud users.");
    lines.push("This violates the law and your Acceptable Use Policy.");
    lines.push("");
    lines.push("Requested action: please verify and REMOVE / SUSPEND the site, or LOCK the domain, urgently — users risk losing money while it stays online.");
  } else {
    lines.push("The website at " + d + " is impersonating our brand \"" + (brand || "our brand") + "\" to deceive users and collect their credentials/payments (phishing).");
    lines.push("");
    lines.push("Requested action: please verify and remove the content / suspend the service / lock the domain.");
  }
  lines.push("");
  lines.push("Evidence: " + (evidence || "(screenshots of the violating page vs the original; WHOIS/DNS records)"));
  lines.push("");
  lines.push("Contact: ____  (name / title / email / phone)");
  lines.push("");
  lines.push("Regards,");
  lines.push("(Brand owner's representative)");
  return lines.join("\n");
}

// user: { email, smtp } của người đang đăng nhập (gửi bằng danh tính của họ nếu có).
async function blast({ domain, brand, evidence, target, user, lang, emailOnly }) {
  const en = lang === "en";
  const d = cleanDomain(domain);
  const url = toUrl(domain);
  const results = [];
  if (!String(evidence || "").trim()) {
    const shot = await screenshot(url, { maxAttempts: 1 }).catch(() => null);
    evidence = evidenceText(shot, en) || evidence;
  }
  const letter = en
    ? englishLetter(d, brand, evidence, target || "scam")
    : reportLetter({ domain: d, brand: brand, evidence: evidence || "(đính kèm ảnh chụp màn hình trang vi phạm và trang gốc)", target: target || "scam" });

  // Tra đích + ưu tiên kênh THU HỒI (registrar/host) trước kênh blocklist.
  const t = await resolveTargets(d, en);
  const rank = (x) => (x.tier === "takedown" ? 0 : 1);
  const ordered = t.emails.slice().sort((a, b) => rank(a) - rank(b));

  // Email abuse desk (tự động qua SMTP) — takedown trước, blocklist sau.
  const subject = (target === "scam")
    ? ("Illegal gambling / scam site report: " + d)
    : ("Phishing / brand-impersonation report: " + d);
  const usePool = mailpool.configured();
  for (const tg of ordered) {
    if (!config.has.smtp && !usePool) { results.push({ platform: tg.label, channel: "email", tier: tg.tier, ok: false, skipped: true, reason: "chưa cấu hình SMTP" }); continue; }
    const prev = await recentlySent(d, tg.email);
    if (prev) {
      results.push({ platform: tg.label, channel: "email", tier: tg.tier, ok: false, skipped: true,
        reason: (en ? "already reported on " : "đã báo cáo ngày ") + prev.toISOString().slice(0, 10) + (en ? (" — waiting " + COOLDOWN_DAYS + " days to avoid spam") : (" — chờ " + COOLDOWN_DAYS + " ngày để tránh bị coi là spam")) });
      continue;
    }
    const r = usePool
      ? await mailpool.send({
          channel: tg.kind,
          to: tg.email,
          subject,
          text: letter,
          replyTo: (user && user.email) || undefined,
        }).catch((e) => ({ ok: false, reason: String((e && e.message) || e) }))
      : await sendAbuseEmail({
          to: tg.email, subject, text: letter,
          replyTo: (user && user.email) || undefined,
          from: user && user.email,
          smtp: user && user.smtp,
        }).catch((e) => ({ ok: false, reason: String((e && e.message) || e) }));
    if (r && r.ok) await markSent(d, tg.email);
    results.push({ platform: tg.label, channel: "email", tier: tg.tier, ok: !!(r && r.ok), reason: r && r.reason, mailbox: r && r.mailbox });
  }

  if (!emailOnly) {
    // VirusTotal (API) — aggregator/blocklist.
    const vt = await submitVirusTotal(url, d); vt.tier = "blocklist"; results.push(vt);

    // Netcraft (API) — blocklist chống lừa đảo.
    const nc = await submitNetcraft(url, (user && user.email) || "", "Illegal gambling / scam site — " + d); nc.tier = "blocklist"; results.push(nc);
  }

  return {
    ok: true, domain: d, letter,
    host: { ip: t.ip, org: t.hostOrg, registrar: t.registrar, behindCloudflare: t.behindCloudflare },
    results, portals: webPortals(url, t.behindCloudflare, en),
  };
}

module.exports = { blast };
