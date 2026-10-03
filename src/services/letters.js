// Soạn nội dung đơn báo cáo abuse & đơn kháng cáo (bằng tiếng Việt).
// Nội dung được soạn RIÊNG theo từng loại nhà cung cấp tiếp nhận.

function viDate() { return new Date().toLocaleDateString("vi-VN"); }

// Mỗi nhà cung cấp có trọng tâm khác nhau → thân đơn khác nhau.
const REPORT_BODY = {
  registrar: (d, b) =>
    "Chúng tôi là chủ sở hữu hợp pháp của thương hiệu \"" + b + "\". Tên miền " + d +
    " đang được dùng để mạo danh thương hiệu/tên miền gốc của chúng tôi nhằm lừa đảo người dùng (phishing), vi phạm chính sách chống lạm dụng của quý Registrar và các điều khoản của ICANN.\n\n" +
    "Đề nghị: xác minh và TẠM NGỪNG/THU HỒI (suspend) tên miền vi phạm, hoặc chuyển hồ sơ tới chủ thể đăng ký để xử lý.",
  host: (d, b) =>
    "Website đặt tại hạ tầng của quý nhà cung cấp, tên miền " + d +
    ", đang giả mạo thương hiệu \"" + b + "\" của chúng tôi để thu thập thông tin đăng nhập/thanh toán của người dùng (phishing).\n\n" +
    "Đề nghị: gỡ bỏ nội dung vi phạm hoặc tạm ngừng dịch vụ lưu trữ (hosting) đối với tên miền này theo chính sách AUP/abuse.",
  cloudflare: (d, b) =>
    "Tên miền " + d + " sử dụng dịch vụ của Cloudflare và đang mạo danh thương hiệu \"" + b +
    "\" của chúng tôi để lừa đảo (phishing). Chúng tôi gửi báo cáo theo biểu mẫu Trust & Safety của Cloudflare.\n\n" +
    "Đề nghị: chuyển tiếp báo cáo tới nhà cung cấp hạ tầng phía sau (origin host) và registrar, đồng thời áp dụng biện pháp cảnh báo phù hợp.",
  google: (d, b) =>
    "Trang " + d + " giả mạo thương hiệu \"" + b +
    "\" của chúng tôi, lừa người dùng cung cấp thông tin đăng nhập/thanh toán. Chúng tôi báo cáo trang lừa đảo qua Google Safe Browsing.\n\n" +
    "Đề nghị: đưa trang vào danh sách cảnh báo \"Deceptive site\" trên Chrome/Safe Browsing.",
  spamhaus: (d, b) =>
    "Tên miền " + d + " phục vụ hạ tầng lừa đảo/mạo danh thương hiệu \"" + b +
    "\" của chúng tôi. Chúng tôi đề nghị đưa tên miền vào danh sách DBL.\n\n" +
    "Đề nghị: đánh giá và niêm yết tên miền vào Domain Block List (DBL).",
  scam: (d) =>
    "Website tại " + d + " đang tổ chức/quảng bá CỜ BẠC TRÁI PHÉP và/hoặc có dấu hiệu " +
    "LỪA ĐẢO chiếm đoạt tài sản, vi phạm pháp luật Việt Nam (tổ chức đánh bạc, lừa đảo) " +
    "và vi phạm chính sách chống lạm dụng (AUP) của quý nhà cung cấp.\n\n" +
    "Đề nghị: kiểm tra và gỡ bỏ/tạm ngừng dịch vụ đối với website/tên miền vi phạm. " +
    "Vụ việc cũng đã/đang được trình báo tới cơ quan chức năng có thẩm quyền.",
};

// Thông báo gỡ bỏ theo DMCA (17 U.S.C. §512) — kèm các tuyên bố bắt buộc.
function dmcaLetter({ domain, brand, evidence, receiver }) {
  const b = brand || "(tác phẩm/website của chúng tôi)";
  return [
    "THÔNG BÁO GỠ BỎ THEO DMCA / DMCA TAKEDOWN NOTICE",
    "------------------------------------------------",
    "Kính gửi / To: " + (receiver || "DMCA Designated Agent / Copyright Agent"),
    "Ngày / Date: " + viDate(),
    "",
    "1. Tác phẩm có bản quyền bị xâm phạm / Copyrighted work:",
    "   " + b + " (nội dung/giao diện/hình ảnh gốc của chúng tôi).",
    "",
    "2. Nội dung vi phạm / Infringing material (URL):",
    "   " + domain,
    "",
    "3. Bằng chứng / Evidence: " + (evidence || "(link bản gốc, ảnh so sánh, ngày xuất bản)"),
    "",
    "4. Thông tin liên hệ / Contact information of complaining party:",
    "   Họ tên / Name: ____________________",
    "   Tổ chức / Company: ____________________",
    "   Địa chỉ / Address: ____________________",
    "   Email: ____________________   Điện thoại / Phone: ____________________",
    "",
    "5. Tuyên bố bắt buộc / Required statements:",
    "   - I have a good faith belief that use of the copyrighted material described",
    "     above is not authorized by the copyright owner, its agent, or the law.",
    "   - The information in this notification is accurate, and UNDER PENALTY OF",
    "     PERJURY, I am the copyright owner or am authorized to act on behalf of the",
    "     owner of an exclusive right that is allegedly infringed.",
    "",
    "Đề nghị / Request: gỡ bỏ hoặc vô hiệu hoá truy cập tới nội dung vi phạm nêu trên.",
    "Please remove or disable access to the infringing material described above.",
    "",
    "Chữ ký điện tử / Electronic signature: /______________________/",
    "Ngày / Date: " + viDate(),
  ].join("\n");
}

function reportLetter({ domain, brand, evidence, receiver, target }) {
  if (target === "dmca") return dmcaLetter({ domain, brand, evidence, receiver });
  const b = brand || "(thương hiệu của chúng tôi)";
  const bodyFn = REPORT_BODY[target] || REPORT_BODY.registrar;
  return [
    "ĐƠN BÁO CÁO VI PHẠM / ABUSE REPORT",
    "------------------------------------",
    "Kính gửi: " + (receiver || "Bộ phận tiếp nhận vi phạm"),
    "Ngày: " + viDate(),
    "",
    "Tên miền vi phạm: " + domain,
    "Thương hiệu bị giả mạo: " + b,
    "",
    "Nội dung:",
    bodyFn(domain, b),
    "",
    "Bằng chứng kèm theo: " + (evidence || "(ảnh chụp trang giả mạo, so sánh với trang gốc, bản ghi WHOIS/DNS)"),
    "",
    "Thông tin liên hệ: (tên, chức danh, email, điện thoại của người đại diện)",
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
