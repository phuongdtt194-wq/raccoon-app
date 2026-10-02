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

// Gửi email báo cáo abuse tới registrar/host. Đây là kênh gửi TRỰC TIẾP hợp lệ.
async function sendAbuseEmail({ to, subject, text, replyTo }) {
  const t = getTransport();
  if (!t) return { ok: false, reason: "Chưa cấu hình SMTP" };
  if (!to || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return { ok: false, reason: "Địa chỉ nhận không hợp lệ" };
  try {
    const info = await t.sendMail({
      from: config.smtp.from,
      to,
      subject: subject || "Abuse report",
      text: text || "",
      replyTo: replyTo || undefined,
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
