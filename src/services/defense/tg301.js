// LỆNH 301 QUA TELEGRAM
// - Liên kết: người dùng tạo mã 1 lần trên web (Bảo vệ › Kết nối Cloudflare › Telegram), gửi "/lienket MÃ" cho bot.
//   Raccoon lưu cặp (chat, người gửi) → tài khoản. Trong nhóm: một người liên kết là mọi thành viên đều ra lệnh được.
// - /301 cu.com moi.com (nhiều dòng được) → bot gửi bản xem trước + nút "Áp dụng" / "Huỷ".
//   Chỉ khi người đó bấm "Áp dụng" mới tạo chuyển hướng trên Cloudflare (mặc định Page Rule cu.com/* → moi.com/$1).
// - /301ds [từ khoá] → danh sách chuyển hướng đang chạy.
// Dùng chung cho bot Raccoon (TELEGRAM_BOT_TOKEN) và bot giám sát website (SITEWATCH_BOT_TOKEN):
// mỗi bot truyền vào bộ hàm gửi tin của riêng nó (io).
const crypto = require("crypto");
const store = require("./store");
const redirects = require("./redirects");
const rotationMod = () => require("./rotation");
const ROTATE_COOLDOWN = 10 * 60e3; // xoay lại cùng brand trong 10 phút → hỏi xác nhận (tránh gửi nhầm 2 lần)

const CODE_TTL = 10 * 60e3;   // mã liên kết sống 10 phút
const PENDING_TTL = 15 * 60e3; // bản xem trước chờ bấm nút tối đa 15 phút
const MAX_LINES = 200;         // mỗi lệnh Telegram tối đa 200 dòng (nhiều hơn → dùng web)

const codes = new Map();   // MÃ → { owner, exp }
const pending = new Map(); // id → { owner, chatId, userId, text, opt, at }
const handled = new Map(); // id → thời điểm đã bấm (chặn bấm 2 lần)

const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const why = (e) => { try { return require("./explain").html(e); } catch (x) { return esc(M(e.vi ? e : e.message || e)); } };
const M = (m) => (m && typeof m === "object" ? m.vi || m.en || "" : String(m || ""));

// ---------- Mã liên kết (web gọi) ----------
function newLinkCode(owner) {
  for (const [k, v] of codes) if (v.exp < Date.now() || v.owner === owner) codes.delete(k);
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (const b of crypto.randomBytes(8)) code += abc[b % abc.length];
  codes.set(code, { owner, exp: Date.now() + CODE_TTL });
  return { code, expiresAt: new Date(Date.now() + CODE_TTL).toISOString(), ttlMin: CODE_TTL / 60e3 };
}

