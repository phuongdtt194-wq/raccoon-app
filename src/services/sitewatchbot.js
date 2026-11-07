// BOT TELEGRAM RIÊNG CHO GIÁM SÁT WEBSITE
// - Token riêng: SITEWATCH_BOT_TOKEN (tạo bot mới qua @BotFather).
//   Không đặt -> cảnh báo vẫn gửi qua bot Raccoon chung (TELEGRAM_BOT_TOKEN), nhưng không có lệnh riêng.
// - Mỗi tài khoản Raccoon tự gắn Chat ID của mình ở trang "Giám sát domain".
//   Chat đó chỉ nhận cảnh báo & ra lệnh cho domain của ĐÚNG tài khoản đó.
//   Chat chưa gắn tài khoản chỉ dùng được /id (để lấy Chat ID), mọi lệnh khác bị lờ đi.
// - Webhook: PUBLIC_URL + /api/sitewatch/telegram (tự đăng ký khi server khởi động).

const config = require("../config");
const { fetchWithTimeout } = require("../util");
const { sendTelegram } = require("./telegram");

const HOOK_PATH = "/api/sitewatch/telegram";

function hasOwnBot() { return !!config.sitewatchBotToken; }
// Bộ hàm sitewatch gắn sẵn 1 tài khoản -> mọi lệnh chỉ chạm tới domain của tài khoản đó.
function scoped(owner) {
  const S = require("./sitewatch"); // require trễ để tránh vòng lặp module
  return {
    owner,
    list: () => S.list(owner), get: (d) => S.get(owner, d), addMany: (i, g) => S.addMany(owner, i, g),
    remove: (d) => S.remove(owner, d), checkOne: (d) => S.checkOne(owner, d, "telegram"), status: () => S.status(owner),
    runAll: (o) => S.runAll(Object.assign({}, o, { owner })), parseDomains: S.parseDomains, describe: S.describe,
  };
}
function ownerOf(chatId) { return require("./sitewatch").ownerForChat(chatId); }
function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

async function tg(method, body) {
  if (!hasOwnBot()) return { ok: false, reason: "Chưa cấu hình SITEWATCH_BOT_TOKEN" };
  try {
    const res = await fetchWithTimeout("https://api.telegram.org/bot" + config.sitewatchBotToken + "/" + method, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body || {}),
    }, 15000);
    const data = await res.json();
    if (!res.ok || !data.ok) return { ok: false, reason: (data && data.description) || ("HTTP " + res.status) };
    return { ok: true, result: data.result };
  } catch (e) { return { ok: false, reason: String(e && e.message || e) }; }
}

// Cắt tin dài (Telegram tối đa 4096 ký tự) theo dòng.
function chunk(text) {
  const out = []; let cur = "";
  String(text).split("\n").forEach((ln) => {
    if ((cur + ln + "\n").length > 3800) { out.push(cur); cur = ""; }
    cur += ln + "\n";
  });
  if (cur.trim()) out.push(cur);
  return out;
}

async function sendTo(chatId, text, buttons) {
  let last = { ok: false };
  const parts = chunk(text);
  for (let i = 0; i < parts.length; i++) {
    const btn = i === parts.length - 1 ? buttons : null;
    if (hasOwnBot()) {
      const body = { chat_id: chatId, text: parts[i], parse_mode: "HTML", disable_web_page_preview: true };
      if (btn && btn.length) body.reply_markup = { inline_keyboard: btn };
      last = await tg("sendMessage", body);
    } else {
      last = await sendTelegram(parts[i], chatId, btn);
    }
  }
  return last;
}

// Gửi cảnh báo tới các chat của 1 tài khoản.
async function sendToChats(list, text, buttons) {
  if (!list || !list.length) return { ok: false, reason: "no_chat" };
  let last = { ok: false };
  for (const c of list) last = await sendTo(c, text, buttons);
  return last;
}

const COMMANDS = [
  { command: "tinhtrang", description: "Tổng quan domain OK / đang lỗi · Overview: healthy vs problem domains" },
  { command: "loi", description: "Domain đang có vấn đề · List domains with problems" },
  { command: "check", description: "Kiểm tra ngay 1 domain · Check one domain now: /check abc.com" },
  { command: "quet", description: "Quét lại toàn bộ · Rescan all your domains now" },
  { command: "them", description: "Thêm domain · Add domains: /them a.com b.com #group" },
  { command: "xoa", description: "Bỏ giám sát · Stop monitoring: /xoa abc.com" },
  { command: "ds", description: "Danh sách domain · List monitored domains" },
  { command: "id", description: "Xem Chat ID · Show this chat's ID" },
  { command: "help", description: "Hướng dẫn · Help" },
];

