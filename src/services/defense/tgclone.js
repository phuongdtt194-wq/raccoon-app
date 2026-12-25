// Lệnh clone qua Telegram: /clone301 a.com - b.com (clone + 301), /clone a.com - b.com (chỉ clone). Nhiều cặp: mỗi dòng 1 cặp.
// Ai trong nhóm đã liên kết cũng ra lệnh được, đúng cú pháp là chạy. Xoá droplet không có lệnh ở đây — chỉ làm trên web.
const store = require("./store");
const clone = require("./clone");

const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const HELP = "<code>/clone301 a.com - b.com</code> — clone a sang b rồi 301 a → b\n<code>/clone a.com - b.com</code> — chỉ clone\n<code>/subdomain a.com - m.a.com</code> — đổi tên web ngay trên máy cũ, không tạo máy\n<code>/wp a.com</code> — tạo web WordPress mới cho a.com\n<code>/upgrade a.com</code> — nâng CPU/RAM máy đang chạy a.com lên 1 bậc (<code>/upgrade a.com 4-8</code> = 4 vCPU, 8 GB)\n<code>/downgrade a.com</code> — hạ xuống 1 bậc\n<code>/id a.com</code> — ép Google index các page của a.com (gồm trang chủ)\n<code>/idh a.com</code> — chỉ ép index trang chủ a.com\n<code>/au a.com</code> — tối ưu trọn gói: thêm GSC, gửi sitemap, ép index toàn bộ page";
const COMMANDS = [
  { command: "clone301", description: "Clone + 301: /clone301 a.com - b.com" },
  { command: "clone", description: "Chỉ clone: /clone a.com - b.com" },
  { command: "subdomain", description: "Đổi sang subdomain, không tạo máy: /subdomain a.com - m.a.com" },
  { command: "upgrade", description: "Nâng CPU/RAM máy: /upgrade a.com" },
  { command: "au", description: "Tối ưu: GSC + sitemap + ép index: /au a.com" },
  { command: "idh", description: "Chỉ ép index trang chủ: /idh a.com" }, // /id nằm sẵn trong danh sách lệnh của bot
  { command: "downgrade", description: "Hạ CPU/RAM máy: /downgrade a.com" },
  { command: "wp", description: "Tạo web WordPress mới: /wp a.com" },
];

// Tên đích, kiểu, DNS, droplet — dùng cho tin nhắn lúc bắt đầu và lúc xong
function detail(r, ip) {
  return "    Kiểu: " + (r.kind === "sub" ? "subdomain của " + esc(r.zone) : "domain mới") + "\n    DNS: " + r.dns.map((n) => "A <code>" + esc(n) + "</code>").join(", ") + " → " + esc(ip || "IP máy mới") + "\n    Droplet: <code>" + esc(r.newName) + "</code>" + (r.droplet && r.rename !== undefined ? " (máy đang chạy" + (r.rename ? ", đổi tên từ " + esc(r.droplet.name) : "") + ")" : "");
}
const HOST = "[a-z0-9][a-z0-9.-]*\\.[a-z]{2,}";
const PAIR = new RegExp(HOST + "[\\s\\S]*?[\\s,;>→–—-]" + "[\\s\\S]*?" + HOST, "i");
const { html } = require("./explain");
const guide = (why) => "❌ <b>Lệnh chưa chạy</b>\n<b>Lý do:</b> " + why + "\n<b>Cú pháp đúng:</b>\n" + HELP + "\n<code>/301 a.com - b.com</code> — chỉ 301";

