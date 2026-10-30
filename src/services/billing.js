// Gói & Thanh toán của Raccoon — USDT (NOWPayments), PayPal, thẻ quốc tế (Stripe).
// Cổng nào có key trong biến môi trường thì cổng đó bật. Mọi dữ liệu gắn với owner = tài khoản Raccoon.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const config = require("../config");

let dbMod = null;
try { dbMod = require("./db"); } catch (e) { /* chạy độc lập khi test */ }

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "..", "data");
const FILE = path.join(DATA_DIR, "billing.json");

class BErr extends Error {
  constructor(status, vi, en) { super(vi); this.status = status; this.vi = vi; this.en = en || vi; }
}

/* ======================= Gói ======================= */
// Giá mẫu — quản trị viên sửa trong trang "Gói & Thanh toán" (lưu vào CSDL), không cần sửa code.
const DEFAULT_PLANS = [
  { id: "starter", name: "Starter", monthly: 29, yearly: 290, highlight: false,
    features: { vi: ["1 thương hiệu", "Giám sát 25 website", "Tra cứu & báo cáo vi phạm", "Cảnh báo Telegram"],
                en: ["1 brand", "Monitor 25 websites", "Lookups & takedown requests", "Telegram alerts"] } },
  { id: "pro", name: "Pro", monthly: 79, yearly: 790, highlight: true,
    features: { vi: ["5 thương hiệu", "Giám sát 200 website", "Gỡ bỏ hàng loạt", "Điều hướng 301 & Canonical", "Soạn đơn bằng AI"],
                en: ["5 brands", "Monitor 200 websites", "Bulk takedown", "Redirects & Canonical", "AI-drafted requests"] } },
  { id: "business", name: "Business", monthly: 199, yearly: 1990, highlight: false,
    features: { vi: ["Không giới hạn thương hiệu", "Giám sát 1.000 website", "Nhiều tài khoản Cloudflare", "Hỗ trợ ưu tiên"],
                en: ["Unlimited brands", "Monitor 1,000 websites", "Multiple Cloudflare accounts", "Priority support"] } },
];
const CYCLES = { monthly: 1, yearly: 12 };

function cleanPlans(list) {
  if (!Array.isArray(list) || !list.length || list.length > 8) throw new BErr(400, "Danh sách gói không hợp lệ (1–8 gói)", "Invalid plan list (1–8 plans)");
  const seen = new Set();
  return list.map((p) => {
    const id = String(p.id || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 30);
    if (!id || seen.has(id)) throw new BErr(400, "Mã gói trống hoặc bị trùng", "Plan id is empty or duplicated");
    seen.add(id);
    const money = (v) => { const n = Math.round(Number(v) * 100) / 100; if (!(n >= 1 && n <= 100000)) throw new BErr(400, `Giá gói ${id} không hợp lệ (1–100.000 USD)`, `Invalid price for ${id} (1–100,000 USD)`); return n; };
    const lines = (v) => (Array.isArray(v) ? v : String(v || "").split("\n")).map((s) => String(s).trim()).filter(Boolean).slice(0, 12).map((s) => s.slice(0, 120));
    const f = p.features || {};
    return {
      id, name: String(p.name || id).trim().slice(0, 40), monthly: money(p.monthly), yearly: money(p.yearly),
      highlight: !!p.highlight, features: { vi: lines(f.vi), en: lines(f.en) },
    };
  });
}

/* ======================= Lưu trữ ======================= */
function pool() { return dbMod && dbMod.getPool ? dbMod.getPool() : null; }
let ready = null;
async function init() {
  const p = pool();
  if (!p) return null;
  if (!ready) {
    ready = (async () => {
      await p.query("CREATE TABLE IF NOT EXISTS billing_payments (id TEXT PRIMARY KEY, owner TEXT NOT NULL, data JSONB NOT NULL, " +
        "created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP)");
      await p.query("CREATE INDEX IF NOT EXISTS billing_payments_owner ON billing_payments (owner, created_at)");
      await p.query("CREATE TABLE IF NOT EXISTS billing_subs (owner TEXT PRIMARY KEY, data JSONB NOT NULL, updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP)");
      await p.query("CREATE TABLE IF NOT EXISTS billing_settings (key TEXT PRIMARY KEY, data JSONB NOT NULL)");
    })().catch((e) => { ready = null; throw e; });
  }
  await ready;
  return p;
}
let mem = null;
function fileState() {
  if (!mem) {
    mem = { payments: [], subs: {}, settings: {} };
    try { if (fs.existsSync(FILE)) mem = Object.assign(mem, JSON.parse(fs.readFileSync(FILE, "utf8"))); } catch (e) { console.error("billing.json lỗi:", e.message); }
  }
  return mem;
}
function fileSave() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(mem, null, 2)); }
  catch (e) { console.error("billing.json ghi lỗi:", e.message); }
}
const J = (v) => (typeof v === "string" ? JSON.parse(v) : v);

