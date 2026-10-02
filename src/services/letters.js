// Soạn nội dung đơn báo cáo abuse & đơn kháng cáo (bằng tiếng Việt).

function reportLetter({ domain, brand, evidence, receiver }) {
  return [
    "ĐƠN BÁO CÁO VI PHẠM / ABUSE REPORT",
    "------------------------------------",
    "Kính gửi: " + (receiver || "Nhà cung cấp"),
    "Ngày: " + new Date().toLocaleDateString("vi-VN"),
    "",
    "Tên miền vi phạm: " + domain,
    "Thương hiệu bị giả mạo: " + (brand || "(thương hiệu của chúng tôi)"),
    "",
    "Nội dung:",
    'Tên miền trên đang mạo nhận thương hiệu "' + (brand || "của chúng tôi") +
      '", gây nhầm lẫn cho khách hàng và có dấu hiệu lừa đảo (phishing). ' +
      "Chúng tôi là chủ sở hữu hợp pháp của thương hiệu/tên miền gốc.",
    "",
    "Bằng chứng kèm theo: " + (evidence || "(ảnh chụp, so sánh với trang gốc, WHOIS)"),
    "",
    "Đề nghị: kiểm tra và tạm ngừng/gỡ bỏ tên miền vi phạm theo chính sách chống lạm dụng.",
    "",
    "Trân trọng,",
    "(Người đại diện chủ thương hiệu)",
  ].join("\n");
}

const APPEAL = {
  cloudflare: (d, ev) => `KÍNH GỬI CLOUDFLARE TRUST & SAFETY,\n\nTên miền: ${d}\nNgày: ${today()}\n\nChúng tôi khiếu nại việc gắn cờ cảnh báo đối với ${d} (False Positive).\n- Đây là dịch vụ hợp pháp thuộc sở hữu của chúng tôi, không phishing, không mã độc.\n- Toàn bộ mã nguồn đã được rà soát sạch.\n- Bằng chứng: ${ev}\n\nĐề nghị kiểm tra lại và gỡ cờ cảnh báo.\n\nTrân trọng,\nBộ phận Pháp lý & Bảo mật`,
  google: (d, ev) => `KÍNH GỬI GOOGLE SAFE BROWSING,\n\nĐề nghị xem xét lại (Request a Review) cảnh báo đối với: ${d}\n- ${d} là website chính thức của chúng tôi.\n- Đã quét toàn diện qua Search Console Security Issues (0 threats).\n- Bằng chứng: ${ev}\n\nYêu cầu gỡ cảnh báo trên Chrome / Safe Browsing.\n\nTrân trọng,\nWebmaster`,
  spamhaus: (d, ev) => `KÍNH GỬI SPAMHAUS (DELIST),\n\nTên miền: ${d}\n- Không gửi spam, không liên quan botnet.\n- Đã cấu hình SPF, DKIM, DMARC p=reject.\n- Bằng chứng: ${ev}\n\nĐề nghị kiểm tra và gỡ khỏi DBL.\n\nXin cảm ơn.`,
  registrar: (d, ev) => `KÍNH GỬI BỘ PHẬN ABUSE CỦA REGISTRAR,\n\nV/v: kháng nghị thông báo tạm dừng đối với: ${d}\n- Tên miền thuộc sở hữu hợp pháp, tuân thủ ToS.\n- Khiếu nại trước đó là sai sự thật.\n- Hồ sơ: ${ev}\n\nĐề nghị giữ nguyên trạng thái Active.`,
  urlhaus: (d, ev) => `KÍNH GỬI URLHAUS / ABUSE.CH,\n\nYêu cầu phản hồi False Positive cho: ${d}\n- File/URL là hợp pháp, không chứa chữ ký độc hại.\n- Bằng chứng: ${ev}\n\nĐề nghị gỡ nhãn khỏi cơ sở dữ liệu.`,
};
function today() { return new Date().toISOString().split("T")[0]; }

function appealLetter({ domain, target, evidence }) {
  const fn = APPEAL[target] || APPEAL.cloudflare;
  return fn(domain, evidence || "(giấy phép kinh doanh, WHOIS verified)");
}

module.exports = { reportLetter, appealLetter };