// Gõ gần đúng: không đoán để chạy (tốn tiền tạo máy), nhưng phải nói rõ sai ở đâu
function nearMiss(text) {
  const first = text.split(/\s+/)[0];
  if (/^[/#](clo?n?e?|colne|clnoe|cloen|clone.+|sub|subdomai.*|subdomian.*|301[-_]?clone.*|clone[-_]301.*)$/i.test(first)) return "không có lệnh “" + esc(first) + "”.";
  if (/^[/#](wpp|wps|wordpress|wp[-_].*|newwp|taowp|tao-?web)$/i.test(first)) return "không có lệnh “" + esc(first) + "”.";
  if (/^wp$/i.test(first) && new RegExp("^wp\\s+" + HOST + "\\s*$", "i").test(text)) return "thiếu dấu / ở đầu lệnh.";
  if (/^[/#](up|upgra.*|upgarde.*|nang-?cap|down|downg.*|ha-?cap|resize)$/i.test(first)) return "không có lệnh “" + esc(first) + "”.";
  if (/^(up|down)grade$/i.test(first) && new RegExp("^\\w+\\s+" + HOST + "(\\s+\\d+-\\d+)?\\s*$", "i").test(text)) return "thiếu dấu / ở đầu lệnh.";
  if (/^[/#](ep[-_]?index.*|indexing|indexh|indx|idex|speedyindex|id[-_]?home|id[-_]h|ihd|hid|ua|auto|toi-?uu|gsc)$/i.test(first)) return "không có lệnh “" + esc(first) + "”.";
  if (/^(index|idh?|au)$/i.test(first) && new RegExp("^\\w+\\s+" + HOST + "\\s*$", "i").test(text)) return "thiếu dấu / ở đầu lệnh.";
  if (/^[/#]\s+(clone|301|wp\b|upgrade|downgrade|index|idh?\b|au\b)/i.test(text)) return "có dấu cách sau dấu /.";
  if (/^(clone301|clone|301)\b/i.test(first) && PAIR.test(text)) return "thiếu dấu / ở đầu lệnh.";
  return null;
}

// /upgrade, /downgrade: mỗi dòng "a.com" hoặc "a.com 4-8"
async function resize(owner, text, dir, who) {
  const good = [], bad = [];
  for (const line of text.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, 10)) {
    try {
      const p = line.split(/\s+/), host = p[0].toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
      if (p.length > 2 || (p[1] && !/^\d+-\d+$/.test(p[1]))) throw { vi: "Cấu hình phải viết dạng vCPU-RAM, vd 4-8" };
      const d = await clone.dropletOf(owner, host), z = await clone.pickSize(owner, d, p[1] || dir);
      if (p[1] && (dir === "up") !== (z.price > d.price)) throw { vi: "Cấu hình " + p[1] + (dir === "up" ? " thấp hơn máy hiện tại, dùng /downgrade" : " cao hơn máy hiện tại, dùng /upgrade") };
      good.push({ host, d, z, open: await clone.exposed(owner, host) });
    } catch (e) { bad.push({ line, e }); }
  }
  let t = "";
  if (good.length) {
    await clone.startResize(owner, good.map((g) => ({ id: g.d.id, size: g.z.size })), "Telegram " + who);
    t = "⏳ <b>Đang " + (dir === "up" ? "nâng" : "hạ") + " cấu hình</b>\n" + good.map((g) => "• <code>" + esc(g.host) + "</code> (" + esc(g.d.ip) + ")\n    " + g.d.vcpus + " vCPU · " + g.d.memory / 1024 + " GB → <b>" + g.z.vcpus + " vCPU · " + g.z.memory / 1024 + " GB</b>\n    Giá: " + g.d.price + " → " + g.z.price + " USD/tháng" +
      (g.open && dir === "up" ? "\n    ⚠️ Domain đang DNS only nên Cloudflare không chặn DDoS cho máy này. Đang bị tấn công thì bật proxy và Under Attack Mode ở DDOS Defense, riêng nâng máy không đủ." : "")).join("\n") + "\n⚠️ Máy phải tắt để đổi, web ngừng vài phút. IP và dữ liệu giữ nguyên.";
  }
  if (bad.length) t += (t ? "\n\n" : "") + "❌ <b>" + (good.length ? "Không chạy " + bad.length + " dòng" : "Lệnh chưa chạy") + "</b>\n" + bad.map((b) => "<code>" + esc(b.line.slice(0, 120)) + "</code>\n" + html(b.e)).join("\n\n");
  return t;
}

// /id: gửi các page của domain sang SpeedyIndex, /idh: chỉ trang chủ. Không có bước xem trước nên các giới hạn đều chặn như trên web.
async function index(owner, text, who, home) {
  const { p, res } = await require("./indexer").run(owner, text.split(/\s+/), "Telegram " + who, "telegram", home);
  const bad = p.rows.filter((r) => r.issues.length);
  let t = "";
  if (res) {
    const ok = res.tasks.filter((x) => x.taskId), no = res.tasks.filter((x) => !x.taskId);
    if (ok.length) t = "✅ <b>Đã gửi ép index " + res.urls + (home ? " trang chủ" : " page") + "</b>\n" + ok.map((x) => { const r = p.rows.find((y) => y.domain === x.domain); return "• <code>" + esc(x.domain) + "</code>" + (home ? "" : ": " + x.urls.length + " page") + (r.skipped ? " (bỏ qua " + r.skipped + " page đã gửi trong 7 ngày)" : "") + r.warns.map((w) => "\n    ⚠️ " + esc(w.vi)).join(""); }).join("\n") +
      "\n🪙 Dùng " + res.tokens + " token" + (res.exact ? "" : " (ước tính)") + (res.balance === null ? "" : ", còn " + res.balance) + "\nSau 7 ngày bot báo " + (home ? "trang chủ" : "page") + " nào đã index.";
    if (no.length) t += (t ? "\n\n" : "") + "❌ <b>Chưa gửi được</b>\n" + no.map((x) => "<code>" + esc(x.domain) + "</code>\n" + html(x.error)).join("\n");
  } else if (p.blocks.length) t = "❌ <b>Lệnh chưa chạy</b>, chưa gửi gì\n" + p.blocks.map((b) => html(b)).join("\n");
  if (bad.length) t += (t ? "\n\n" : "") + "❌ <b>" + (t ? "Không gửi " + bad.length + " domain" : "Lệnh chưa chạy") + "</b>\n" + bad.slice(0, 20).map((r) => "<code>" + esc(r.domain) + "</code>\n" + html(r.issues[0])).join("\n\n");
  return t;
}

// /au: chạy đủ quy trình tối ưu, mỗi domain báo xong một tin riêng
async function optimize(owner, text, who) {
  const r = await require("./gsc").optimize(owner, text, "Telegram " + who);
  let t = "";
  if (r.ok.length) t = "⏳ <b>Đang tối ưu " + r.ok.length + " web</b>\n" + r.ok.map((d) => "• <code>" + esc(d) + "</code>").join("\n") + "\nCác bước: thêm GSC → gửi sitemap → ép index toàn bộ page (100 token mỗi page).\nThường mất vài phút, xong web nào bot báo web đó.";
  if (r.bad.length) t += (t ? "\n\n" : "") + "❌ <b>" + (r.ok.length ? "Không chạy " + r.bad.length + " domain" : "Lệnh chưa chạy") + "</b>\n" + r.bad.slice(0, 20).map((x) => "<code>" + esc(x.domain) + "</code>\n" + html(x.error)).join("\n\n");
  return t;
}

// Trả về true nếu là lệnh clone (đã xử lý)
async function handle(msg, io) {
  const raw = String(msg.text || "").trim();
  const m = raw.match(/^[/#](clone301|clone|subdomain|wp|upgrade|downgrade|index|idh|id|au)(?:@\w+)?(?:\s+([\s\S]*))?$/i);
  const idx = m && /^(index|idh?)$/i.test(m[1]), home = idx && /^idh$/i.test(m[1]); // /index là tên cũ của /id, vẫn nhận
  const near = m ? null : nearMiss(raw);
  if (!m && !near) return false;
  const chatId = msg.chat.id;
  try {
    const link = await store.tgFind(chatId, msg.from.id);
    if (!link && m && /^id$/i.test(m[1]) && !(m[2] || "").trim()) return false; // chat chưa liên kết gõ /id để lấy Chat ID
    if (!link) {
      if (m) await io.send(chatId, "❌ <b>Lệnh chưa chạy</b>\n<b>Lý do:</b> nhóm/chat này chưa liên kết với Raccoon\n<b>Cách xử lý:</b> vào web Raccoon › Kết nối Cloudflare › Telegram bấm <b>Tạo mã liên kết</b>, rồi gửi <code>/lienket MÃ</code> vào đây");
      return !!m;
    }
    if (near) { await io.send(chatId, guide(near)); return true; }
    const text = (m[2] || "").trim();
    if (!text && /^id$/i.test(m[1])) { await io.send(chatId, "<code>/id a.com</code> — ép index các page (gồm trang chủ)\n<code>/idh a.com</code> — chỉ ép index trang chủ\nChat ID của chat này: <code>" + esc(chatId) + "</code>"); return true; }
    if (!text) { await io.send(chatId, guide(/^au$/i.test(m[1]) ? "chưa ghi domain cần tối ưu." : idx ? "chưa ghi domain cần ép index." : /grade$/i.test(m[1]) ? "chưa ghi domain cần đổi cấu hình máy." : /^wp$/i.test(m[1]) ? "chưa ghi domain cần tạo web." : "chưa ghi domain nguồn và đích.")); return true; }
    if (m[1].toLowerCase() === "clone" && /^301\s/.test(text)) { await io.send(chatId, guide("có dấu cách giữa “clone” và “301”, viết liền là /clone301.")); return true; }
    const mode = { clone: "clone", clone301: "both", subdomain: "sub", wp: "wp" }[m[1].toLowerCase()];
    const who = msg.from.username ? "@" + msg.from.username : [msg.from.first_name, msg.from.last_name].filter(Boolean).join(" ") || "Telegram";
    if (/^au$/i.test(m[1])) { await io.send(chatId, await optimize(link.owner, text, who)); return true; }
    if (idx) { await io.send(chatId, await index(link.owner, text, who, home)); return true; }
    if (/grade$/i.test(m[1])) { await io.send(chatId, await resize(link.owner, text, /^up/i.test(m[1]) ? "up" : "down", who)); return true; }
    const p = await clone.preview(link.owner, { mode, text });
    // Không có bước xem trước trên Telegram → đích đã có droplet thì không chạy (tránh gõ ngược đè web đang chạy, tạo thừa máy)
    p.rows.forEach((r) => { if (!r.issues.length && r.exists) r.issues.push({ vi: "đích đã có droplet " + r.newName + " (" + r.exists.join(", ") + ")" }); else if (!r.issues.length && r.live) r.issues.push({ vi: "Domain này đang được dùng (" + r.live + ")" }); });
    const ok = p.rows.filter((r) => !r.issues.length), bad = p.rows.filter((r) => r.issues.length);
    let t = "";
    if (ok.length) {
      await clone.start(link.owner, { mode, text: ok.map((r) => (r.src ? r.src + " " : "") + r.dst).join("\n") }, "Telegram " + who);
      t = "⏳ <b>Đang " + (mode === "both" ? "clone + 301" : mode === "sub" ? "đổi sang subdomain" : mode === "wp" ? "tạo web WordPress" : "clone") + "</b> (khoảng " + (mode === "sub" ? "1–3" : mode === "wp" ? "2–3" : "3–5") + " phút)\n" + ok.map((r) => "• " + (r.src ? "<code>" + esc(r.src) + "</code> → " : "") + "<code>" + esc(r.dst) + "</code>\n" + detail(r, mode === "sub" ? r.droplet.ip : "") + (r.hosts ? "\n    301: " + r.hosts.map((n) => "<code>" + esc(n) + "/*</code>").join(", ") + " → <code>https://" + esc(r.dst) + "/$1</code>" : "") + (mode === "wp" ? "\n    Máy: " + esc(r.droplet.vcpus + " vCPU · " + r.droplet.memory / 1024 + " GB · " + r.droplet.region) : "") + r.warns.map((w) => "\n    ⚠️ " + esc(w.vi)).join("")).join("\n") +
        (mode === "sub" ? "\n💵 Không tốn thêm tiền" : "\n💵 Thêm " + ok.reduce((s, r) => s + (r.droplet.price || 0), 0) + " USD/tháng");
    }
    if (bad.length) {
      const lines = text.split(/\r?\n/);
      t += (t ? "\n\n" : "") + "❌ <b>" + (ok.length ? "Không chạy " + bad.length + " dòng" : "Lệnh chưa chạy") + "</b>\n" + bad.slice(0, 20).map((r) =>
        (r.src && r.dst ? "<code>" + esc(r.src) + "</code> → <code>" + esc(r.dst) + "</code>" : "<code>" + esc((lines[r.line - 1] || "").trim().slice(0, 120)) + "</code>") + "\n" + r.issues.map((i) => html(i)).filter((x, i, a) => a.indexOf(x) === i).join("\n") +
        (r.near && r.near.length ? "\n<b>Tên gần giống đang có:</b> " + esc(r.near.join(", ")) : "")).join("\n\n") + (bad.length > 20 ? "\n… và " + (bad.length - 20) + " dòng khác" : "");
    }
    await io.send(chatId, t);
  } catch (e) { console.error("tgclone:", e.message); await io.send(chatId, "❌ <b>Lệnh chưa chạy</b>\n" + html(e)); }
  return true;
}

module.exports = { detail, handle, HELP, COMMANDS };