async function savePayment(pay) {
  const p = await init();
  if (p) {
    await p.query("INSERT INTO billing_payments (id, owner, data, created_at) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data",
      [pay.id, pay.owner, JSON.stringify(pay), pay.createdAt]);
    return pay;
  }
  const m = fileState();
  const i = m.payments.findIndex((x) => x.id === pay.id);
  if (i >= 0) m.payments[i] = pay; else m.payments.push(pay);
  fileSave();
  return pay;
}
async function getPayment(id) {
  const p = await init();
  if (p) { const r = await p.query("SELECT data FROM billing_payments WHERE id = $1", [id]); return r.rows[0] ? J(r.rows[0].data) : null; }
  return fileState().payments.find((x) => x.id === id) || null;
}
async function listPayments(owner, limit = 50) {
  const p = await init();
  if (p) {
    const r = owner == null
      ? await p.query("SELECT data FROM billing_payments ORDER BY created_at DESC LIMIT $1", [limit])
      : await p.query("SELECT data FROM billing_payments WHERE owner = $1 ORDER BY created_at DESC LIMIT $2", [owner, limit]);
    return r.rows.map((x) => J(x.data));
  }
  return fileState().payments.filter((x) => owner == null || x.owner === owner).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, limit);
}
async function getSub(owner) {
  const p = await init();
  if (p) { const r = await p.query("SELECT data FROM billing_subs WHERE owner = $1", [owner]); return r.rows[0] ? J(r.rows[0].data) : null; }
  return fileState().subs[owner] || null;
}
async function saveSub(owner, sub) {
  const p = await init();
  if (p) {
    await p.query("INSERT INTO billing_subs (owner, data, updated_at) VALUES ($1,$2,CURRENT_TIMESTAMP) ON CONFLICT (owner) DO UPDATE SET data = EXCLUDED.data, updated_at = CURRENT_TIMESTAMP",
      [owner, JSON.stringify(sub)]);
    return sub;
  }
  fileState().subs[owner] = sub; fileSave(); return sub;
}
async function listSubs() {
  const p = await init();
  if (p) { const r = await p.query("SELECT owner, data FROM billing_subs ORDER BY updated_at DESC LIMIT 500"); return r.rows.map((x) => Object.assign({ owner: x.owner }, J(x.data))); }
  return Object.entries(fileState().subs).map(([owner, s]) => Object.assign({ owner }, s));
}
async function getSetting(key) {
  const p = await init();
  if (p) { const r = await p.query("SELECT data FROM billing_settings WHERE key = $1", [key]); return r.rows[0] ? J(r.rows[0].data) : null; }
  return fileState().settings[key] || null;
}
async function setSetting(key, data) {
  const p = await init();
  if (p) { await p.query("INSERT INTO billing_settings (key, data) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data", [key, JSON.stringify(data)]); return; }
  fileState().settings[key] = data; fileSave();
}

async function getPlans() { return (await getSetting("plans")) || DEFAULT_PLANS; }
async function setPlans(list) { const plans = cleanPlans(list); await setSetting("plans", plans); return plans; }

/* ======================= Cổng thanh toán ======================= */
const env = (k, d = "") => String(process.env[k] || d).trim();
const NP_NETWORKS = { usdttrc20: "USDT · TRON (TRC20)", usdterc20: "USDT · Ethereum (ERC20)", usdtbsc: "USDT · BNB Chain (BEP20)" };

