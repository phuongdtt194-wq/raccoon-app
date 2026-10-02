const dns = require("node:dns").promises;

async function safe(fn) {
  try { return await fn(); } catch (e) { return null; }
}

// Trả A (IPv4), MX, NS cho tên miền. null nếu không có / lỗi.
async function lookupDns(domain) {
  const [a, mx, ns] = await Promise.all([
    safe(() => dns.resolve4(domain)),
    safe(() => dns.resolveMx(domain)),
    safe(() => dns.resolveNs(domain)),
  ]);
  return {
    a: a || [],
    mx: (mx || []).sort((x, y) => x.priority - y.priority),
    ns: ns || [],
    hasMX: !!(mx && mx.length),
  };
}

module.exports = { lookupDns };
