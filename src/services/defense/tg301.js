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
const stripFlags = (t) => String(t || "").replace(/#(30[1278]|rule|www|nopath)\b/gi, " ").split("\n").map((l) => l.trim()).filter(Boolean).join("\n");

function showRule(r, opt) {
  const src = r.wholeDomain ? (opt.includeSubdomains ? "*" : "") + r.host + "/*" : r.source;
  const dst = r.wholeDomain && opt.keepPath ? String(r.target || "").replace(/\/+$/, "") + "/$" + (opt.includeSubdomains ? "2" : "1") : r.target;
  return "<code>" + esc(src) + "</code> → <code>" + esc(dst) + "</code>";
}

const KIND = { pagerule: "Page Rule", rule: "Redirect Rule", bulk: "Bulk Redirect" };

function helpText(linked) {
  return "🔀 <b>Chuyển hướng 301 qua Telegram</b>\n\n" +
    "<code>/301 cu.com moi.com</code> — chuyển cả domain, giữ đường dẫn (cu.com/* → https://moi.com/$1)\n" +
    "Nhiều domain: mỗi dòng một cặp\n<code>/301\ncu1.com moi.com\ncu2.com moi.com/trang-dich</code>\n\n" +
    "Tuỳ chọn thêm vào lệnh: <code>#302</code> mã khác · <code>#www</code> gồm cả www &amp; subdomain · <code>#rule</code> dùng Redirect Rules · <code>#nopath</code> không giữ đường dẫn\n\n" +
    "<code>/301ds</code> [từ khoá] — chuyển hướng đang chạy\n" +
    "<code>#301A</code> — <b>301 tự động</b> brand A sang domain kế tiếp trong danh sách (301 + canonical) · <code>/xoay</code> xem tình trạng các brand\n" +
    "<code>/huylienket</code> — ngắt liên kết chat này\n\n" +
    (linked ? "Bot luôn gửi <b>bản xem trước</b>; chỉ khi bạn bấm <b>Áp dụng</b> mới đổi trên Cloudflare."
      : "⚠️ Chat này chưa liên kết tài khoản Raccoon. Vào Raccoon › <b>Bảo vệ</b> › <b>Kết nối Cloudflare</b> › <b>Telegram</b> để lấy mã, rồi gửi <code>/lienket MÃ</code>.");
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
    await reply("✅ Đã liên kết với tài khoản Raccoon <b>" + esc(c.owner) + "</b>." +
      (msg.chat.type === "private" ? "" : "\nMọi thành viên trong nhóm này đều ra lệnh 301 được (gửi đúng cú pháp). Lưu ý: bot phải tắt privacy mode (BotFather › /setprivacy › Disable) hoặc là admin nhóm thì mới đọc được tin nhắn #301.") + "\n\n" + helpText(true));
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
  const text = stripFlags(arg);
  const lines = text.split("\n").filter(Boolean);
  if (!lines.length) { await reply(helpText(true)); return true; }
  if (lines.length > MAX_LINES) { await reply("Mỗi lệnh Telegram tối đa " + MAX_LINES + " dòng. Danh sách dài hơn hãy dùng tab 301 hàng loạt trên web."); return true; }
  await reply("⏳ Đang kiểm tra " + lines.length + " dòng trên Cloudflare…");
  let p;
  try { p = await redirects.plan(owner, text, opt); } catch (e) { await reply("❌ " + esc(e.vi || e.message)); return true; }
  const ok = p.rows.filter((r) => !r.issues.length && r.connId && !r.unchanged);
  const same = p.rows.filter((r) => r.unchanged);
  const bad = p.rows.filter((r) => r.issues.length);
  let t = "🔀 <b>Xem trước chuyển hướng " + opt.statusCode + "</b> · " + KIND[opt.mode] + "\n";
  if (ok.length) t += "\n✅ <b>Sẽ tạo " + ok.length + "</b>:\n" + ok.slice(0, 25).map((r) => "• " + showRule(r, opt) +
    ((r.overrides || []).length ? " <i>(thay " + r.overrides.length + " rule cũ)</i>" : "") + (r.dns === "missing" ? " <i>(tạo DNS)</i>" : "") +
    (r.warnings || []).map((w) => "\n   ⚠️ " + esc(M(w))).join("")).join("\n") + (ok.length > 25 ? "\n… +" + (ok.length - 25) : "") + "\n";
  if (same.length) t += "\n➖ Không đổi (đã có sẵn): " + same.slice(0, 10).map((r) => esc(r.host)).join(", ") + (same.length > 10 ? " …" : "") + "\n";
  if (bad.length) t += "\n❌ <b>Bỏ qua " + bad.length + "</b>:\n" + bad.slice(0, 15).map((r) => "• dòng " + r.line + " <code>" + esc(r.raw) + "</code> — " + esc(M(r.issues[0]))).join("\n") + "\n";
  (p.connectionErrors || []).forEach((e) => { t += "\n⚠️ Kết nối " + esc(e.connName) + ": " + esc(M(e.error)); });
  if (!ok.length) { await reply(t + "\nKhông có dòng nào để áp dụng."); return true; }
  for (const [k, v] of pending) if (Date.now() - v.at > PENDING_TTL) pending.delete(k);
  const id = crypto.randomBytes(8).toString("hex");
  pending.set(id, { owner, chatId: String(chatId), userId: String(userId), text, opt, at: Date.now(), who, n: ok.length });
  await reply(t + "\nBấm <b>Áp dụng</b> trong " + PENDING_TTL / 60e3 + " phút để tạo trên Cloudflare.", [[
    { text: "✅ Áp dụng " + ok.length + " dòng", callback_data: "r301:ok:" + id },
    { text: "✖ Huỷ", callback_data: "r301:no:" + id },
  ]]);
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
  // Vừa xoay brand này trong 10 phút → hỏi lại cho chắc (tránh lỡ gửi #301 hai lần là nhảy 2 domain)
  if (p.lastAt && Date.now() - new Date(p.lastAt).getTime() < ROTATE_COOLDOWN) {
    for (const [k, v] of pending) if (Date.now() - v.at > PENDING_TTL) pending.delete(k);
    const id = crypto.randomBytes(8).toString("hex");
    pending.set(id, { type: "rot", owner: link.owner, chatId: String(chatId), userId: String(msg.from.id), brand: p.brand, from: p.current, at: Date.now(), who });
    const mins = Math.max(1, Math.round((Date.now() - new Date(p.lastAt).getTime()) / 60e3));
    await io.send(chatId, "⚠️ <b>#301" + esc(p.brand) + "</b> vừa xoay " + mins + " phút trước (" + esc(p.lastBy || "") + ").\nXoay tiếp: <code>" + esc(p.current) + "</code> → <code>" + esc(p.next) + "</code>?", [[
      { text: "✅ Xoay tiếp", callback_data: "r301:ok:" + id }, { text: "✖ Thôi", callback_data: "r301:no:" + id },
    ]]);
    return;
  }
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
  let j;
  try {
    j = await redirects.startApply(job.owner, job.text, job.opt);
    const t0 = Date.now();
    while (j.status === "running" && Date.now() - t0 < 10 * 60e3) {
      await new Promise((r) => setTimeout(r, 2000));
      j = redirects.getJob(job.owner, j.id);
    }
  } catch (e) {
    await io.send(chatId, "❌ Không áp dụng được: " + esc(e.vi || e.message));
    return;
  }
  if (j.status === "running") { await io.send(chatId, "⏳ Vẫn đang chạy — xem kết quả ở tab Đang hoạt động trên web."); return; }
  if (j.status === "error") { await io.send(chatId, "❌ Lỗi: " + esc(M(j.error))); return; }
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
  let t = "✅ <b>Đã 301 " + (j.applied || []).length + " chuyển hướng</b> (" + KIND[job.opt.mode] + ")\n\n";
  (j.applied || []).slice(0, 30).forEach((a) => { t += "🔀 <code>" + esc(String(a.source).replace(/\/$/, "")) + "</code> → <code>" + esc(hostOf(a.target) && /^[^/]+\/?$/.test(String(a.source)) ? hostOf(a.target) : a.target) + "</code>\n"; });
  if ((j.applied || []).length > 30) t += "… và " + (j.applied.length - 30) + " dòng khác\n";
  if (targets.length) t += "\n" + targets.map((h) => fmtCanon(h, canonMode, canonRes[h], true)).join("");
  (j.results || []).forEach((r) => {
    t += "\n" + (r.error ? "❌ " : "✅ ") + esc(r.connName || "") + ": thêm " + (r.added || 0) + ", thay " + (r.replaced || 0) +
      (r.removed ? ", gỡ rule cũ " + r.removed : "") + (r.dnsCreated ? ", tạo DNS " + r.dnsCreated : "") +
      (r.error ? "\n   " + esc(M(r.error)) : "") +
      (r.fallback && r.fallback.length ? "\n   ↪️ Hết lượt Page Rule nên dùng Redirect Rule (vẫn giữ đường dẫn): " + r.fallback.slice(0, 10).map(esc).join(", ") : "");
  });
  if (j.skipped) t += "\n\nBỏ qua " + j.skipped + " dòng lỗi.";
  t += "\n\nĐợi ~1 phút để Cloudflare cập nhật, rồi gõ <code>/301ds " + esc(((j.applied || [])[0] || {}).source ? String(j.applied[0].source).split("/")[0] : "") + "</code> để xem lại.";
  await io.send(chatId, t);
}

const COMMANDS = [
  { command: "301", description: "Chuyển hướng 301: /301 cu.com moi.com" },
  { command: "301ds", description: "Danh sách chuyển hướng đang chạy" },
  { command: "xoay", description: "301 tự động theo brand: /xoay A (hoặc nhắn #301A)" },
  { command: "lienket", description: "Liên kết chat với tài khoản Raccoon: /lienket MÃ" },
];

module.exports = { handle, newLinkCode, COMMANDS, _test: { codes, pending, optionsFrom, stripFlags } };