function providers() {
  const hasUrl = !!config.publicUrl;
  return {
    nowpayments: !!(env("NOWPAYMENTS_API_KEY") && env("NOWPAYMENTS_IPN_SECRET") && hasUrl),
    paypal: !!(env("PAYPAL_CLIENT_ID") && env("PAYPAL_CLIENT_SECRET")),
    stripe: !!env("STRIPE_SECRET_KEY"),
  };
}
function testMode() {
  return {
    nowpayments: /sandbox/.test(env("NOWPAYMENTS_API_URL")),
    paypal: env("PAYPAL_MODE", "sandbox").toLowerCase() !== "live",
    stripe: env("STRIPE_SECRET_KEY").startsWith("sk_test_"),
  };
}

async function http(url, opt = {}) {
  let res;
  try { res = await fetch(url, Object.assign({ signal: AbortSignal.timeout(25000) }, opt)); }
  catch (e) { throw new BErr(502, "Không kết nối được cổng thanh toán: " + e.message, "Cannot reach the payment provider: " + e.message); }
  const text = await res.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch (e) { data = { raw: text.slice(0, 300) }; }
  return { status: res.status, ok: res.ok, data };
}
const provErr = (name, r) => {
  const d = r.data || {};
  const m = d.message || (d.error && (d.error.message || d.error)) || (d.details && d.details[0] && d.details[0].description) || d.raw || "HTTP " + r.status;
  return new BErr(502, `${name}: ${m}`, `${name}: ${m}`);
};

