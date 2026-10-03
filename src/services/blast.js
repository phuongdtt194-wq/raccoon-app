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
const { fetchWithTimeout, cleanDomain } = require("../util");
const { lookupRdap } = require("./rdap");
const { lookupRegistrar } = require("../registrars");
const { sendAbuseEmail } = require("./mailer");
const { reportLetter } = require("./letters");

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

// Tra địa chỉ abuse NGAY LÚC GỬI từ WHOIS (không lấy từ nội dung ngoài).
async function resolveAbuseEmails(domain) {
  const out = [];
  try {
    const rdap = await lookupRdap(domain);
    if (rdap && rdap.abuseEmail) out.push(rdap.abuseEmail);
    const reg = lookupRegistrar(rdap && rdap.registrar);
    if (reg && reg.abuse) out.push(reg.abuse);
  } catch (e) {}
  return out;
}

// Cổng web CÒN LẠI bắt buộc điền tay — các form này có CAPTCHA/đăng nhập nên
// KHÔNG nền tảng nào (kể cả dịch vụ thương mại) gửi tự động qua API công khai được.
// Để mục tùy chọn, không phải bước bắt buộc.
function webPortals(url) {
  return [
    { platform: "Google Safe Browsing", url: "https://safebrowsing.google.com/safebrowsing/report_phish/?url=" + encodeURIComponent(url), note: "form có CAPTCHA" },
    { platform: "Cloudflare Abuse", url: "https://abuse.cloudflare.com/phishing", note: "form có CAPTCHA" },
    { platform: "PhishTank", url: "https://www.phishtank.com/add_web_phish.php", note: "cần đăng nhập" },
    { platform: "Microsoft SmartScreen", url: "https://www.microsoft.com/en-us/wdsi/support/report-unsafe-site", note: "form có CAPTCHA" },
  ];
}

// user: { email, smtp } của người đang đăng nhập (gửi bằng danh tính của họ nếu có).
async function blast({ domain, brand, evidence, target, user }) {
  const d = cleanDomain(domain);
  const url = toUrl(domain);
  const results = [];
  const letter = reportLetter({ domain: d, brand: brand || "(thương hiệu của chúng tôi)", evidence: evidence || "(đính kèm ảnh chụp màn hình trang vi phạm và trang gốc)", target: target || "scam" });

  // 1) VirusTotal (API) — buộc mọi engine quét lại.
  results.push(await submitVirusTotal(url, d));

  // 2) Netcraft (API) — nguồn chống lừa đảo lớn, gửi tự động.
  const reporterEmail = (user && user.email) || "";
  results.push(await submitNetcraft(url, reporterEmail, "Brand impersonation / phishing / scam — " + d));

  // 3) Email abuse desk (tự động qua SMTP): registrar (WHOIS) + APWG.
  const toSet = new Set();
  (await resolveAbuseEmails(d)).forEach((e) => { if (e && e.indexOf("@") > 0) toSet.add(String(e).toLowerCase()); });
  toSet.add(APWG_EMAIL);
  const subject = "Phishing/scam report: " + d;
  for (const to of toSet) {
    if (!config.has.smtp) { results.push({ platform: to, channel: "email", ok: false, skipped: true, reason: "chưa cấu hình SMTP" }); continue; }
    const r = await sendAbuseEmail({
      to, subject, text: letter,
      replyTo: (user && user.email) || undefined,
      from: user && user.email,
      smtp: user && user.smtp,
    }).catch((e) => ({ ok: false, reason: String((e && e.message) || e) }));
    results.push({ platform: to === APWG_EMAIL ? ("APWG — " + to) : to, channel: "email", ok: !!(r && r.ok), reason: r && r.reason });
  }

  return { ok: true, domain: d, letter, results, portals: webPortals(url) };
}

module.exports = { blast };
