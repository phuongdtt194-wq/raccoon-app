// Dịch lỗi kỹ thuật → "Lý do" + "Cách xử lý" cho người dùng Telegram.
const RULES = [
  // Cú pháp
  [/Mỗi dòng cần đúng 2 domain|Thiếu URL đích/, "Dòng này không đủ 2 domain, hoặc dấu - viết dính vào domain", "Gõ lại dạng: a.com - b.com (có dấu cách hai bên dấu -)"],
  // Ép index (SpeedyIndex)
  [/^Vượt giới hạn/, (m, t) => t.replace(/ \(đổi.*/, ""), "Gửi ít domain hơn, hoặc quản trị viên tăng giới hạn ở Ép index › Cài đặt"],
  [/^Không đủ token/, (m, t) => t, "Nạp thêm token trên SpeedyIndex rồi gửi lại"],
  [/đã gửi trong 7 ngày/, (m, t) => t, "Đợi báo cáo sau 7 ngày rồi mới gửi lại được"],
  [/đang chuyển hướng sang (\S+) nên không ép index/, (m) => "Domain này đang 301 sang " + m[1], "Ép index domain đích thay vì domain cũ"],
  [/^Chưa kết nối tài khoản Google|^Kết nối Google đã hết hiệu lực/, (m, t) => t.split(",")[0], "Quản trị viên vào web Raccoon › Search Console › Cài đặt bấm Kết nối Google"],
  [/^Domain đang chuyển hướng sang (\S+)$/, (m) => "Domain này đang 301 sang " + m[1], "Tối ưu domain đích thay vì domain cũ"],
  [/^Không tìm thấy zone Cloudflare của (\S+)/, (m) => m[1] + " không nằm trong tài khoản Cloudflare nào đã nối với Raccoon", "Kiểm tra chính tả. Nếu đúng, thêm token của tài khoản đang giữ domain ở mục Kết nối Cloudflare"],
  [/^Không lấy được danh sách page/, (m, t) => t, "Kiểm tra web có phải WordPress và có bị chặn bot không. Chưa gửi gì, không mất token"],
  [/^Trang chủ chưa trả 200/, (m, t) => t, "Mở thử web. Lên rồi thì gửi lại lệnh"],
  [/API key SpeedyIndex/, (m, t) => t.split(" — ")[0], "Quản trị viên vào web Raccoon › Ép index › Cài đặt để thêm key"],
  [/^SpeedyIndex:|SpeedyIndex không|kết nối được SpeedyIndex/, (m, t) => t, "Thử lại sau vài phút"],
  [/^Chưa ép index được \S+: (.+)/, (m) => "Web đã xong, chỉ phần ép index chưa gửi được: " + m[1], "Sửa theo lý do trên rồi gửi /id cho domain đích"],
  [/chỉ cần 1 domain mỗi dòng/, "Lệnh tạo web mới chỉ nhận 1 domain mỗi dòng", "Gõ lại dạng: /wp a.com. Nhiều web thì mỗi domain một dòng"],
  [/^Domain này đã có droplet (.+)/, (m) => "Domain này đã có máy riêng: " + m[1] + ". Dừng lại để không đè lên web đang chạy", "Kiểm tra lại tên miền. Muốn làm web mới thì xoá máy cũ trên web Raccoon trước"],
  [/^Domain này đang được dùng \((.+)\)/, (m) => "Domain này đang được dùng: " + m[1] + ". Dừng lại để không làm sập web đang chạy", "Kiểm tra lại tên miền. Nếu đúng là muốn thay, chạy trên web Raccoon › Tạo web mới (có bước xem trước)"],
  [/Không tìm thấy máy nào đang chạy (\S+)/, (m) => "Không có droplet nào đang chạy " + m[1] + " trong tài khoản DigitalOcean này", "Kiểm tra chính tả. Web nằm ở nhà cung cấp khác thì Raccoon không nâng cấp được"],
  [/Cấu hình phải viết dạng/, (m, t) => t, "Gõ lại dạng: /upgrade a.com 4-8 (4 vCPU, 8 GB)"],
  [/^Không có cấu hình|^Máy đang đúng cấu hình|^Máy đã ở cấu hình cao nhất|^Không hạ thấp hơn|(thấp|cao) hơn máy hiện tại/, (m, t) => t, "Xem các cấu hình chọn được trên web Raccoon › Clone & 301 › Droplet › Đổi cấu hình"],
  [/DigitalOcean báo lỗi khi/, (m, t) => t, "Thử lại sau vài phút. Vẫn lỗi thì thử cấu hình khác"],
  [/nhưng web \S+ chưa mở được/, (m, t) => t, "Máy đang khởi động hoặc vẫn bị tấn công. Đợi vài phút rồi mở lại web; bị DDoS thì bật Under Attack Mode ở DDOS Defense"],
  [/không có loại máy/, (m, t) => t.split(" — ")[0], "Quản trị viên chọn loại máy hoặc khu vực khác ở Tạo web mới › Cài đặt"],
  [/^Domain không hợp lệ|Domain (nguồn|đích) không hợp lệ|không phải tên miền hợp lệ|không phải URL hợp lệ/, (m, t) => t, "Kiểm tra lại chính tả tên miền"],
  [/Nguồn và đích giống nhau/, "Domain nguồn và đích là một", "Sửa lại domain đích"],
  [/Đích đang là nguồn của dòng khác/, "Domain đích lại là nguồn của một dòng khác trong cùng tin nhắn", "Gửi thành 2 lệnh, đợi lệnh đầu xong mới gửi lệnh sau"],
  [/Nguồn trùng|Đích trùng|Trùng nguồn/, (m, t) => t, "Bỏ bớt dòng trùng"],
  [/Tối đa \d+ dòng/, (m, t) => t, "Chia thành nhiều tin nhắn"],
  // Kiểm tra trước khi chạy
  [/Không tìm thấy droplet (\S+)/, (m) => "DigitalOcean không có droplet nào tên " + m[1], "Kiểm tra domain nguồn có đúng không. Nếu đúng, vào DigitalOcean đổi tên máy thành đúng tên trên"],
  [/droplet cùng tên/, (m, t) => t.split(" — ")[0], "Vào DigitalOcean đổi tên hoặc xoá bớt máy thừa để Raccoon biết clone từ máy nào"],
  [/đích đã có droplet (\S+) \(([^)]*)\)/, (m) => "Domain đích đã có máy riêng: " + m[1] + " (" + m[2] + "). Dừng lại để không đè lên web đang chạy", "Kiểm tra có gõ ngược nguồn và đích không. Nếu đúng là muốn đè thì chạy trên web Raccoon"],
  [/Không tìm thấy zone Cloudflare nào chứa tên đích (\S+)|Domain đích không còn trong/, (m) => "Không có domain nào trong các tài khoản Cloudflare đã nối với Raccoon chứa tên đích" + (m[1] ? " " + m[1] : ""), "Kiểm tra chính tả. Nếu đúng, thêm domain gốc của nó vào Cloudflare rồi gửi lại lệnh"],
  [/Domain nguồn không c(ó|òn) trong|Tên miền nguồn không nằm trong/, "Domain nguồn chưa có trong tài khoản Cloudflare nào đã nối với Raccoon nên không đặt 301 được", "Thêm domain vào Cloudflare. Nếu chỉ cần clone thì dùng /clone"],
  [/đang “(\w+)” trên Cloudflare/, (m) => "Domain đích chưa kích hoạt trên Cloudflare (trạng thái " + m[1] + ") nên máy mới không lấy được SSL", "Đổi nameserver của domain sang Cloudflare, chờ hiện Active rồi gửi lại"],
  [/nằm trong (một )?lượt khác/, "Một trong hai domain đang được xử lý ở lệnh khác chưa xong", "Đợi bot báo xong lệnh kia rồi gửi lại"],
  // SSH / chế độ Subdomain
  [/Raccoon chưa có SSH key/, "Raccoon chưa có SSH key để vào máy chủ", "Quản trị viên vào web Raccoon › Clone & 301 › Cài đặt bấm Tạo SSH key"],
  [/Droplet chưa (có SSH key của|mở cổng cho) Raccoon/, (m, t) => t, "Vào web Raccoon › Clone & 301 › Cài đặt chép dòng lệnh SSH, dán vào Web Console của droplet đó một lần rồi gửi lại"],
  [/Không SSH được/, (m, t) => t, "Kiểm tra máy có đang bật không, rồi gửi lại lệnh"],
  [/đang chạy tên (\S+), không phải/, (m, t) => t, "Kiểm tra lại domain nguồn, hoặc gõ đúng tên web đang chạy trên máy"],
  [/còn chạy domain khác/, (m, t) => t.split(" — ")[0], "Dùng /clone301 để tạo máy riêng cho domain này"],
  [/DNS của .* đang trỏ về/, (m, t) => t.split(" — ")[0], "Kiểm tra lại domain nguồn. Nếu đúng, sửa DNS nguồn về đúng máy rồi chạy lại"],
  [/đã có droplet riêng/, (m, t) => t, "Chọn tên đích khác, hoặc xoá máy đó trên web nếu không dùng"],
  [/Chưa đổi được tên droplet/, "Web và 301 đã xong, chỉ còn tên droplet chưa đổi", "Vào DigitalOcean đổi tên tay, hoặc bấm Chạy tiếp trên web"],
  [/đã (khôi phục|trả lại)/, (m, t) => t, "Web vẫn chạy như cũ. Chụp tin này gửi quản trị viên Raccoon"],
  // Token / quyền / hạn mức
  [/Chưa có token DigitalOcean/, "Raccoon chưa có token DigitalOcean", "Quản trị viên vào web Raccoon › Clone & 301 › Cài đặt để thêm token"],
  [/Token DigitalOcean không đúng/, "Token DigitalOcean sai hoặc đã hết hạn", "Quản trị viên tạo token mới rồi dán vào Clone & 301 › Cài đặt"],
  [/Token DigitalOcean thiếu quyền/, (m, t) => t, "Quản trị viên tạo lại token với quyền Full Access"],
  [/SSH key tên/, "Tài khoản DigitalOcean chưa có SSH key “do-admin”", "Quản trị viên thêm lại key này trên DigitalOcean"],
  [/droplet limit|exceed/i, "Tài khoản DigitalOcean đã chạm giới hạn số droplet", "Xoá bớt droplet không dùng, hoặc xin DigitalOcean tăng giới hạn"],
  [/not available in|size is not|currently unavailable/i, "DigitalOcean tạm hết loại máy này ở khu vực của máy nguồn", "Thử lại sau ít giờ"],
  [/payment|billing|balance/i, "DigitalOcean từ chối vì vấn đề thanh toán", "Kiểm tra thẻ / số dư trên DigitalOcean"],
  [/hết \d+ (Page|Redirect) Rules/, (m, t) => t, "Vào Cloudflare xoá bớt luật cũ của domain nguồn rồi gửi lại"],
  [/Token thiếu quyền|Authentication error|\b10000\b|\b9109\b|Unauthorized/i, "Token Cloudflare của domain này không đủ quyền", "Quản trị viên cấp quyền DNS, Page Rules và Single Redirect (Edit) cho token ở mục Kết nối Cloudflare"],
  [/Không kết nối được (DigitalOcean|Cloudflare)/, (m) => m[1] + " không phản hồi", "Thử lại sau vài phút"],
  [/bận quá lâu/, (m, t) => t, "Đợi vài phút rồi chạy tiếp"],
  [/chụp snapshot|Chụp snapshot|không thấy snapshot/, (m, t) => t, "Thử lại sau vài phút. Nếu vẫn lỗi, kiểm tra máy nguồn có đang bật không"],
  // Web đích không lên
  [/chưa trả 200.*\((ECONNREFUSED|timeout|ETIMEDOUT|ECONNRESET)[^)]*\)/, "Máy mới đã tạo nhưng web server trên đó chưa bật", "Đợi thêm vài phút rồi bấm Chạy tiếp trên web. Vẫn lỗi thì xem file .log trong /root trên máy mới"],
  [/chưa trả 200.*\((CERT|ERR_TLS|ERR_SSL|EPROTO|UNABLE|SELF|DEPTH)[^)]*\)/i, "Máy mới chưa lấy được chứng chỉ SSL cho domain đích", "Kiểm tra nameserver của domain đích đã trỏ về Cloudflare chưa, đợi vài phút rồi bấm Chạy tiếp trên web"],
  [/chưa trả 200.*\(HTTP 5\d\d\)/, (m) => "Máy mới đã chạy nhưng WordPress báo lỗi " + m[0].match(/HTTP \d+/)[0], "Nếu là web clone, kiểm tra máy nguồn có lỗi giống vậy không. Không phải thì xem MySQL / PHP trên máy mới rồi bấm Chạy tiếp"],
  [/chưa trả 200.*\(chuyển sang ([^)]+)\)/, (m) => "Web đích mở ra lại chuyển sang " + m[1], "Kiểm tra plugin chuyển hướng hoặc địa chỉ web trong WordPress trên máy mới, rồi bấm Chạy tiếp"],
  [/chưa trả 200.*\((.+?)\)/, (m) => "Web đích chưa mở được (" + m[1] + ")", "Đợi vài phút rồi bấm Chạy tiếp trên web"],
  // 301 / xoá
  [/kiểm tra chưa đúng \((.+)\)$/, (m) => "Đã đặt 301 nhưng mở thử chưa thấy chuyển (" + m[1] + ")", "Thường do DNS chưa cập nhật kịp. Đợi 5–10 phút rồi mở thử domain nguồn; vẫn sai thì bấm Chạy tiếp trên web"],
  [/Chưa xoá được snapshot tạm/, "Việc chính đã xong, chỉ còn sót snapshot tạm trên DigitalOcean", "Vào DigitalOcean › Backups & Snapshots xoá tay để khỏi tốn phí lưu"],
];
function explain(raw) {
  const t = String((raw && (raw.vi || raw.message)) || raw || "không rõ").trim();
  for (const [re, why, fix] of RULES) {
    const m = t.match(re);
    if (m) return { why: typeof why === "function" ? why(m, t) : why, fix };
  }
  return { why: t, fix: "Thử lại một lần. Vẫn lỗi thì chụp tin này gửi quản trị viên Raccoon" };
}
const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const html = (raw, pad) => { const e = explain(raw), p = pad || ""; return p + "<b>Lý do:</b> " + esc(e.why) + "\n" + p + "<b>Cách xử lý:</b> " + esc(e.fix); };
module.exports = { explain, html };