// ---------- NOWPayments (USDT) ----------
const npBase = () => env("NOWPAYMENTS_API_URL", "https://api.nowpayments.io/v1").replace(/\/+$/, "");
async function npCreate(pay, base) {
  const r = await http(npBase() + "/invoice", {
    method: "POST",
    headers: { "x-api-key": env("NOWPAYMENTS_API_KEY"), "Content-Type": "application/json" },
    body: JSON.stringify({
      price_amount: pay.amount, price_currency: "usd", pay_currency: pay.network || "usdttrc20",
      order_id: pay.id, order_description: pay.description,
      ipn_callback_url: base + "/api/billing-hook/nowpayments",
      success_url: base + "/?billing=return&pid=" + pay.id, cancel_url: base + "/?billing=cancel&pid=" + pay.id,
      is_fixed_rate: true, is_fee_paid_by_user: false,
    }),
  });
  if (!r.ok || !r.data.invoice_url) throw provErr("NOWPayments", r);
  return { ref: String(r.data.id), url: r.data.invoice_url };
}
// Chữ ký IPN: HMAC-SHA512 của JSON đã sắp xếp khoá theo thứ tự chữ cái (đệ quy)
function sortDeep(v) {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (v && typeof v === "object") return Object.keys(v).sort().reduce((o, k) => { o[k] = sortDeep(v[k]); return o; }, {});
  return v;
}
function npVerify(body, sig) {
  const secret = env("NOWPAYMENTS_IPN_SECRET");
  if (!secret || !sig) return false;
  const h = crypto.createHmac("sha512", secret).update(JSON.stringify(sortDeep(body))).digest("hex");
  const a = Buffer.from(h), b = Buffer.from(String(sig).toLowerCase());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------- PayPal ----------
const ppBase = () => (env("PAYPAL_MODE", "sandbox").toLowerCase() === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com");
let ppTok = { v: null, exp: 0 };
async function ppToken() {
  if (ppTok.v && Date.now() < ppTok.exp) return ppTok.v;
  const r = await http(ppBase() + "/v1/oauth2/token", {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(env("PAYPAL_CLIENT_ID") + ":" + env("PAYPAL_CLIENT_SECRET")).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  if (!r.ok || !r.data.access_token) throw provErr("PayPal", r);
  ppTok = { v: r.data.access_token, exp: Date.now() + Math.max(60, (r.data.expires_in || 300) - 60) * 1000 };
  return ppTok.v;
}
async function ppCreate(pay, base) {
  const r = await http(ppBase() + "/v2/checkout/orders", {
    method: "POST",
    headers: { Authorization: "Bearer " + (await ppToken()), "Content-Type": "application/json", "PayPal-Request-Id": pay.id },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [{ reference_id: pay.id, custom_id: pay.id, description: pay.description.slice(0, 127), amount: { currency_code: "USD", value: pay.amount.toFixed(2) } }],
      payment_source: { paypal: { experience_context: {
        brand_name: "Raccoon", user_action: "PAY_NOW", shipping_preference: "NO_SHIPPING",
        return_url: base + "/?billing=return&pid=" + pay.id, cancel_url: base + "/?billing=cancel&pid=" + pay.id,
      } } },
    }),
  });
  const link = (r.data.links || []).find((l) => l.rel === "payer-action" || l.rel === "approve");
  if (!r.ok || !link) throw provErr("PayPal", r);
  return { ref: r.data.id, url: link.href };
}
// Thu tiền đơn PayPal đã được khách duyệt. Trả về true nếu đã nhận đủ tiền.
async function ppCapture(pay) {
  const h = { Authorization: "Bearer " + (await ppToken()), "Content-Type": "application/json" };
  let r = await http(ppBase() + `/v2/checkout/orders/${encodeURIComponent(pay.ref)}/capture`, { method: "POST", headers: Object.assign({ "PayPal-Request-Id": pay.id + "-cap" }, h), body: "{}" });
  if (!r.ok) {
    r = await http(ppBase() + `/v2/checkout/orders/${encodeURIComponent(pay.ref)}`, { headers: h }); // đã thu trước đó / khách chưa duyệt
    if (!r.ok) throw provErr("PayPal", r);
  }
  if (r.data.status !== "COMPLETED") return { paid: false, state: String(r.data.status || "").toLowerCase() };
  const caps = [].concat(...(r.data.purchase_units || []).map((u) => ((u.payments || {}).captures || [])));
  const got = caps.filter((c) => c.status === "COMPLETED" && c.amount && c.amount.currency_code === "USD").reduce((s, c) => s + Number(c.amount.value), 0);
  return { paid: got + 0.001 >= pay.amount, state: "completed", txn: caps[0] && caps[0].id };
}

// ---------- Stripe (thẻ Visa / Mastercard / Apple Pay / Google Pay) ----------
const form = (o, pre = "") => Object.entries(o).flatMap(([k, v]) => {
  const key = pre ? `${pre}[${k}]` : k;
  return v && typeof v === "object" ? [form(v, key)] : [encodeURIComponent(key) + "=" + encodeURIComponent(v)];
}).join("&");
async function stCreate(pay, base) {
  const r = await http("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: "Bearer " + env("STRIPE_SECRET_KEY"), "Content-Type": "application/x-www-form-urlencoded", "Idempotency-Key": pay.id },
    body: form({
      mode: "payment", client_reference_id: pay.id,
      success_url: base + "/?billing=return&pid=" + pay.id, cancel_url: base + "/?billing=cancel&pid=" + pay.id,
      line_items: { 0: { quantity: 1, price_data: { currency: "usd", unit_amount: Math.round(pay.amount * 100), product_data: { name: pay.description } } } },
      metadata: { pid: pay.id, owner: pay.owner },
    }),
  });
  if (!r.ok || !r.data.url) throw provErr("Stripe", r);
  return { ref: r.data.id, url: r.data.url };
}
async function stCheck(pay) {
  const r = await http("https://api.stripe.com/v1/checkout/sessions/" + encodeURIComponent(pay.ref), { headers: { Authorization: "Bearer " + env("STRIPE_SECRET_KEY") } });
  if (!r.ok) throw provErr("Stripe", r);
  const paid = r.data.payment_status === "paid" && r.data.currency === "usd" && Number(r.data.amount_total) >= Math.round(pay.amount * 100);
  return { paid, state: r.data.status === "expired" ? "expired" : paid ? "completed" : "pending", txn: r.data.payment_intent };
}

/* ======================= Nghiệp vụ ======================= */
const rid = () => "pay_" + crypto.randomBytes(9).toString("hex");
const iso = (d) => new Date(d).toISOString();
const addMonths = (d, n) => { const x = new Date(d); x.setUTCMonth(x.getUTCMonth() + n); return x; };

function subView(sub, plans) {
  if (!sub) return { active: false, plan: null };
  const active = new Date(sub.periodEnd) > new Date();
  const p = plans.find((x) => x.id === sub.plan);
  return { active, plan: sub.plan, planName: p ? p.name : sub.plan, periodEnd: sub.periodEnd, since: sub.since || null };
}
const pubPay = ({ owner, url, raw, ...p }) => p;

async function overview(owner, isAdmin) {
  const plans = await getPlans();
  const prov = providers();
  return {
    plans, cycles: Object.keys(CYCLES), providers: prov, test: testMode(), networks: NP_NETWORKS,
    subscription: subView(await getSub(owner), plans),
    payments: (await listPayments(owner, 30)).map(pubPay),
    isAdmin: !!isAdmin,
    setup: isAdmin ? { publicUrl: !!config.publicUrl } : undefined,
  };
}

async function checkout(owner, { plan, cycle, provider, network } = {}) {
  const plans = await getPlans();
  const p = plans.find((x) => x.id === plan);
  if (!p) throw new BErr(400, "Không tìm thấy gói", "Plan not found");
  if (!CYCLES[cycle]) throw new BErr(400, "Chu kỳ không hợp lệ", "Invalid billing cycle");
  if (!providers()[provider]) throw new BErr(400, "Cổng thanh toán này chưa được bật", "This payment method is not enabled");
  if (provider === "nowpayments" && network && !NP_NETWORKS[network]) throw new BErr(400, "Mạng USDT không hợp lệ", "Invalid USDT network");
  // chống spam: tối đa 10 đơn đang chờ mỗi tài khoản trong 1 giờ
  const recent = (await listPayments(owner, 20)).filter((x) => x.status === "pending" && Date.now() - new Date(x.createdAt) < 3600e3);
  if (recent.length >= 10) throw new BErr(429, "Bạn đã tạo quá nhiều đơn chưa thanh toán. Thử lại sau ít phút.", "Too many unpaid orders. Please try again later.");
  const base = config.publicUrl || "";
  if (!base) throw new BErr(500, "Chưa đặt PUBLIC_URL nên không tạo được link thanh toán", "PUBLIC_URL is not set");
  const months = CYCLES[cycle];
  const pay = {
    id: rid(), owner, provider, plan: p.id, planName: p.name, cycle, months,
    amount: cycle === "yearly" ? p.yearly : p.monthly, currency: "USD",
    network: provider === "nowpayments" ? network || "usdttrc20" : null,
    description: `Raccoon ${p.name} — ${months === 12 ? "1 year" : "1 month"}`,
    status: "pending", createdAt: iso(Date.now()), paidAt: null, ref: null,
  };
  const r = provider === "nowpayments" ? await npCreate(pay, base) : provider === "paypal" ? await ppCreate(pay, base) : await stCreate(pay, base);
  pay.ref = r.ref; pay.url = r.url;
  await savePayment(pay);
  return { id: pay.id, url: r.url };
}

// Ghi nhận đã thanh toán + gia hạn gói (chỉ chạy 1 lần cho mỗi đơn)
const inflight = new Map(); // pid -> Promise: không xử lý song song cùng 1 đơn (khách bấm 2 lần / IPN gửi lặp)
function once(pid, fn) {
  const prev = inflight.get(pid) || Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  inflight.set(pid, next);
  next.finally(() => { if (inflight.get(pid) === next) inflight.delete(pid); }).catch(() => {});
  return next;
}
async function markPaid(pay, extra = {}) {
  const fresh = await getPayment(pay.id); // đọc lại: có thể đã được ghi nhận bởi lượt khác
  if (fresh && fresh.status === "paid") { Object.assign(pay, fresh); return pay; }
  if (pay.status === "paid") return pay;
  pay.status = "paid"; pay.paidAt = iso(Date.now()); Object.assign(pay, extra);
  const cur = await getSub(pay.owner);
  const now = new Date();
  const from = cur && cur.plan === pay.plan && new Date(cur.periodEnd) > now ? new Date(cur.periodEnd) : now; // cùng gói → cộng dồn
  const sub = { plan: pay.plan, periodEnd: iso(addMonths(from, pay.months)), since: cur && cur.plan === pay.plan && cur.since ? cur.since : iso(now), lastPayment: pay.id };
  await saveSub(pay.owner, sub);
  await savePayment(pay);
  console.log(`billing: ${pay.owner} đã thanh toán ${pay.amount} USD qua ${pay.provider} → ${pay.plan} tới ${sub.periodEnd}`);
  return pay;
}

// Khách quay về từ cổng thanh toán → kiểm tra lại với cổng (PayPal/Stripe). USDT chờ IPN.
function confirm(owner, pid) { return once(String(pid || ""), () => confirmInner(owner, pid)); }
async function confirmInner(owner, pid) {
  const pay = await getPayment(String(pid || ""));
  if (!pay || pay.owner !== owner) throw new BErr(404, "Không tìm thấy đơn thanh toán", "Payment not found");
  if (pay.status === "pending" && pay.ref) {
    if (pay.provider === "paypal") {
      const c = await ppCapture(pay);
      if (c.paid) await markPaid(pay, { txn: c.txn });
    } else if (pay.provider === "stripe") {
      const c = await stCheck(pay);
      if (c.paid) await markPaid(pay, { txn: c.txn });
      else if (c.state === "expired") { pay.status = "expired"; await savePayment(pay); }
    }
  }
  return { payment: pubPay(pay), subscription: subView(await getSub(owner), await getPlans()) };
}

async function cancel(owner, pid) {
  const pay = await getPayment(String(pid || ""));
  if (!pay || pay.owner !== owner) throw new BErr(404, "Không tìm thấy đơn thanh toán", "Payment not found");
  if (pay.status === "pending" && pay.provider !== "nowpayments") { pay.status = "canceled"; await savePayment(pay); }
  return { payment: pubPay(pay) };
}

// IPN từ NOWPayments (không cần đăng nhập — xác thực bằng chữ ký)
async function nowpaymentsIpn(body, sig) {
  if (!npVerify(body, sig)) throw new BErr(401, "Sai chữ ký IPN", "Bad IPN signature");
  return once(String(body.order_id || ""), () => ipnInner(body));
}
async function ipnInner(body) {
  const pay = await getPayment(String(body.order_id || ""));
  if (!pay || pay.provider !== "nowpayments") return { ignored: true };
  const st = String(body.payment_status || "");
  pay.providerStatus = st;
  if (st === "finished" || st === "confirmed") {
    // đối chiếu số tiền theo USD của hoá đơn
    if (Number(body.price_amount) + 0.001 < pay.amount || String(body.price_currency || "").toLowerCase() !== "usd") {
      pay.status = "review"; pay.note = "Số tiền IPN không khớp"; await savePayment(pay);
      return { ok: true, review: true };
    }
    await markPaid(pay, { txn: String(body.payment_id || ""), paidCurrency: body.pay_currency, paidAmount: body.actually_paid });
  } else if (st === "partially_paid") {
    pay.status = "partial"; pay.paidAmount = body.actually_paid; await savePayment(pay);
  } else if (st === "expired" || st === "failed" || st === "refunded") {
    if (pay.status !== "paid") { pay.status = st; await savePayment(pay); }
  } else {
    await savePayment(pay); // waiting / confirming / sending
  }
  return { ok: true };
}

/* ======================= Quản trị ======================= */
async function adminOverview() {
  const [plans, payments, subs] = await Promise.all([getPlans(), listPayments(null, 200), listSubs()]);
  const paid = payments.filter((x) => x.status === "paid" && x.provider !== "manual");
  return {
    plans, providers: providers(), test: testMode(), publicUrl: !!config.publicUrl,
    payments: payments.map(({ url, ...p }) => p),
    subs: subs.map((s) => Object.assign(s, { active: new Date(s.periodEnd) > new Date() })),
    revenue: { count: paid.length, usd: Math.round(paid.reduce((s, x) => s + x.amount, 0) * 100) / 100 },
  };
}
// Kích hoạt tay (chuyển khoản ngân hàng, tặng dùng thử…)
async function grant(adminName, { username, plan, months, note } = {}) {
  const owner = String(username || "").trim().toLowerCase();
  if (!owner) throw new BErr(400, "Thiếu tài khoản", "Username is required");
  const plans = await getPlans();
  const p = plans.find((x) => x.id === plan);
  if (!p) throw new BErr(400, "Không tìm thấy gói", "Plan not found");
  const n = parseInt(months, 10);
  if (!(n >= 1 && n <= 36)) throw new BErr(400, "Số tháng 1–36", "Months must be 1–36");
  const pay = { id: rid(), owner, provider: "manual", plan: p.id, planName: p.name, cycle: "manual", months: n, amount: 0, currency: "USD",
    description: `Manual: ${p.name} × ${n} month(s)`, status: "pending", createdAt: iso(Date.now()), paidAt: null, ref: null,
    note: String(note || "").slice(0, 200), grantedBy: adminName || "" };
  await markPaid(pay);
  return pay;
}

module.exports = { BErr, overview, checkout, confirm, cancel, nowpaymentsIpn, adminOverview, setPlans, grant, getPlans, providers,
  _test: { npVerify, sortDeep, form, DEFAULT_PLANS } };
