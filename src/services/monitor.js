// Lõi giám sát: với mỗi chiến dịch, quét từng từ khoá trên trang 1 kết quả
// tìm kiếm. Nếu xuất hiện domain KHÔNG nằm trong whitelist của chiến dịch
// -> ghi nhận phát hiện, TỰ ĐỘNG SOẠN SẴN đơn báo cáo, và báo về Telegram.
//
// QUAN TRỌNG (an toàn, cố ý): hệ thống chỉ SOẠN SẴN đơn + báo Telegram,
// KHÔNG tự động gửi email tới abuse desk. Người dùng xem lại rồi mới gửi.
// Gửi báo cáo tự động hàng loạt dễ bị coi là spam/false report.

const store = require("./store");
const { searchTop, provider: serpProvider } = require("./serp");
const { sendTelegram, answerCallback, editMessageText } = require("./telegram");
const { reportLetter } = require("./letters");
const { aiDraft } = require("./ai");
const { lookupRdap } = require("./rdap");
const { sendAbuseEmail } = require("./mailer");
const { lookupRegistrar } = require("../registrars");
const { cleanDomain } = require("../util");
const { recentlySent, markSent } = require("./reportlog");

const config = require("../config");
const { screenshot, evidenceText } = require("./urlscan");

// Kênh nào gửi được qua email (có abuse email); kênh khác chỉ có cổng web.
const EMAIL_TARGETS = { registrar: true, host: true, scam: true };

function cbid() { return Math.random().toString(36).slice(2, 9); }

// Ngôn ngữ giao diện (hl) suy ra từ quốc gia (gl). Không có trong bảng -> "en".
const COUNTRY_LANG = {
  vn: "vi", th: "th", id: "id", my: "ms", ph: "en", sg: "en", kh: "km", la: "lo",
  us: "en", gb: "en", au: "en", jp: "ja", kr: "ko", cn: "zh-CN", tw: "zh-TW",
  in: "en", de: "de", fr: "fr", ru: "ru",
};
function langFor(country) { return COUNTRY_LANG[String(country || "vn").toLowerCase()] || "en"; }

// Tra địa chỉ abuse của domain NGAY LÚC GỬI (không lấy từ nội dung ngoài).
async function resolveAbuse(domain) {
  let rdap = {};
  try { rdap = await lookupRdap(domain); } catch (e) {}
  const reg = lookupRegistrar(rdap.registrar);
  return {
    email: rdap.abuseEmail || (reg && reg.abuse) || null,
    portal: (reg && reg.portal) || null,
    name: rdap.registrar || (reg && reg.name) || "registrar",
  };
}

function normList(arr) {
  return (arr || []).map((x) => cleanDomain(x)).filter(Boolean);
}

// domain có được whitelist không (tính cả subdomain của domain hợp lệ)
function isWhitelisted(domain, whitelist) {
  if (!domain) return true; // không parse được -> bỏ qua, không báo nhầm
  return whitelist.some((w) => domain === w || domain.endsWith("." + w));
}

// Mạng xã hội / nền tảng lớn — lên trang 1 theo tên brand nhưng KHÔNG phải đối thủ.
// Luôn loại khỏi kết quả gắn cờ. (Có thể thêm domain riêng qua campaign.excludeDomains.)
const SOCIAL_DOMAINS = [
  "facebook.com", "fb.com", "fb.watch", "instagram.com", "threads.net",
  "youtube.com", "youtu.be", "tiktok.com", "twitter.com", "x.com",
  "zalo.me", "t.me", "telegram.me", "telegram.org", "linkedin.com",
  "pinterest.com", "reddit.com", "tumblr.com", "wikipedia.org",
  "play.google.com", "apps.apple.com", "apple.com",
  "shopee.vn", "lazada.vn", "tiki.vn",
];
function isExcludedSocial(domain, extra) {
  if (!domain) return false;
  const list = SOCIAL_DOMAINS.concat(extra || []);
  return list.some((w) => domain === w || domain.endsWith("." + w));
}

