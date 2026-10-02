// Danh bạ liên hệ abuse dự phòng (khi RDAP không trả ra email abuse).
// Ưu tiên luôn dùng email abuse lấy được từ RDAP; bảng này chỉ là fallback + cổng web.

const REGISTRARS = {
  "namecheap":   { name: "Namecheap", abuse: "abuse@namecheap.com", portal: "https://www.namecheap.com/legal/domains/domain-abuse-policy/" },
  "godaddy":     { name: "GoDaddy", abuse: "abuse@godaddy.com", portal: "https://supportcenter.godaddy.com/AbuseReport" },
  "pa vietnam":  { name: "PA Việt Nam", abuse: "abuse@pavietnam.vn", portal: "https://www.pavietnam.vn/vn/lien-he.html" },
  "p.a vietnam": { name: "PA Việt Nam", abuse: "abuse@pavietnam.vn", portal: "https://www.pavietnam.vn/vn/lien-he.html" },
  "mat bao":     { name: "Mắt Bão", abuse: "abuse@matbao.vn", portal: "https://www.matbao.net/lien-he.html" },
  "nhan hoa":    { name: "Nhân Hoà", abuse: "abuse@nhanhoa.com", portal: "https://nhanhoa.com/lien-he.html" },
  "tucows":      { name: "Tucows", abuse: "abuse@tucows.com", portal: "https://tucowsdomains.com/report-abuse/" },
  "cloudflare":  { name: "Cloudflare", abuse: "", portal: "https://abuse.cloudflare.com/" },
  "google":      { name: "Google Domains / Squarespace", abuse: "registrar-abuse@google.com", portal: "https://support.google.com/domains/" },
};

// Cổng tiếp nhận cho các kênh KHÔNG qua email (phải submit thủ công theo chính sách của họ).
const PORTALS = {
  cloudflare: { name: "Cloudflare Abuse", portal: "https://abuse.cloudflare.com/" },
  google:     { name: "Google Safe Browsing", portal: "https://safebrowsing.google.com/safebrowsing/report_phish/" },
  spamhaus:   { name: "Spamhaus", portal: "https://www.spamhaus.org/report/" },
  urlhaus:    { name: "URLhaus / abuse.ch", portal: "https://urlhaus.abuse.ch/" },
};

function lookupRegistrar(name) {
  if (!name) return null;
  const key = String(name).toLowerCase();
  for (const k of Object.keys(REGISTRARS)) {
    if (key.includes(k)) return REGISTRARS[k];
  }
  return null;
}

module.exports = { REGISTRARS, PORTALS, lookupRegistrar };
