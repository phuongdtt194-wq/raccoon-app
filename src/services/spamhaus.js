const dns = require("node:dns").promises;

// Tra Spamhaus bằng DNSBL lookup (không cần API key).
// DBL (domain-based): <domain>.dbl.spamhaus.org  -> trả 127.0.1.x nếu bị liệt kê.
// ZEN (IP-based):     <reversed-ip>.zen.spamhaus.org cho từng A record.
// Lưu ý: dùng dịch vụ DNS public lớn (vd 8.8.8.8) có thể bị Spamhaus chặn tra cứu;
// production nên dùng resolver riêng hoặc Spamhaus Data Query Service (DQS).

async function resolveListed(name) {
  try {
    const a = await dns.resolve4(name);
    return { listed: true, codes: a };
  } catch (e) {
    if (e && (e.code === "ENOTFOUND" || e.code === "ENODATA")) return { listed: false, codes: [] };
    return { listed: false, codes: [], error: e.code || String(e) };
  }
}

function reverseIp(ip) { return ip.split(".").reverse().join("."); }

async function spamhausCheck(domain, ips = []) {
  const dbl = await resolveListed(`${domain}.dbl.spamhaus.org`);
  let zen = { listed: false, codes: [] };
  if (ips && ips.length) {
    const z = await resolveListed(`${reverseIp(ips[0])}.zen.spamhaus.org`);
    zen = z;
  }
  return {
    dbl: dbl.listed,
    zen: zen.listed,
    dblCodes: dbl.codes,
    zenCodes: zen.codes,
    note: dbl.error || zen.error ? "Resolver có thể bị giới hạn tra cứu Spamhaus (cân nhắc DQS)." : undefined,
  };
}

module.exports = { spamhausCheck };