async function setup() {
  if (!hasOwnBot()) return { ok: false, reason: "no_token" };
  let extra = [];
  try { extra = require("./defense/tg301").COMMANDS; } catch (e) { /* module chưa có */ }
  await tg("setMyCommands", { commands: COMMANDS.concat(extra) }).catch(() => {});
  if (!config.publicUrl) return { ok: false, reason: "Thiếu PUBLIC_URL nên chưa nhận được lệnh" };
  const r = await tg("setWebhook", {
    url: config.publicUrl + HOOK_PATH,
    secret_token: config.sitewatchWebhookSecret || undefined,
    allowed_updates: ["message", "callback_query"],
  });
  return r.ok ? { ok: true, url: config.publicUrl + HOOK_PATH } : r;
}

const LABEL = { flagged: "🚨 Gắn cờ", suspicious: "✅ OK", down: "🔌 Không truy cập", ok: "✅ OK", pending: "⏳ Chờ quét" };

function fmtTime(iso) {
  if (!iso) return "chưa quét";
  try { return new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour12: false }); } catch (e) { return iso; }
}

function targetText(s) {
  if (!s.target) return "chưa rõ";
  let h = "";
  try { h = new URL(s.target).hostname.replace(/^www\./, ""); } catch (e) {}
  const same = h === String(s.domain).replace(/^www\./, "");
  return (same ? "chính nó (" + s.target + ")" : s.target) + (s.targetBot ? " · Googlebot: " + s.targetBot : "");
}

function siteLine(sw, s) {
  return "• <b>" + esc(s.domain) + "</b>" + (s.group ? " [" + esc(s.group) + "]" : "") + " — " + LABEL[s.status] +
    (s.status !== "ok" && s.status !== "pending" ? "\n   " + esc(sw.describe(s)) + (s.since ? "\n   từ " + fmtTime(s.since) : "") : "");
}

function overview(sw) {
  const st = sw.status(); const c = st.summary;
  return "🦝 <b>Giám sát domain</b>\n" +
    "Tổng: <b>" + c.total + "</b> domain\n" +
    "🚨 Bị Google gắn cờ: <b>" + (c.flagged || 0) + "</b>\n" +
    "🔌 Không truy cập: <b>" + (c.down || 0) + "</b>\n" +
    "✅ Bình thường: <b>" + (c.ok || 0) + "</b>" + (c.pending ? "\n⏳ Chờ quét: <b>" + c.pending + "</b>" : "") + "\n\n" +
    (st.running ? "⏳ Đang quét…" : "Lần quét gần nhất: " + fmtTime(st.lastRun)) + " · tự quét mỗi " + st.intervalMin + " phút";
}

const MENU = [[{ text: "📊 Tình trạng", callback_data: "sw:tt" }, { text: "🚨 Domain lỗi", callback_data: "sw:loi" }, { text: "🔄 Quét ngay", callback_data: "sw:quet" }]];

function helpText() {
  return "🦝 <b>Bot giám sát domain · Domain monitoring bot</b>\n" +
    "Bot tự nhắn khi domain bị Google gắn cờ hoặc không truy cập được, và báo lại khi đã bình thường.\n" +
    "<i>Alerts you when a domain is flagged by Google or unreachable, and again when it recovers.</i>\n\n" +
    "/tinhtrang — tổng quan · <i>overview</i>\n" +
    "/loi — domain đang có vấn đề · <i>domains with problems</i>\n" +
    "/check abc.com — kiểm tra ngay 1 domain · <i>check one domain now</i>\n" +
    "/quet — quét lại toàn bộ · <i>rescan all</i>\n" +
    "/them a.com b.com #nhom — thêm domain · <i>add domains (group optional)</i>\n" +
    "/xoa abc.com — bỏ giám sát · <i>stop monitoring</i>\n" +
    "/ds [từ khoá] — danh sách domain · <i>list domains (optional filter)</i>\n" +
    "/id — Chat ID của chat này · <i>show this chat's ID</i>\n\n" +
    "<i>Lưu ý: bot KHÔNG tự kháng cáo Google. Khi bị gắn cờ, dọn mã độc trước rồi mới yêu cầu xem xét trong Search Console.\n" +
    "Note: the bot does NOT file Google appeals. Clean the site first, then request a review in Search Console.</i>";
}