function esc(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function norm(s) { return String(s == null ? "" : s).toLowerCase(); }
function alnum(s) { return norm(s).replace(/[^a-z0-9]+/g, ""); }

// Từ khoá nhận diện brand: lấy từ campaign.brandTerms, nếu trống thì suy ra từ tên chiến dịch.
function brandTermsFor(campaign) {
  let terms = (campaign.brandTerms || []).map((t) => String(t).trim()).filter(Boolean);
  if (!terms.length && campaign.name) terms = [campaign.name];
  return terms;
}

// Kết quả có "nhắc tới brand" không: domain HOẶC tiêu đề SEO chứa key brand.
function mentionsBrand(domain, title, terms) {
  const dA = alnum(domain), t = norm(title);
  return terms.some((term) => {
    const ta = alnum(term), tn = norm(term);
    if (!ta) return false;
    return (dA && dA.indexOf(ta) >= 0) || (tn && t.indexOf(tn) >= 0);
  });
}

async function draftFor(campaign, keyword, domain) {
  const brand = campaign.name;
  const shot = await screenshot("https://" + domain + "/").catch(() => null);
  const evidence =
    'Phát hiện trên TRANG 1 kết quả tìm kiếm cho từ khoá "' + keyword + '" (ngày ' +
    new Date().toLocaleDateString("vi-VN") + ').' + (shot && shot.ok ? " " + evidenceText(shot, false) : "");
  const target = campaign.reportTarget || "registrar";
  if (campaign.useAI) {
    const r = await aiDraft({ kind: "report", domain, brand, evidence, target }).catch(() => null);
    if (r && r.ok && r.text) return r.text;
    // AI lỗi -> rơi về template
  }
  return reportLetter({ domain, brand, evidence, target });
}

// Quét 1 chiến dịch. Trả về { checked, newFindings: [...], errors: [...] }
async function runCampaign(campaign) {
  const result = { campaignId: campaign.id, checked: 0, newFindings: [], errors: [] };
  const whitelist = normList(campaign.whitelist);
  const excludeExtra = normList(campaign.excludeDomains);
  const terms = brandTermsFor(campaign);
  const country = (campaign.country || "vn").toLowerCase();
  const searchOpts = { gl: country, hl: langFor(country), city: campaign.city || "", device: "mobile" };
  const keywords = (campaign.keywords || []).map((k) => String(k).trim()).filter(Boolean);

  for (const keyword of keywords) {
    let items;
    try {
      items = await searchTop(keyword, searchOpts);
      result.checked++;
    } catch (e) {
      result.errors.push({ keyword, error: String(e && e.message || e) });
      continue;
    }
    for (const it of items) {
      const domain = it.domain;
      if (isExcludedSocial(domain, excludeExtra)) continue; // bỏ qua mạng xã hội / nền tảng lớn
      if (isWhitelisted(domain, whitelist)) continue;
      // Chế độ chặt (tuỳ chọn): chỉ gắn cờ khi domain HOẶC tiêu đề có chứa key brand.
      // Mặc định (brandMatchOnly=false): gắn cờ MỌI domain lạ lọt trang 1 = đối thủ.
      if (campaign.brandMatchOnly && !mentionsBrand(domain, it.title, terms)) continue;
      const key = keyword + "|" + domain;
      let f = campaign.findings.find((x) => x.key === key);
      const now = new Date().toISOString();
      if (f) {
        f.lastSeen = now;
        f.position = it.position;
        f.url = it.url;
      } else {
        f = {
          key, cbid: cbid(), keyword, domain, url: it.url, title: it.title,
          position: it.position, firstSeen: now, lastSeen: now,
          status: "new", draft: "", tgChatId: null, tgMessageId: null,
        };
        try { f.draft = await draftFor(campaign, keyword, domain); } catch (e) { f.draft = ""; }
        campaign.findings.unshift(f);
        result.newFindings.push(f);
      }
    }
  }

  campaign.lastRun = new Date().toISOString();
  store.save();

  // Báo Telegram: một tin tổng hợp liệt kê các phát hiện mới, kèm nút
  // "Duyệt & gửi tất cả" (gửi đồng loạt) để chị duyệt một lần.
  if (result.newFindings.length) {
    const chat = campaign.telegramChatId || config.telegramChatId;
    const emailable = !!EMAIL_TARGETS[campaign.reportTarget || "registrar"];
    const lines = ["🚨 <b>" + esc(campaign.name) + "</b> — phát hiện " + result.newFindings.length + " domain lạ trên TRANG 1:"];
    result.newFindings.slice(0, 20).forEach((f) => {
      lines.push("• <b>" + esc(f.domain) + "</b> (#" + f.position + ") — “" + esc(f.keyword) + "”");
    });
    if (result.newFindings.length > 20) lines.push("… và " + (result.newFindings.length - 20) + " domain nữa.");
    const buttons = [];
    if (emailable) {
      lines.push("\n✅ Bấm <b>Duyệt &amp; gửi tất cả</b> để gửi đơn báo cáo tới abuse desk của từng domain (địa chỉ tra tự động từ WHOIS).");
      buttons.push([{ text: "✅ Duyệt & gửi tất cả", callback_data: "sa:" + campaign.id }]);
      buttons.push([{ text: "🙈 Bỏ qua tất cả", callback_data: "xa:" + campaign.id }]);
    } else {
      lines.push("\nKênh báo cáo của chiến dịch này gửi qua cổng web (không có email tự động). Mở Raccoon để xử lý.");
    }
    const r = await sendTelegram(lines.join("\n"), chat, buttons).catch(() => null);
    if (r && r.ok && r.result) {
      const mid = r.result.message_id, cid = r.result.chat && r.result.chat.id;
      result.newFindings.forEach((f) => { f.tgChatId = cid; f.tgMessageId = mid; });
    }
    store.save();
  }

  return result;
}

async function runAll() {
  const out = [];
  const camps = store.getCampaigns().filter((c) => c.active !== false);
  for (const c of camps) {
    try { out.push(await runCampaign(c)); }
    catch (e) { out.push({ campaignId: c.id, error: String(e && e.message || e) }); }
  }
  return out;
}

const MAX_PER_APPROVAL = 25; // chống lỡ tay gửi quá nhiều trong một lần duyệt

async function sendReportFor(campaign, f) {
  const abuse = await resolveAbuse(f.domain);
  if (!abuse.email) return { ok: false, reason: "no-abuse-email" };
  if (await recentlySent(f.domain, abuse.email)) { f.status = "sent"; return { ok: true, dedup: true }; }
  const text = f.draft || reportLetter({ domain: f.domain, brand: campaign.name, target: campaign.reportTarget || "registrar" });
  const r = await sendAbuseEmail({ to: abuse.email, subject: "Abuse report: " + f.domain, text });
  if (r && r.ok) { await markSent(f.domain, abuse.email); f.status = "sent"; f.sentAt = new Date().toISOString(); f.sentTo = abuse.email; }
  return r;
}

// Gửi báo cáo cho các phát hiện "new" của một chiến dịch (dùng chung cho nút Telegram & lệnh text).
async function sendNewReports(campaign, cap) {
  const limit = cap || MAX_PER_APPROVAL;
  const pending = campaign.findings.filter((f) => f.status === "new");
  const batch = pending.slice(0, limit);
  let sent = 0, failed = 0, noemail = 0;
  for (const f of batch) {
    const r = await sendReportFor(campaign, f).catch(() => ({ ok: false }));
    if (r && r.ok) sent++;
    else if (r && r.reason === "no-abuse-email") { noemail++; f.status = "no-email"; }
    else failed++;
  }
  store.save();
  return { sent, failed, noemail, pending: pending.length, remaining: Math.max(0, pending.length - limit) };
}

// Xử lý lệnh bấm nút từ webhook Telegram. update = body JSON Telegram gửi tới.
async function handleCallback(update) {
  const cb = update && update.callback_query;
  if (!cb) return { ok: false };
  const data = cb.data || "";
  const i = data.indexOf(":");
  const action = i < 0 ? data : data.slice(0, i);
  const id = i < 0 ? "" : data.slice(i + 1);
  const chatId = cb.message && cb.message.chat && cb.message.chat.id;
  const campaign = store.getCampaign(id);
  // Xác thực: chỉ đúng chat được cấu hình (của chiến dịch hoặc mặc định) mới được bấm.
  const allowed = String(campaign ? (campaign.telegramChatId || config.telegramChatId) : config.telegramChatId);
  if (!campaign || !chatId || String(chatId) !== allowed) {
    await answerCallback(cb.id, "Không có quyền hoặc chiến dịch không tồn tại.").catch(() => {});
    return { ok: false };
  }
  const pending = campaign.findings.filter((f) => f.status === "new");
  const mid = cb.message && cb.message.message_id;

  if (action === "xa") {
    pending.forEach((f) => { f.status = "ignored"; });
    store.save();
    await answerCallback(cb.id, "Đã bỏ qua " + pending.length + " mục.").catch(() => {});
    if (mid) await editMessageText(chatId, mid, "🙈 Đã bỏ qua " + pending.length + " domain của “" + esc(campaign.name) + "”.").catch(() => {});
    return { ok: true };
  }

  if (action === "sa") {
    if (!config.has.smtp) { await answerCallback(cb.id, "Chưa cấu hình SMTP nên chưa gửi được email.").catch(() => {}); return { ok: false }; }
    const r = await sendNewReports(campaign);
    const capped = r.remaining ? (" (còn " + r.remaining + " mục — bấm lại để gửi tiếp)") : "";
    await answerCallback(cb.id, "Đã gửi " + r.sent + " báo cáo.").catch(() => {});
    if (mid) await editMessageText(chatId, mid,
      "✅ <b>" + esc(campaign.name) + "</b>: đã gửi <b>" + r.sent + "</b> báo cáo" +
      (r.failed ? (", lỗi " + r.failed) : "") + (r.noemail ? (", " + r.noemail + " domain chưa có email abuse") : "") + "." + capped
    ).catch(() => {});
    return { ok: true, sent: r.sent, failed: r.failed, noemail: r.noemail };
  }

  await answerCallback(cb.id, "Lệnh không hợp lệ.").catch(() => {});
  return { ok: false };
}

// Chat nào được phép ra lệnh: chat mặc định (config) hoặc chat của bất kỳ chiến dịch nào.
function isAllowedChat(chatId) {
  const s = String(chatId);
  if (config.telegramChatId && s === String(config.telegramChatId)) return true;
  return store.getCampaigns().some((c) => c.telegramChatId && String(c.telegramChatId) === s);
}

// Các chiến dịch thuộc về 1 chat (để lệnh chỉ tác động đúng phạm vi của chat đó).
function campaignsForChat(chatId) {
  const s = String(chatId);
  return store.getCampaigns().filter((c) =>
    c.telegramChatId ? String(c.telegramChatId) === s : (config.telegramChatId && s === String(config.telegramChatId))
  );
}

// Xử lý LỆNH TEXT từ Telegram (vd: /quet, /baocao, /ds). update = body Telegram gửi tới.
async function handleMessage(update) {
  const msg = update && update.message;
  if (!msg || !msg.text) return { ok: false };
  const chatId = msg.chat && msg.chat.id;
  const text = String(msg.text).trim();
  if (!chatId) return { ok: false };
  const m = text.match(/^\/([a-zA-Z0-9_]+)(?:@\w+)?\s*([\s\S]*)$/);
  if (!m) return { ok: false };
  const cmd = m[1].toLowerCase();
  const arg = (m[2] || "").trim();
  const reply = (t) => sendTelegram(t, chatId).catch(() => {});
  const allowed = isAllowedChat(chatId);

  // /id (và /start với chat chưa đăng ký): trả về Chat ID của CHÍNH chat đó để dán vào Raccoon.
  // Chỉ tiết lộ id của người hỏi -> không rò rỉ dữ liệu chiến dịch.
  if (cmd === "id" || cmd === "myid" || (cmd === "start" && !allowed)) {
    const kind = msg.chat.type === "private" ? "cá nhân" : "nhóm";
    await reply(
      "🦝 Chat ID " + kind + " của bạn: <code>" + chatId + "</code>\n" +
      "Dán số này vào ô “Telegram Chat ID riêng” của chiến dịch trong Raccoon để nhận cảnh báo tại đây." +
      (allowed ? "" : "\n(Chat này chưa được gắn chiến dịch nào nên chưa ra lệnh được.)")
    );
    return { ok: true };
  }
  // Chat lạ -> im lặng với mọi lệnh khác (không rò rỉ thông tin).
  if (!allowed) return { ok: false };

  if (cmd === "help" || cmd === "start" || cmd === "menu") {
    await reply(
      "🦝 <b>Raccoon — lệnh Telegram</b>\n" +
      "/quet [tên] — quét chiến dịch (bỏ trống = tất cả)\n" +
      "/baocao [tên] — gửi báo cáo cho các domain lạ mới\n" +
      "/ds — liệt kê chiến dịch & số domain mới\n" +
      "/id — xem Chat ID của chat này\n\n" +
      "Ví dụ: <code>/quet na888</code> &nbsp; <code>/baocao</code>"
    );
    return { ok: true };
  }

  // Lọc chiến dịch theo phạm vi chat + theo tên (nếu có tham số).
  let camps = campaignsForChat(chatId);
  if (arg && cmd !== "ds" && cmd !== "list") {
    const a = arg.toLowerCase();
    const f = camps.filter((c) => (c.name || "").toLowerCase().indexOf(a) >= 0 || c.id === arg);
    if (!f.length) { await reply("Không tìm thấy chiến dịch khớp “" + esc(arg) + "”. Gõ /ds để xem danh sách."); return { ok: true }; }
    camps = f;
  }

  if (cmd === "ds" || cmd === "list" || cmd === "chiendich") {
    if (!camps.length) { await reply("Chưa có chiến dịch nào cho kênh này."); return { ok: true }; }
    const lines = camps.map((c) => {
      const nw = (c.findings || []).filter((f) => f.status === "new").length;
      return "• <b>" + esc(c.name) + "</b>" + (c.active === false ? " (tắt)" : "") + " — " + (c.keywords || []).length + " từ khoá, <b>" + nw + "</b> domain mới";
    });
    await reply("📋 <b>Chiến dịch</b>:\n" + lines.join("\n"));
    return { ok: true };
  }

  if (cmd === "quet" || cmd === "scan") {
    if (!serpProvider()) { await reply("Chưa cấu hình nguồn tìm kiếm (SERP) ở backend."); return { ok: false }; }
    const active = camps.filter((c) => c.active !== false);
    if (!active.length) { await reply("Không có chiến dịch đang bật để quét."); return { ok: true }; }
    await reply("🔎 Đang quét " + active.length + " chiến dịch…");
    let totalNew = 0;
    const parts = [];
    for (const c of active) {
      try {
        const r = await runCampaign(c); // tự gửi cảnh báo + nút Duyệt nếu có phát hiện mới
        const n = (r.newFindings || []).length;
        totalNew += n;
        parts.push("• " + esc(c.name) + ": " + n + " domain lạ mới" + (r.errors && r.errors.length ? (" (" + r.errors.length + " từ khoá lỗi)") : ""));
      } catch (e) { parts.push("• " + esc(c.name) + ": lỗi quét"); }
    }
    await reply("✅ Quét xong — tổng <b>" + totalNew + "</b> domain lạ mới.\n" + parts.join("\n"));
    return { ok: true, totalNew };
  }

  if (cmd === "baocao" || cmd === "report" || cmd === "duyet") {
    if (!config.has.smtp) { await reply("Chưa cấu hình SMTP nên chưa gửi được email."); return { ok: false }; }
    let sent = 0, failed = 0, noemail = 0, remaining = 0;
    const parts = [];
    for (const c of camps) {
      const r = await sendNewReports(c);
      sent += r.sent; failed += r.failed; noemail += r.noemail; remaining += r.remaining;
      if (r.pending) parts.push("• " + esc(c.name) + ": gửi " + r.sent + (r.noemail ? (", " + r.noemail + " chưa có email") : "") + (r.failed ? (", lỗi " + r.failed) : ""));
    }
    if (!parts.length) { await reply("Không có domain lạ mới nào để báo cáo."); return { ok: true }; }
    await reply(
      "📨 <b>Đã gửi báo cáo</b> — tổng <b>" + sent + "</b>" +
      (noemail ? (", " + noemail + " domain chưa có email abuse") : "") +
      (failed ? (", lỗi " + failed) : "") +
      (remaining ? (" — còn " + remaining + " mục, gõ /baocao lần nữa") : "") + "\n" + parts.join("\n")
    );
    return { ok: true, sent };
  }

  await reply("Lệnh không hợp lệ. Gõ /help để xem danh sách.");
  return { ok: false };
}

// Gửi 1 tin test tới kênh Telegram của chiến dịch (để kiểm tra cấu hình).
async function testTelegram(campaign) {
  const chat = (campaign && campaign.telegramChatId) || config.telegramChatId;
  if (!config.telegramBotToken || !chat) return { ok: false, reason: "Chưa cấu hình Telegram (token/chat id)" };
  return sendTelegram("✅ Test từ Raccoon — chiến dịch \"" + esc(campaign ? campaign.name : "") + "\".\nNếu bạn thấy tin này thì cấu hình Telegram OK, cảnh báo sẽ gửi về đây.", chat);
}

let timer = null;
function startScheduler(intervalMinutes) {
  const ms = Math.max(5, intervalMinutes || 60) * 60 * 1000;
  if (timer) clearInterval(timer);
  timer = setInterval(() => {
    if (!serpProvider()) return; // chưa cấu hình nguồn tìm kiếm -> bỏ qua lặng lẽ
    runAll().catch((e) => console.error("monitor.runAll lỗi:", e.message));
  }, ms);
  if (timer.unref) timer.unref();
  return ms;
}

module.exports = { runCampaign, runAll, startScheduler, isWhitelisted, handleCallback, handleMessage, testTelegram };
