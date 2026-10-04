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

// Soạn nội dung theo FORM "Remove content from Google — DMCA (Search)":
// https://reportcontent.google.com/forms/dmca_search  (copy từng mục dán vào ô tương ứng)
function dmcaLetter({ domain, brand, evidence }) {
  const b = brand || "(tác phẩm/website của chúng tôi)";
  const url = /^https?:\/\//i.test(domain) ? domain : ("https://" + domain);
  return [
    "GỠ NỘI DUNG KHỎI GOOGLE SEARCH — DMCA",
    "Form: https://reportcontent.google.com/forms/dmca_search",
    "(Copy từng mục bên dưới dán vào ô tương ứng trên form)",
    "------------------------------------------------",
    "",
    "1) THÔNG TIN LIÊN HỆ / Contact information",
    "   First name (Tên): ____________________",
    "   Last name (Họ): ____________________",
    "   Company (Công ty, nếu có): ____________________",
    "   Email: ____________________",
    "   Country/Region: Vietnam",
    "",
    "2) MÔ TẢ TÁC PHẨM CÓ BẢN QUYỀN / Describe the copyrighted work",
    "   " + b + " — nội dung/giao diện/hình ảnh/bài viết gốc do chúng tôi sở hữu và chưa cho phép bên thứ ba sử dụng.",
    "",
    "3) URL BẢN GỐC HỢP PHÁP / Authorized example (URL)",
    "   ____________________ (dán link trang gốc hợp pháp của bạn)",
    "",
    "4) URL VI PHẠM CẦN GỠ / Location of infringing material",
    "   " + url,
    "",
    "5) GHI CHÚ / BẰNG CHỨNG (nếu form có ô mô tả thêm):",
    "   " + (evidence || "(ảnh so sánh trang gốc và trang vi phạm, ngày xuất bản bản gốc)"),
    "",
    "6) TUYÊN BỐ BẮT BUỘC — tích vào các ô trên form / Required sworn statements:",
    "   [ ] I have a good faith belief that the use of the copyrighted material is not authorized by the copyright owner, its agent, or the law.",
    "   [ ] The information in this notification is accurate.",
    "   [ ] UNDER PENALTY OF PERJURY, I am the copyright owner or authorized to act on behalf of the owner.",
    "",
    "7) CHỮ KÝ / Signature (gõ họ tên đầy đủ): ____________________",
    "   Ngày / Date: " + viDate(),
  ].join("\n");
}

function reportLetter({ domain, brand, evidence, receiver, target }) {
  if (target === "dmca") return dmcaLetter({ domain, brand, evidence, receiver });
  const b = brand || "(thương hiệu của chúng tôi)";
  const bodyFn = brand ? (REPORT_BODY[target] || REPORT_BODY.registrar) : (REPORT_BODY.scam || REPORT_BODY.registrar);
  return [
    "ĐƠN BÁO CÁO VI PHẠM / ABUSE REPORT",
    "------------------------------------",
    "Kính gửi: " + (receiver || "Bộ phận tiếp nhận vi phạm"),
    "Ngày: " + viDate(),
    "",
    "Tên miền vi phạm: " + domain,
    ...(brand ? ["Thương hiệu bị giả mạo: " + brand] : []),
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
