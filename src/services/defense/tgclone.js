// Lệnh clone qua Telegram: /clone301 a.com - b.com (clone + 301), /clone a.com - b.com (chỉ clone). Nhiều cặp: mỗi dòng 1 cặp.
// Ai trong nhóm đã liên kết cũng ra lệnh được, đúng cú pháp là chạy. Xoá droplet không có lệnh ở đây — chỉ làm trên web.
const store = require("./store");
const clone = require("./clone");

const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const HELP = "<code>/clone301 a.com - b.com</code> — clone a sang b rồi 301 a → b\n<code>/clone a.com - b.com</code> — chỉ clone";
const COMMANDS = [
  { command: "clone301", description: "Clone + 301: /clone301 a.com - b.com" },
  { command: "clone", description: "Chỉ clone: /clone a.com - b.com" },
];

// Trả về true nếu là lệnh clone (đã xử lý)
async function handle(msg, io) {
  const m = String(msg.text || "").trim().match(/^[/#](clone301|clone)(?:@\w+)?(?:\s+([\s\S]*))?$/i);
  if (!m) return false;
  const chatId = msg.chat.id;
  const link = await store.tgFind(chatId, msg.from.id);
  if (!link) { await io.send(chatId, "⚠️ Nhóm/chat này chưa liên kết Raccoon. Tạo mã trên web rồi gửi <code>/lienket MÃ</code>."); return true; }
  const text = (m[2] || "").trim();
  if (!text) { await io.send(chatId, HELP); return true; }
  const mode = m[1].toLowerCase() === "clone" ? "clone" : "both";
  const who = msg.from.username ? "@" + msg.from.username : [msg.from.first_name, msg.from.last_name].filter(Boolean).join(" ") || "Telegram";
  try {
    const p = await clone.preview(link.owner, { mode, text });
    // Không có bước xem trước trên Telegram → đích đã có droplet thì không chạy (tránh gõ ngược đè web đang chạy, tạo thừa máy)
    p.rows.forEach((r) => { if (!r.issues.length && r.exists) r.issues.push({ vi: "đích đã có droplet " + r.newName + " (" + r.exists.join(", ") + "). Muốn clone đè thì chạy trên web" }); });
    const ok = p.rows.filter((r) => !r.issues.length), bad = p.rows.filter((r) => r.issues.length);
    let t = "";
    if (ok.length) {
      await clone.start(link.owner, { mode, text: ok.map((r) => r.src + " " + r.dst).join("\n") }, "Telegram " + who);
      t = "⏳ <b>Đang " + (mode === "both" ? "clone + 301" : "clone") + "</b> (khoảng 5–7 phút)\n" + ok.map((r) => "• <code>" + esc(r.src) + "</code> → <code>" + esc(r.dst) + "</code>").join("\n") +
        "\n💵 Thêm " + ok.reduce((s, r) => s + (r.droplet.price || 0), 0) + " USD/tháng";
    }
    if (bad.length) t += (t ? "\n\n" : "") + "❌ <b>Không chạy</b>:\n" + bad.slice(0, 20).map((r) => "• " + (r.src && r.dst ? "<code>" + esc(r.src) + "</code> → <code>" + esc(r.dst) + "</code>" : "Dòng " + r.line) + ": " + esc(r.issues[0].vi)).join("\n");
    await io.send(chatId, t);
  } catch (e) { await io.send(chatId, "❌ " + esc(e.vi || e.message)); }
  return true;
}

module.exports = { handle, HELP, COMMANDS };
