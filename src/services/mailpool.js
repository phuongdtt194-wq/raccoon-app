// Mail pool: nhiều hộp thư gửi báo cáo, mỗi hộp một proxy riêng.
//
// - Lưu bền: Postgres (bảng `mailboxes`) nếu có DATABASE_URL, không thì file data/mailboxes.json.
// - Mỗi hộp: SMTP riêng (app password), proxy riêng, kênh phụ trách, quota/ngày.
// - Xoay vòng hộp theo kênh (hosting / registrar / blocklist), tự bỏ hộp lỗi đăng nhập
//   hoặc proxy hỏng, tự đếm quota trong ngày.

const fs = require("fs");
const path = require("path");
const config = require("../config");
const db = require("./db");
const smtp = require("./smtpclient");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "..", "data");
const FILE = path.join(DATA_DIR, "mailboxes.json");
const CHANNELS = ["hosting", "registrar", "blocklist"];

let boxes = [];
let loaded = false;
let loading = null;
let rr = 0;

function today() {
  return new Date().toISOString().slice(0, 10);
}

function useDb() {
  return !!config.has.db;
}

function normalize(input, existing) {
  const src = input || {};
  const base = existing || {};
  const email = String(src.email != null ? src.email : base.email || "").trim();
  const channels = Array.isArray(src.channels) && src.channels.length
    ? src.channels.filter((c) => CHANNELS.includes(c))
    : (base.channels && base.channels.length ? base.channels : CHANNELS.slice());

  return {
    id: base.id || src.id || ("mb_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
    name: String(src.name != null ? src.name : base.name || email || "mailbox").trim(),
    email,
    host: String(src.host != null ? src.host : base.host || "").trim(),
    port: parseInt(src.port != null ? src.port : base.port || 465, 10),
    secure: (src.secure != null ? !!src.secure : base.secure !== false),
    starttls: (src.starttls != null ? !!src.starttls : !!base.starttls),
    user: String(src.user != null ? src.user : base.user || email).trim(),
    pass: (src.pass ? String(src.pass) : (base.pass || "")),
    from: String(src.from != null ? src.from : base.from || email).trim(),
    replyTo: String(src.replyTo != null ? src.replyTo : base.replyTo || "").trim(),
    proxy: (src.proxy !== undefined ? String(src.proxy || "") : (base.proxy || "")).trim(),
    channels: channels.length ? channels : CHANNELS.slice(),
    quota: Math.max(1, parseInt(src.quota != null ? src.quota : base.quota || 40, 10)),
    enabled: (src.enabled != null ? !!src.enabled : base.enabled !== false),
    // trạng thái runtime (giữ qua các lần lưu)
    usageDay: base.usageDay || "",
    usageSent: base.usageSent || 0,
    proxyFails: base.proxyFails || 0,
    lastOk: base.lastOk || null,
    lastError: base.lastError || null,
  };
}

async function load() {
  if (loaded) return boxes;
  if (loading) return loading;
  loading = (async () => {
    if (useDb()) {
      try {
        await db.initMailboxes();
        boxes = (await db.allMailboxes()).map((m) => normalize(m, null));
        loaded = true;
        return boxes;
      } catch (e) {
        console.error("mailpool: không đọc được Postgres, dùng file:", e.message);
      }
    }
    try {
      if (fs.existsSync(FILE)) {
        const raw = JSON.parse(fs.readFileSync(FILE, "utf8"));
        if (Array.isArray(raw)) boxes = raw.map((m) => normalize(m, null));
      }
    } catch (e) {
      console.error("mailpool: đọc file lỗi:", e.message);
    }
    loaded = true;
    return boxes;
  })();
  return loading;
}

async function ensure() {
  if (!loaded) await load();
  return boxes;
}

function persistFile() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(boxes, null, 2));
  } catch (e) {
    console.error("mailpool: ghi file lỗi:", e.message);
  }
}

async function persist(box) {
  if (useDb()) {
    try { await db.upsertMailbox(box); return; } catch (e) { console.error("mailpool: ghi DB lỗi:", e.message); }
  }
  persistFile();
}

function maskProxy(raw) {
  if (!raw) return "";
  try {
    const u = new URL(raw);
    return u.protocol + "//" + (u.username ? "***@" : "") + u.hostname + (u.port ? ":" + u.port : "");
  } catch (e) {
    return String(raw).replace(/\/\/[^@]*@/, "//***@");
  }
}

function publicOne(b) {
  return {
    id: b.id,
    name: b.name,
    email: b.email,
    host: b.host,
    port: b.port,
    secure: b.secure,
    starttls: b.starttls,
    user: b.user,
    from: b.from,
    replyTo: b.replyTo,
    proxy: maskProxy(b.proxy),
    hasProxy: !!b.proxy,
    channels: b.channels,
    quota: b.quota,
    enabled: b.enabled,
    sentToday: b.usageDay === today() ? b.usageSent : 0,
    proxyFails: b.proxyFails,
    lastOk: b.lastOk,
    lastError: b.lastError,
    status: mailboxStatus(b),
  };
}