async function runAndReport(sw, chatId) {
  if (sw.status().running) return sendTo(chatId, "⏳ Đang có lượt quét chạy rồi, kết quả sẽ báo ngay khi xong.");
  if (!sw.list().length) return sendTo(chatId, "Chưa có domain nào. Thêm bằng: <code>/them abc.com</code>");
  await sendTo(chatId, "🔄 Bắt đầu quét " + sw.list().length + " domain… (thường mất 1–3 phút)");
  const r = await sw.runAll({ trigger: "telegram" });
  if (!r.ok) return sendTo(chatId, "Không quét được: " + esc(r.reason || "lỗi"));
  return sendTo(chatId, "✔️ Quét xong trong " + Math.round((r.ms || 0) / 1000) + " giây.\n\n" + overview(sw), MENU);
}

async function problems(sw, chatId) {
  const order = { flagged: 0, suspicious: 1, down: 2 };
  const bad = sw.list().filter((s) => order[s.status] !== undefined).sort((a, b) => order[a.status] - order[b.status] || a.domain.localeCompare(b.domain));
  if (!bad.length) return sendTo(chatId, "✅ Không có domain nào đang gặp vấn đề (" + sw.list().length + " domain đang giám sát).", MENU);
  return sendTo(chatId, "🚨 <b>" + bad.length + " domain đang có vấn đề</b>\n\n" + bad.map((s) => siteLine(sw, s)).join("\n"), MENU);
}

