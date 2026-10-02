// Chấm điểm rủi ro từ các tín hiệu THẬT thu được.
// Đầu vào: { ageDays, hasMX, blacklisted, vtMalicious, vtSuspicious, suspiciousName }

function riskScore(sig = {}) {
  let score = 10;
  const flags = [];

  if (typeof sig.ageDays === "number") {
    if (sig.ageDays < 30) { score += 28; flags.push({ k: "Tuổi tên miền", v: sig.ageDays + " ngày", bad: true }); }
    else if (sig.ageDays < 90) { score += 14; flags.push({ k: "Tuổi tên miền", v: sig.ageDays + " ngày", bad: true }); }
    else { flags.push({ k: "Tuổi tên miền", v: sig.ageDays + " ngày", bad: false }); }
  }
  if (sig.hasMX) { score += 14; flags.push({ k: "Bản ghi MX", v: "Có (gửi mail được)", bad: true }); }
  else { flags.push({ k: "Bản ghi MX", v: "Không", bad: false }); }

  if (sig.blacklisted) { score += 18; flags.push({ k: "Blacklist", v: "Listed", bad: true }); }
  else { flags.push({ k: "Blacklist", v: "Sạch", bad: false }); }

  if (sig.vtMalicious > 0) { score += Math.min(30, sig.vtMalicious * 5); flags.push({ k: "VirusTotal", v: sig.vtMalicious + " độc hại", bad: true }); }
  else if (sig.vtSuspicious > 0) { score += 8; flags.push({ k: "VirusTotal", v: sig.vtSuspicious + " nghi ngờ", bad: true }); }

  if (sig.suspiciousName) { score += 10; flags.push({ k: "Từ khoá nghi vấn", v: "Có", bad: true }); }

  score = Math.max(0, Math.min(99, Math.round(score)));
  const level = score >= 70 ? "crit" : score >= 45 ? "warn" : "ok";
  return { score, level, flags };
}

const SUSPICIOUS_RE = /verify|secure|login|account|bank|wallet|-vn|vn-|official|pay|khuyenmai|uudai|xacminh|xacthuc|dangnhap/i;
function suspiciousName(domain) { return SUSPICIOUS_RE.test(domain || ""); }

module.exports = { riskScore, suspiciousName };
