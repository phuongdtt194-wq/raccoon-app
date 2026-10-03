const nodemailer = require("nodemailer");
const config = require("../config");

let transporter = null;
function getTransport() {
  if (!config.has.smtp) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: { user: config.smtp.user, pass: config.smtp.pass },
    });
  }
  return transporter;
}

// Tạo transporter riêng cho SMTP của một user (gửi bằng chính hòm thư của họ).
function userTransport(smtp) {
  if (!smtp || !smtp.host || !smtp.user || !smtp.pass) return null;
  return nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port || 465,
    secure: smtp.secure !== false,
    auth: { user: smtp.user, pass: smtp.pass },
  });
}

// Gửi email báo cáo abuse tới registrar/host. Đây là kênh gửi TRỰC TIẾP hợp lệ.
// Tuỳ chọn:
//  - smtp: cấu hình SMTP riêng của user -> gửi bằng hòm thư của họ.
//  - from / replyTo: ghi đè người gửi / địa chỉ phản hồi (vd email của user đăng nhập).
async function sendAbuseEmail({ to, subject, text, replyTo, from, smtp }) {
  const useUserSmtp = !!(smtp && smtp.host);
  const t = useUserSmtp ? userTransport(smtp) : getTransport();
  if (!t) return { ok: false, reason: "Chưa cấu hình SMTP" };
  if (!to || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return { ok: false, reason: "Địa chỉ nhận không hợp lệ" };
  // Nếu gửi qua SMTP chung thì from PHẢI là tài khoản đã xác thực (tránh bị chặn giả mạo);
  // email của user được đặt vào replyTo. Nếu gửi qua SMTP riêng của user thì from = họ.
  const fromAddr = useUserSmtp ? (smtp.from || smtp.user) : config.smtp.from;
  try {
    const info = await t.sendMail({
      from: fromAddr,
      to,
      subject: subject || "Abuse report",
      text: text || "",
      replyTo: replyTo || (useUserSmtp ? undefined : from) || undefined,
    });
    return { ok: true, messageId: info.messageId, accepted: info.accepted };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

async function verify() {
  const t = getTransport();
  if (!t) return { ok: false, reason: "Chưa cấu hình SMTP" };
  try { await t.verify(); return { ok: true }; }
  catch (e) { return { ok: false, error: String(e && e.message || e) }; }
}

module.exports = { sendAbuseEmail, verify };