async function handleCommand(sw, chatId, cmd, arg) {
  const reply = (t, b) => sendTo(chatId, t, b);
  switch (cmd) {
    case "start": case "help": case "menu":
      return reply(helpText(), MENU);
    case "tinhtrang": case "status": case "tt":
      return reply(overview(sw), MENU);
    case "loi": case "errors":
      return problems(sw, chatId);
    case "quet": case "scan":
      return runAndReport(sw, chatId);
    case "check": {
      const d = sw.parseDomains(arg)[0];
      if (!d) return reply("Gõ kèm tên miền, ví dụ: <code>/check abc.com</code>");
      if (!sw.get(d)) {
        sw.addMany([d]);
        await reply("➕ " + esc(d) + " chưa có trong danh sách — đã thêm vào giám sát. Đang kiểm tra…");
      } else await reply("🔎 Đang kiểm tra " + esc(d) + "…");
      const r = await sw.checkOne(d);
      if (!r.ok) return reply("Không kiểm tra được " + esc(d));
      const s = r.site;
      return reply(siteLine(sw, s) + "\nTrỏ về: " + esc(targetText(s)) + "\nKiểm tra lúc " + fmtTime(s.lastCheck) +
        (s.downCount && s.status !== "down" ? "\n(lần này không tải được trang — sẽ báo nếu lặp lại)" : ""));
    }
    case "them": case "add": {
      const gm = arg.match(/#(\S+)/);
      const group = gm ? gm[1].replace(/_/g, " ") : "";
      const r = sw.addMany(arg.replace(/#\S+/g, " "), group);
      if (!r.added.length && !r.existed.length) return reply("Không thấy tên miền hợp lệ. Ví dụ: <code>/them a.com b.com #BatDongSan</code>");
      let t = "➕ Đã thêm <b>" + r.added.length + "</b> domain" + (group ? " vào nhóm <b>" + esc(group) + "</b>" : "") + ".";
      if (r.existed.length) t += "\n(" + r.existed.length + " domain đã có sẵn" + (group ? ", đã cập nhật nhóm" : "") + ")";
      if (r.added.length) t += "\nGõ /quet để kiểm tra ngay, hoặc đợi lượt quét tự động.";
      return reply(t);
    }
    case "xoa": case "remove": case "del": {
      const ds = sw.parseDomains(arg);
      if (!ds.length) return reply("Gõ kèm tên miền, ví dụ: <code>/xoa abc.com</code>");
      const removed = ds.filter((d) => sw.remove(d));
      const missing = ds.filter((d) => removed.indexOf(d) < 0);
      return reply((removed.length ? "🗑 Đã bỏ giám sát: " + removed.map(esc).join(", ") : "") +
        (missing.length ? (removed.length ? "\n" : "") + "Không có trong danh sách: " + missing.map(esc).join(", ") : ""));
    }
    case "ds": case "list": {
      const q = arg.toLowerCase();
      const all = sw.list().filter((s) => !q || s.domain.indexOf(q) >= 0 || String(s.group || "").toLowerCase().indexOf(q) >= 0);
      if (!all.length) return reply(q ? "Không có domain nào khớp “" + esc(arg) + "”." : "Chưa có domain nào. Thêm bằng: <code>/them abc.com</code>");
      const icon = { flagged: "🚨", suspicious: "⚠️", down: "🔌", ok: "✅", pending: "⏳" };
      return reply("📋 <b>" + all.length + " domain</b>" + (q ? " khớp “" + esc(arg) + "”" : "") + ":\n" +
        all.map((s) => icon[s.status] + " " + esc(s.domain) + (s.group ? " · " + esc(s.group) : "")).join("\n"));
    }
    default:
      return reply("Không hiểu lệnh này. Gõ /help để xem danh sách lệnh.");
  }
}

// Xử lý update từ webhook của bot riêng.
async function handleUpdate(update) {
  // Lệnh 301 qua Telegram (dùng chung với bot Raccoon) — chỉ khi bot riêng đang bật
  if (hasOwnBot()) {
    let tg301 = null;
    try { tg301 = require("./defense/tg301"); } catch (e) { /* module chưa có */ }
    if (tg301 && await tg301.handle(update, {
      send: (chatId, text, buttons) => sendTo(chatId, text, buttons),
      answer: (id, text) => tg("answerCallbackQuery", { callback_query_id: id, text: text || "" }),
      edit: (chatId, msgId, text) => tg("editMessageText", { chat_id: chatId, message_id: msgId, text, parse_mode: "HTML", disable_web_page_preview: true }),
    })) return;
  }
  if (update.callback_query) {
    const q = update.callback_query;
    const chatId = q.message && q.message.chat && q.message.chat.id;
    tg("answerCallbackQuery", { callback_query_id: q.id }).catch(() => {});
    const o = chatId ? ownerOf(chatId) : null;
    if (o === null) return;
    const map = { "sw:tt": "tinhtrang", "sw:loi": "loi", "sw:quet": "quet" };
    if (map[q.data]) return handleCommand(scoped(o), chatId, map[q.data], "");
    return;
  }
  const msg = update.message;
  if (!msg || !msg.text || !msg.chat) return;
  const chatId = msg.chat.id;
  const owner = ownerOf(chatId);
  const isAllowed = () => owner !== null;
  const m = String(msg.text).trim().match(/^\/([a-zA-Z0-9_]+)(?:@\w+)?\s*([\s\S]*)$/);
  if (!m) {
    if (isAllowed() && msg.chat.type === "private") return sendTo(chatId, "Gõ /help để xem các lệnh.", MENU);
    return;
  }
  const cmd = m[1].toLowerCase(); const arg = (m[2] || "").trim();
  if (cmd === "id" || cmd === "myid" || (cmd === "start" && !isAllowed())) {
    return sendTo(chatId, "🦝 Chat ID của chat này: <code>" + chatId + "</code>\n" +
      (isAllowed() ? "Chat này đã gắn với tài khoản Raccoon <b>" + esc(owner || "mặc định") + "</b>." :
        "Đăng nhập Raccoon › Giám sát domain › dán số này vào ô “Telegram Chat ID” rồi bấm Lưu để nhận cảnh báo cho domain của bạn."));
  }
  if (!isAllowed()) return; // chat chưa gắn tài khoản: im lặng
  try { await handleCommand(scoped(owner), chatId, cmd, arg); }
  catch (e) { await sendTo(chatId, "Lỗi: " + esc(e && e.message || e)); }
}

function info() {
  return { ownBot: hasOwnBot(), webhook: hasOwnBot() && !!config.publicUrl };
}

// Gửi tin thử tới chat của 1 tài khoản (nút "Gửi thử" trên web).
async function testChats(list) {
  return sendToChats(list, "🦝 Raccoon · Giám sát domain: kết nối Telegram thành công. Cảnh báo cho domain của bạn sẽ gửi về đây.");
}

module.exports = { sendToChats, testChats, setup, handleUpdate, info, HOOK_PATH };