// ---------- Phân tích lệnh ----------
// Cờ tuỳ chọn trong lệnh: #302 #307 #308 (mã), #rule (Redirect Rules thay Page Rules), #www (gồm cả www & subdomain), #nopath (không giữ đường dẫn)
function optionsFrom(text) {
  const t = String(text || "");
  const code = (t.match(/#(30[1278])\b/) || [])[1];
  return {
    mode: /#rule\b/i.test(t) ? "rule" : "pagerule",
    statusCode: code ? +code : 301,
    keepQuery: true,
    keepPath: !/#nopath\b/i.test(t),
    includeSubdomains: /#www\b/i.test(t),
    subpaths: false,
    createDns: true,
  };
}
const stripFlags = (t) => String(t || "").replace(/#(30[1278]|rule|www|nopath)\b/gi, " ").replace(/[ \t]+[-–—]+[ \t]+/g, " ").split("\n").map((l) => l.trim()).filter(Boolean).join("\n");

function showRule(r, opt) {
  const src = r.wholeDomain ? (opt.includeSubdomains ? "*" : "") + r.host + "/*" : r.source;
  const dst = r.wholeDomain && opt.keepPath ? String(r.target || "").replace(/\/+$/, "") + "/$" + (opt.includeSubdomains ? "2" : "1") : r.target;
  return "<code>" + esc(src) + "</code> → <code>" + esc(dst) + "</code>";
}

const KIND = { pagerule: "Page Rule", rule: "Redirect Rule", bulk: "Bulk Redirect" };

function cloneHelp() { try { return require("./tgclone").HELP + "\n"; } catch (e) { return ""; } }
function helpText(linked) {
  if (!linked) return "⚠️ Nhóm/chat này chưa liên kết Raccoon. Trên web Raccoon › <b>Kết nối Cloudflare</b> › <b>Telegram</b> bấm <b>Tạo mã liên kết</b>, rồi gửi <code>/lienket MÃ</code>.";
  return "<code>#301TÊNBRAND</code> — 301 sang domain kế tiếp (vd <code>#301GA888</code>)\n" +
    "<code>/xoay</code> — xem domain đang chạy của các brand\n" +
    "<code>/301 a.com - b.com</code> — 301 tay (nhiều cặp: mỗi dòng 1 cặp)\n" + cloneHelp() +
    "<code>/301ds</code> — các chuyển hướng đang chạy";
}

// ---------- Xử lý ----------
// update: object Telegram gửi về webhook. io: { send(chatId, text, buttons), answer(cbId, text), edit(chatId, msgId, text, buttons) }
// Trả về true nếu đây là lệnh 301 (đã xử lý) → bot gọi không xử lý tiếp.
async function handle(update, io) {
  if (update && update.callback_query && /^r301:/.test(update.callback_query.data || "")) {
    await onButton(update.callback_query, io);
    return true;
  }
  const msg = update && update.message;
  if (!msg || !msg.text || !msg.chat || !msg.from) return false;
  try { if (await require("./tgclone").handle(msg, io)) return true; } catch (e) { console.error("tgclone:", e.message); }
  // "#301 a.com - b.com" hiểu như "/301 …"; "#301TÊN" có chữ thừa phía sau → giải thích thay vì im lặng
  if (/^#301\s+\S+\.\S+/.test(String(msg.text).trim())) msg.text = String(msg.text).trim().replace(/^#301/, "/301");
  else if (/^#301([A-Za-z0-9_-]*\s+\S|\s*$|[^A-Za-z0-9_\s-])/.test(String(msg.text).trim()) && await store.tgFind(msg.chat.id, msg.from.id)) {
    await io.send(msg.chat.id, "❌ <b>Lệnh chưa chạy</b>\n<b>Lý do:</b> sau #301 phải là tên brand viết liền, không có chữ khác\n<b>Cú pháp đúng:</b> <code>#301GA888</code>, hoặc <code>/301 a.com - b.com</code>");
    return true;
  }
  const tag = String(msg.text).trim().match(/^#301([A-Za-z0-9_-]{1,24})\s*$/);
  if (tag) {
    const link = await store.tgFind(msg.chat.id, msg.from.id);
    if (!link) { await io.send(msg.chat.id, helpText(false)); return true; }
    await rotateFromChat(io, link, msg, tag[1]);
    return true;
  }
  const m = String(msg.text).trim().match(/^\/([a-zA-Z0-9_]+)(?:@\w+)?(?:[ \t]+|\n|$)([\s\S]*)$/);
  if (!m) return false;
  const cmd = m[1].toLowerCase();
  const arg = (m[2] || "").trim();
  const chatId = msg.chat.id, userId = msg.from.id;
  const reply = (t, b) => io.send(chatId, t, b);
  const who = msg.from.username ? "@" + msg.from.username : [msg.from.first_name, msg.from.last_name].filter(Boolean).join(" ");

  if (cmd === "lienket" || cmd === "link") {
    const code = arg.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const c = codes.get(code);
    if (!code || !c || c.exp < Date.now()) {
      await reply("❌ Mã liên kết không đúng hoặc đã hết hạn (mã chỉ dùng được " + CODE_TTL / 60e3 + " phút).\nVào Raccoon › Bảo vệ › Kết nối Cloudflare › Telegram để tạo mã mới.");
      return true;
    }
    codes.delete(code);
    const title = msg.chat.type === "private" ? "Chat riêng " + who : (msg.chat.title || "Nhóm") + "";
    await store.tgLink(c.owner, { chatId, userId, title, tgUser: who });
    await store.log(c.owner, "telegram.link", title + " · " + who);
    await reply("✅ Đã liên kết với Raccoon <b>" + esc(c.owner) + "</b>." + (msg.chat.type === "private" ? "" : " Ai trong nhóm cũng ra lệnh được.") + "\n\n" + helpText(true));
    return true;
  }

  const IS = { "301": 1, "301ds": 1, "ds301": 1, "301help": 1, huylienket: 1, unlink: 1, xoay: 1, rotate: 1 };
  if (!IS[cmd]) return false;
  const link = await store.tgFind(chatId, userId);
  if (!link) { await reply(helpText(false)); return true; }
  const owner = link.owner;

  if (cmd === "huylienket" || cmd === "unlink") {
    await store.tgUnlink(owner, chatId, userId);
    await store.log(owner, "telegram.unlink", link.title + " · " + who);
    await reply("Đã ngắt liên kết chat này khỏi tài khoản Raccoon. Lệnh 301 sẽ không còn chạy ở đây.");
    return true;
  }
  if (cmd === "301help" || (cmd === "301" && !arg)) { await reply(helpText(true)); return true; }

  if (cmd === "xoay" || cmd === "rotate") {
    if (arg) { await rotateFromChat(io, link, msg, arg.split(/\s+/)[0].replace(/^#?(301)?/i, "")); return true; }
    const data = await rotationMod().list(owner);
    if (!data.brands.length) { await reply("Chưa có brand nào. Vào Raccoon › Bảo vệ › <b>301 tự động</b> để nhập danh sách hoặc nối Google Sheet."); return true; }
    await reply("🔄 <b>301 tự động</b> — gõ <code>#301TÊN</code> để chuyển sang domain kế tiếp\n\n" + data.brands.map((b) =>
      "<b>#301" + esc(b.brand) + "</b>: đang chạy <code>" + esc(b.current) + "</code>" +
      (b.next ? " → kế tiếp <code>" + esc(b.next) + "</code> · còn " + b.remaining + " dự phòng" : " · ⚠️ <i>hết domain dự phòng</i>")).join("\n") +
      (data.cfg.sheetUrl ? "\n\n📄 Đồng bộ từ Google Sheet trước mỗi lần xoay." : ""));
    return true;
  }

  if (cmd === "301ds" || cmd === "ds301") {
    await reply("⏳ Đang đọc chuyển hướng trên Cloudflare…");
    let data;
    try { data = await redirects.listAll(owner); } catch (e) { await reply("Không đọc được: " + esc(M(e.vi ? e : e.message))); return true; }
    const q = arg.toLowerCase();
    const items = (data.items || []).filter((it) => !q || String(it.source).toLowerCase().includes(q) || String(it.target).toLowerCase().includes(q));
    if (!items.length) { await reply(q ? "Không có chuyển hướng nào khớp “" + esc(arg) + "”." : "Chưa có chuyển hướng nào."); return true; }
    const max = 40;
    await reply("📋 <b>" + items.length + " chuyển hướng</b>" + (q ? " khớp “" + esc(arg) + "”" : "") + ":\n" +
      items.slice(0, max).map((it) => "• <code>" + esc(it.source) + "</code> → " + esc(it.target) + " <i>(" + (it.statusCode || 301) + " · " + (KIND[it.kind] || it.kind) + ")</i>").join("\n") +
      (items.length > max ? "\n… và " + (items.length - max) + " dòng nữa — thêm từ khoá để lọc, hoặc xem trên web." : ""));
    return true;
  }

  // /301 …
  const opt = optionsFrom(arg);
  let text = stripFlags(arg), proxy = [];
  // Domain gốc → chuyển cả www; subdomain → chỉ đúng host đó
  if (!opt.includeSubdomains) try { const x = await require("./clone").expand301(owner, text); text = x.text; proxy = x.hosts; } catch (e) { console.error("tg301 expand:", e.message); }
  const lines = text.split("\n").filter(Boolean);
  if (!lines.length) { await reply(helpText(true)); return true; }
  if (lines.length > MAX_LINES) { await reply("Mỗi lệnh Telegram tối đa " + MAX_LINES + " dòng. Danh sách dài hơn hãy dùng tab 301 hàng loạt trên web."); return true; }
  await reply("⏳ Đang 301 " + lines.length + " dòng…");
  let p;
  try { p = await redirects.plan(owner, text, opt); } catch (e) { await reply("❌ <b>Lệnh chưa chạy</b>\n" + why(e)); return true; }
  const ok = p.rows.filter((r) => !r.issues.length && r.connId && !r.unchanged);
  const same = p.rows.filter((r) => r.unchanged);
  const bad = p.rows.filter((r) => r.issues.length);
  const skipInfo = (bad.length ? "❌ <b>Bỏ qua " + bad.length + " dòng</b>:\n" + bad.slice(0, 15).map((r) => "• <code>" + esc(r.raw) + "</code>\n" + why(r.issues[0])).join("\n") + "\n" : "") +
    (same.length ? "➖ Đã có sẵn, không đổi: " + same.slice(0, 10).map((r) => esc(r.host)).join(", ") + "\n" : "") +
    (p.connectionErrors || []).map((e) => "⚠️ Kết nối " + esc(e.connName) + ": " + esc(M(e.error)) + "\n").join("");
  if (!ok.length) { await reply((skipInfo || "❌ <b>Lệnh chưa chạy</b>\n" + why("Thiếu URL đích")) .trim()); return true; }
  await applyJob(io, chatId, { owner, text: ok.map((r) => r.raw).join("\n"), opt, who, n: ok.length, skipInfo, proxy });
  return true;
}

function fmtRotate(r) {
  const main = (r.job.applied || []).some((a) => String(a.source).split("/")[0] === r.from);
  let t = (main ? "✅" : "❌") + " <b>#301" + esc(r.brand) + "</b>\n\n";
  t += main
    ? "🔀 <b>Đã 301</b> <code>" + esc(r.from) + "</code> → <code>" + esc(r.to) + "</code>\n    (" + esc(r.from) + "/* → https://" + esc(r.to) + "/$1)\n"
    : "🔀 <b>Chưa 301 được</b> <code>" + esc(r.from) + "</code> → <code>" + esc(r.to) + "</code>\n";
  (r.job.results || []).forEach((x) => {
    if (x.error) t += "    ❌ " + esc(x.connName || "") + ": " + esc(M(x.error)) + "\n";
    if (x.fallback && x.fallback.length) t += "    ↪️ Hết lượt Page Rule nên dùng Redirect Rule\n";
  });
  t += fmtCanon(r.to, r.canonMode, r.canonical, main);
  if (r.syncWarn) t += "⚠️ Không đọc được Google Sheet, dùng danh sách đã lưu: " + esc(r.syncWarn) + "\n";
  if (main) t += "\n▶️ Đang chạy: <b>" + esc(r.to) + "</b>" + (r.next ? "\n⏭ Lần sau: " + esc(r.next) + " (còn " + r.remaining + " dự phòng)" : "\n⚠️ <b>Hết domain dự phòng</b> — thêm domain vào danh sách");
  return t;
}
// Dòng báo canonical cho domain đích
function fmtCanon(host, mode, res, applied) {
  if (!applied) return "";
  if (mode !== "all") return "🏷 Canonical <code>" + esc(host) + "</code>: <b>không đổi</b> (đang tắt ở web › 301 tự động › Khi xoay)\n";
  if (res && res.ok) return "🏷 <b>Đã set canonical</b> <code>" + esc(host) + "</code> — mọi trang trỏ về chính " + esc(host) + "\n";
  return "🏷 <b>Chưa set được canonical</b> <code>" + esc(host) + "</code>" + (res && res.error ? ": " + esc(res.error) : "") + "\n";
}

async function doRotate(io, chatId, owner, brand, who) {
  await io.send(chatId, "⏳ Đang xoay <b>#301" + esc(brand) + "</b>…");
  try {
    const r = await rotationMod().rotate(owner, brand, { by: "Telegram " + who });
    await io.send(chatId, fmtRotate(r));
  } catch (e) { await io.send(chatId, "❌ " + esc(e.vi || e.message)); }
}

async function rotateFromChat(io, link, msg, brandRaw) {
  const chatId = msg.chat.id;
  const who = msg.from.username ? "@" + msg.from.username : [msg.from.first_name, msg.from.last_name].filter(Boolean).join(" ");
  let p;
  try { p = await rotationMod().preview(link.owner, brandRaw, { sync: true }); } catch (e) { await io.send(chatId, "❌ " + esc(e.vi || e.message)); return; }
  if (!p.next) { await io.send(chatId, "⚠️ Brand <b>" + esc(p.brand) + "</b> đang ở domain cuối (<code>" + esc(p.current) + "</code>). Thêm domain dự phòng vào danh sách trước."); return; }
  await doRotate(io, chatId, link.owner, p.brand, who);
}

async function onButton(q, io) {
  const [, act, id] = String(q.data).split(":");
  const chatId = q.message && q.message.chat && q.message.chat.id;
  const msgId = q.message && q.message.message_id;
  const job = pending.get(id);
  if (!job && handled.has(id)) { await io.answer(q.id, "Lệnh này đã được xử lý rồi"); return; }
  if (!job || Date.now() - job.at > PENDING_TTL) {
    pending.delete(id);
    await io.answer(q.id, "Bản xem trước đã hết hạn — gửi lại lệnh /301");
    if (chatId && msgId) await io.edit(chatId, msgId, "⌛ Bản xem trước đã hết hạn. Gửi lại lệnh /301 để làm lại.");
    return;
  }
  // Chỉ đúng người gửi lệnh, trong đúng chat, mới bấm được
  if (String(q.from && q.from.id) !== job.userId || String(chatId) !== job.chatId) {
    await io.answer(q.id, "Chỉ người gửi lệnh mới bấm được nút này");
    return;
  }
  const link = await store.tgFind(job.chatId, job.userId);
  if (!link || link.owner !== job.owner) { pending.delete(id); await io.answer(q.id, "Chat này không còn liên kết tài khoản"); return; }
  pending.delete(id);
  for (const [k, t] of handled) if (Date.now() - t > PENDING_TTL) handled.delete(k);
  handled.set(id, Date.now());
  if (act !== "ok") {
    await io.answer(q.id, "Đã huỷ");
    await io.edit(chatId, msgId, "✖ Đã huỷ — không thay đổi gì trên Cloudflare.");
    return;
  }
  if (job.type === "rot") {
    await io.answer(q.id, "Đang xoay…");
    const cur = await rotationMod().preview(job.owner, job.brand).catch(() => null);
    if (!cur || cur.current !== job.from) { await io.edit(chatId, msgId, "⚠️ Danh sách #301" + esc(job.brand) + " đã thay đổi từ lúc hỏi — gửi lại lệnh nếu vẫn muốn xoay."); return; }
    await io.edit(chatId, msgId, "✅ Đã xác nhận xoay #301" + esc(job.brand));
    await doRotate(io, chatId, job.owner, job.brand, job.who);
    return;
  }
  await io.answer(q.id, "Đang áp dụng…");
  await io.edit(chatId, msgId, "⏳ Đang tạo " + job.n + " chuyển hướng trên Cloudflare…");
  await applyJob(io, chatId, job);
}

async function applyJob(io, chatId, job) {
  let j;
  try {
    j = await redirects.startApply(job.owner, job.text, job.opt);
    const t0 = Date.now();
    while (j.status === "running" && Date.now() - t0 < 10 * 60e3) {
      await new Promise((r) => setTimeout(r, 2000));
      j = redirects.getJob(job.owner, j.id);
    }
  } catch (e) {
    await io.send(chatId, "❌ <b>Chưa 301 được</b>\n" + why(e));
    return;
  }
  if (j.status === "running") { await io.send(chatId, "⏳ Vẫn đang chạy — xem kết quả ở tab Đang hoạt động trên web."); return; }
  if (j.status === "error") { await io.send(chatId, "❌ <b>Chưa 301 được</b>\n" + why(j.error)); return; }
  await store.log(job.owner, "telegram.301", job.who + ": " + (j.applied || []).slice(0, 30).map((x) => x.source + " → " + x.target).join("; "));
  // Canonical cho domain đích của các lệnh 301 cả domain (theo tuỳ chọn ở tab 301 tự động)
  const hostOf = (u) => String(u || "").replace(/^https?:\/\//i, "").split(/[/?#]/)[0].toLowerCase();
  const targets = [...new Set((j.applied || []).filter((a) => /^[^/]+\/?$/.test(String(a.source))).map((a) => hostOf(a.target)).filter(Boolean))].slice(0, 20);
  let canonMode = "off";
  try { canonMode = (await store.rotCfg(job.owner)).canonMode; } catch (e) { /* mặc định không đổi */ }
  const canonRes = {};
  if (canonMode === "all") {
    for (const h of targets) {
      try { await require("./canonical").setMode(job.owner, h, "all", false); canonRes[h] = { ok: true }; }
      catch (e) { canonRes[h] = { ok: false, error: e.vi || e.message }; }
    }
  }
  let proxyErr = null;
  const on = (j.applied || []).map((a) => hostOf(a.source)).filter((h) => (job.proxy || []).includes(h));
  if (on.length) try { await require("./clone").proxyHosts(job.owner, on); } catch (e) { proxyErr = e; }
  const n = (j.applied || []).length;
  let t = (n ? "✅ <b>Đã 301 " + n + " domain</b>" : "❌ <b>Chưa 301 được</b>") + "\n\n";
  (j.applied || []).slice(0, 30).forEach((a) => { t += "🔀 <code>" + esc(String(a.source).replace(/\/$/, "")) + "</code> → <code>" + esc(/^[^/]+\/?$/.test(String(a.source)) ? hostOf(a.target) : a.target) + "</code>\n"; });
  if (n > 30) t += "… và " + (n - 30) + " dòng khác\n";
  if (targets.length) t += targets.map((h) => fmtCanon(h, canonMode, canonRes[h], true)).join("");
  (j.results || []).forEach((r) => {
    if (r.error) t += "❌ " + esc(r.connName || "") + "\n" + why(r.error) + "\n(" + esc(M(r.error)) + ")\n";
    if (r.fallback && r.fallback.length) t += "↪️ Hết lượt Page Rule nên dùng Redirect Rule: " + r.fallback.slice(0, 10).map((x) => esc(String(x).replace(/\/$/, ""))).join(", ") + "\n";
  });
  if (proxyErr) t += "⚠️ Chưa bật được proxy cho domain nguồn nên 301 có thể chưa chạy\n" + why(proxyErr) + "\n";
  if (j.skipped) t += "Bỏ qua " + j.skipped + " dòng lỗi.\n";
  if (job.skipInfo) t += "\n" + job.skipInfo.trim();
  t = t.trim();
  await io.send(chatId, t);
}

const COMMANDS = [
  { command: "301", description: "Chỉ 301: /301 a.com - b.com" },
  { command: "301ds", description: "Danh sách chuyển hướng đang chạy" },
  { command: "xoay", description: "301 tự động theo brand: /xoay A (hoặc nhắn #301A)" },
  { command: "lienket", description: "Liên kết chat với tài khoản Raccoon: /lienket MÃ" },
];
try { COMMANDS.push(...require("./tgclone").COMMANDS); } catch (e) { /* module clone chưa có */ }

module.exports = { handle, newLinkCode, COMMANDS, _test: { codes, pending, optionsFrom, stripFlags } };
