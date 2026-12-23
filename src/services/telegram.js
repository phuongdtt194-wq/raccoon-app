// Gửi thông báo & nhận lệnh duyệt từ Telegram bot.
// Cần TELEGRAM_BOT_TOKEN (tạo qua @BotFather) và một chat id mặc định
// (TELEGRAM_CHAT_ID) — mỗi chiến dịch có thể ghi đè chat id riêng.
// Hỗ trợ nút bấm (inline keyboard) để DUYỆT -> gửi báo cáo ngay trên Telegram.

const config = require("../config");
const { fetchWithTimeout } = require("../util");

function api(method) { return "https://api.telegram.org/bot" + config.telegramBotToken + "/" + method; }

async function tg(method, body) {
  if (!config.telegramBotToken) return { ok: false, reason: "Chưa cấu hình TELEGRAM_BOT_TOKEN" };
  try {
    const res = await fetchWithTimeout(api(method), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body || {}),
    }, 12000);
    const data = await res.json();
    if (!res.ok || !data.ok) return { ok: false, reason: (data && data.description) || ("HTTP " + res.status) };
    return { ok: true, result: data.result };
  } catch (e) {
    return { ok: false, reason: String(e && e.message || e) };
  }
}

// text + nút bấm tuỳ chọn. buttons = [[{text, callback_data?|url?}], ...]
async function sendTelegram(text, chatId, buttons) {
  const chat = chatId || config.telegramChatId;
  if (!config.telegramBotToken || !chat) return { ok: false, reason: "Chưa cấu hình Telegram (TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID)" };
  const body = { chat_id: chat, text: text, parse_mode: "HTML", disable_web_page_preview: true };
  if (buttons && buttons.length) body.reply_markup = { inline_keyboard: buttons };
  return tg("sendMessage", body);
}

async function answerCallback(id, text) {
  return tg("answerCallbackQuery", { callback_query_id: id, text: text || "", show_alert: false });
}

async function editMessageText(chatId, messageId, text) {
  return tg("editMessageText", { chat_id: chatId, message_id: messageId, text: text, parse_mode: "HTML", disable_web_page_preview: true });
}

// Đăng ký webhook để Telegram đẩy lệnh bấm nút về server.
// Nhận cả nút bấm (callback_query) lẫn LỆNH TEXT (message: /quet, /baocao, /ds).
async function setWebhook(url, secret) {
  return tg("setWebhook", { url: url, secret_token: secret || undefined, allowed_updates: ["callback_query", "message"] });
}

function tg301Commands() { try { return require("./defense/tg301").COMMANDS; } catch (e) { return []; } }

// Đăng ký menu lệnh hiện khi gõ "/" trong Telegram.
async function setCommands() {
  return tg("setMyCommands", { commands: [
    { command: "quet", description: "Quét chiến dịch (kèm tên, bỏ trống = tất cả)" },
    { command: "baocao", description: "Gửi đồng loạt báo cáo cho domain lạ mới" },
    { command: "ds", description: "Danh sách chiến dịch & số domain mới" },
    { command: "id", description: "Ép index các page: /id a.com (gõ /id trống: xem Chat ID)" },
    { command: "help", description: "Hướng dẫn" },
  ].concat(tg301Commands()) });
}

// Thông tin bot (username) để hiển thị cho người dùng biết nhắn cho bot nào. Cache 10 phút.
let meCache = null, meAt = 0;
async function getBotInfo() {
  if (!config.telegramBotToken) return { ok: false, reason: "Chưa cấu hình TELEGRAM_BOT_TOKEN" };
  if (meCache && Date.now() - meAt < 600000) return meCache;
  const r = await tg("getMe", {});
  if (r.ok) { meCache = { ok: true, username: r.result.username, name: r.result.first_name }; meAt = Date.now(); return meCache; }
  return r;
}

module.exports = { sendTelegram, answerCallback, editMessageText, setWebhook, setCommands, getBotInfo };