function mailboxStatus(b) {
  if (!b.enabled) return "disabled";
  if (b.usageDay === today() && b.usageSent >= b.quota) return "quota";
  if (b.proxyFails >= 3) return "proxy_error";
  if (!b.host || !b.user || !b.pass) return "incomplete";
  return "ready";
}

async function list() {
  await ensure();
  return boxes.map(publicOne);
}

async function listRaw() {
  await ensure();
  return boxes.slice();
}

async function get(id) {
  await ensure();
  return boxes.find((b) => b.id === id) || null;
}

async function upsert(input) {
  await ensure();
  const existing = input && input.id ? boxes.find((b) => b.id === input.id) : null;
  const box = normalize(input, existing);
  if (existing) Object.assign(existing, box);
  else boxes.push(box);
  await persist(existing || box);
  return publicOne(existing || box);
}

async function remove(id) {
  await ensure();
  const i = boxes.findIndex((b) => b.id === id);
  if (i < 0) return false;
  boxes.splice(i, 1);
  if (useDb()) {
    try { await db.deleteMailbox(id); } catch (e) { console.error("mailpool: xoá DB lỗi:", e.message); }
  } else {
    persistFile();
  }
  return true;
}

function configured() {
  return loaded && boxes.some((b) => b.enabled && b.host && b.user && b.pass);
}

function sentToday(b) {
  return b.usageDay === today() ? b.usageSent : 0;
}

function pick(channel) {
  const ch = channel || "registrar";
  const candidates = boxes.filter((b) =>
    b.enabled &&
    b.host && b.user && b.pass &&
    b.channels.includes(ch) &&
    b.proxyFails < 3 &&
    sentToday(b) < b.quota
  );
  if (!candidates.length) return null;
  const box = candidates[rr % candidates.length];
  rr += 1;
  return box;
}

async function send({ channel, to, subject, text, replyTo, fromName }) {
  await ensure();
  const box = pick(channel);
  if (!box) {
    return {
      ok: false,
      reason: "Không còn hộp thư khả dụng cho kênh \"" + (channel || "registrar") + "\" (hết quota, bị tắt hoặc proxy lỗi)",
    };
  }
  try {
    const r = await smtp.sendMail({
      host: box.host,
      port: box.port,
      secure: box.secure,
      starttls: box.starttls,
      user: box.user,
      pass: box.pass,
      from: box.from || box.email,
      fromName: fromName != null ? fromName : box.name,
      to,
      subject,
      text,
      replyTo: replyTo || box.replyTo || box.email,
      proxy: box.proxy,
      timeout: 30000,
    });
    if (box.usageDay !== today()) { box.usageDay = today(); box.usageSent = 0; }
    box.usageSent += 1;
    box.proxyFails = 0;
    box.lastOk = new Date().toISOString();
    box.lastError = null;
    await persist(box);
    return { ok: true, mailbox: box.name, mailboxId: box.id, messageId: r.messageId };
  } catch (e) {
    const msg = String((e && e.message) || e);
    if (/auth|đăng nhập|535|534|5\.7\.|Invalid login|Username and Password/i.test(msg)) {
      box.lastError = "Đăng nhập thất bại: " + msg;
    } else {
      if (box.proxy) box.proxyFails += 1;
      box.lastError = msg;
    }
    await persist(box);
    return { ok: false, mailbox: box.name, mailboxId: box.id, reason: msg };
  }
}

async function test(id) {
  const box = await get(id);
  if (!box) return { ok: false, error: "Không tìm thấy hộp thư" };
  const r = await smtp.verify({
    host: box.host,
    port: box.port,
    secure: box.secure,
    starttls: box.starttls,
    user: box.user,
    pass: box.pass,
    proxy: box.proxy,
    timeout: 15000,
  });
  if (r.ok) {
    box.proxyFails = 0;
    box.lastOk = new Date().toISOString();
    box.lastError = null;
  } else {
    box.lastError = r.error;
    if (box.proxy && !/auth|đăng nhập|535|534|5\.7\./i.test(r.error || "")) box.proxyFails += 1;
  }
  await persist(box);
  return { ok: r.ok, error: r.error, mailbox: publicOne(box) };
}

async function resetProxy(id) {
  const box = await get(id);
  if (!box) return false;
  box.proxyFails = 0;
  box.lastError = null;
  await persist(box);
  return true;
}

module.exports = {
  load, ensure, list, listRaw, get, upsert, remove,
  configured, send, test, resetProxy, maskProxy, CHANNELS,
};
