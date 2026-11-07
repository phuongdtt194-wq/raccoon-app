// Cloudflare API v4 — mọi hàm nhận token của khách làm tham số đầu
const { DErr } = require("./common");

const API = "https://api.cloudflare.com/client/v4";

// Cloudflare trả 429 / mã 971 ("Please wait and consider throttling your request speed") khi gọi dồn dập
// → tự chờ rồi thử lại (tối đa 5 lần, 2s → 4s → 8s → 15s → 20s; theo Retry-After nếu có).
// Request bị chặn vì quá tải chưa được Cloudflare thực hiện nên gửi lại là an toàn.
const RETRY_WAIT = [2000, 4000, 8000, 15000, 20000];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function cf(token, path, { method = "GET", body } = {}) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(API + path, {
        method,
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(25000),
      });
    } catch (e) {
      throw new DErr(502, "Không kết nối được Cloudflare: " + e.message, "Cannot reach Cloudflare: " + e.message);
    }
    const data = await res.json().catch(() => ({}));
    const codes = (data.errors || []).map((e) => e.code);
    const throttled = res.status === 429 || codes.includes(971) || codes.includes(10429);
    if (throttled && attempt < RETRY_WAIT.length) {
      const ra = parseInt(res.headers.get("retry-after"), 10);
      await sleep(Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 30000) : RETRY_WAIT[attempt]);
      continue;
    }
    if (!res.ok || data.success === false) {
      const m = (data.errors || []).map((e) => e.code + ": " + e.message).join("; ") || "HTTP " + res.status;
      const err = new DErr(res.status >= 500 ? 502 : 400, "Cloudflare: " + m, "Cloudflare: " + m);
      err.cfStatus = res.status;
      err.cfCodes = codes;
      throw err;
    }
    return data;
  }
}

// Kiểm tra token + liệt kê các tài khoản Cloudflare mà token truy cập được
async function verifyToken(token) {
  const v = (await cf(token, "/user/tokens/verify")).result;
  if (v.status !== "active") throw new DErr(400, `Token đang ở trạng thái "${v.status}"`, `Token status is "${v.status}"`);
  const zonesPage = await cf(token, "/zones?per_page=50");
  // Lấy tài khoản từ chính các zone (chính xác hơn /accounts với token chỉ có quyền zone)
  const accounts = new Map();
  for (const z of zonesPage.result) if (z.account) accounts.set(z.account.id, z.account.name);
  try {
    for (const a of (await cf(token, "/accounts?per_page=50")).result) accounts.set(a.id, a.name);
  } catch { /* token không có quyền đọc account — bỏ qua */ }
  return {
    expiresOn: v.expires_on || null,
    zoneCount: zonesPage.result_info ? zonesPage.result_info.total_count : zonesPage.result.length,
    accounts: [...accounts].map(([id, name]) => ({ id, name })),
  };
}

// Kiểm tra token có đủ quyền cho chuyển hướng hàng loạt trên 1 tài khoản CF
async function checkRedirectPermission(token, accountId) {
  try {
    await cf(token, `/accounts/${accountId}/rules/lists`);
    return true;
  } catch (e) {
    return false;
  }
}

async function listZones(token) {
  const all = [];
  for (let page = 1; page < 100; page++) {
    const d = await cf(token, `/zones?per_page=50&page=${page}`);
    all.push(...d.result.map((z) => ({
      id: z.id, name: z.name, status: z.status, paused: z.paused, plan: z.plan && z.plan.name,
      nameServers: z.name_servers, accountId: z.account && z.account.id, accountName: z.account && z.account.name,
    })));
    if (page >= ((d.result_info && d.result_info.total_pages) || 1)) break;
  }
  return all;
}

async function listDns(token, zoneId) {
  const all = [];
  for (let page = 1; page < 30; page++) {
    const d = await cf(token, `/zones/${zoneId}/dns_records?per_page=100&page=${page}`);
    all.push(...d.result.map(({ id, type, name, content, proxied }) => ({ id, type, name, content, proxied })));
    if (page >= ((d.result_info && d.result_info.total_pages) || 1)) break;
  }
  return all;
}

async function createDns(token, zoneId, rec) {
  return (await cf(token, `/zones/${zoneId}/dns_records`, { method: "POST", body: rec })).result;
}

module.exports = { cf, verifyToken, checkRedirectPermission, listZones, listDns, createDns };
