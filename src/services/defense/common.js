// Tiện ích chung cho module "Domain phòng thủ"
const crypto = require("crypto");

// Lỗi song ngữ: router chọn câu theo ngôn ngữ người dùng
class DErr extends Error {
  constructor(status, vi, en) {
    super(vi);
    this.status = status;
    this.vi = vi;
    this.en = en || vi;
  }
}

// Câu song ngữ (dùng cho cảnh báo trong kết quả xem trước)
const msg = (vi, en) => ({ vi, en: en || vi });

// ---- Mã hóa API token (AES-256-GCM) ----
// Khóa lấy từ DEFENSE_ENC_KEY, nếu không có thì từ SESSION_SECRET.
// ĐỪNG đổi khóa sau khi khách đã lưu token — đổi là không giải mã được nữa.
function key() {
  const s = process.env.DEFENSE_ENC_KEY || process.env.SESSION_SECRET || "";
  if (s.length < 16) {
    throw new DErr(500,
      "Máy chủ chưa đặt DEFENSE_ENC_KEY (hoặc SESSION_SECRET) đủ dài để mã hóa token",
      "Server has no DEFENSE_ENC_KEY (or SESSION_SECRET) long enough to encrypt tokens");
  }
  return crypto.createHash("sha256").update("raccoon-defense:" + s).digest();
}
function encrypt(plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(String(plain), "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64")).join(".");
}
function decrypt(payload) {
  const [iv, tag, enc] = String(payload).split(".").map((s) => Buffer.from(s, "base64"));
  const d = crypto.createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
}

function rid(prefix) {
  return prefix + "_" + Date.now().toString(36) + crypto.randomBytes(5).toString("hex");
}

// Chạy song song có giới hạn
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const k = i++;
      try { out[k] = await fn(items[k], k); } catch (e) { out[k] = { error: e.message }; }
    }
  });
  await Promise.all(workers);
  return out;
}

// Cache trong bộ nhớ
const cache = new Map();
// Lưu cả Promise: nhiều yêu cầu cùng lúc chỉ gọi Cloudflare 1 lần; lỗi thì không giữ trong cache.
async function cached(k, ttl, fn) {
  const h = cache.get(k);
  if (h && h.exp > Date.now()) return h.val;
  const val = Promise.resolve().then(fn);
  cache.set(k, { val, exp: Date.now() + ttl });
  val.catch(() => { if (cache.get(k) && cache.get(k).val === val) cache.delete(k); });
  return val;
}
function clearCache(prefix) { for (const k of cache.keys()) if (k.startsWith(prefix)) cache.delete(k); }

module.exports = { DErr, msg, encrypt, decrypt, rid, mapLimit, cached, clearCache };
