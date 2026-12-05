(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };

  /* ================= SONG NGỮ (VI/EN) ================= */
  var LANG = "vi";
  try { LANG = localStorage.getItem("rc_lang") || "vi"; } catch (e) {}
  // Từ điển Việt -> Anh. Chuỗi không có trong bảng sẽ giữ nguyên tiếng Việt.
  var EN = {
    // nav + header
    "Phát hiện": "Detection", "Trợ lý": "Assistant", "Tra cứu tên miền": "Domain lookup",
    "Kiểm tra VirusTotal": "VirusTotal check", "Báo cáo URLhaus": "URLhaus report",
    "Kiểm tra Spamhaus": "Spamhaus check", "Quản lý thương hiệu": "Brand monitoring",
    "Xử lý": "Respond", "Xử lý hàng loạt": "Bulk processing", "Báo cáo vi phạm": "Abuse report",
    "Kháng cáo domain": "Domain appeal", "Hệ thống": "System", "Thông báo Telegram": "Telegram alerts",
    // tên menu & tiêu đề trang (bản chuẩn hoá theo quy trình Monitor → Investigate → Respond)
    "Giám sát": "Monitor", "Điều tra": "Investigate", "Tài sản số": "Digital assets",
    "Giám sát thương hiệu trên Google": "Brand SERP Monitoring", "Giám sát website chính chủ": "Owned Site Health",
    "Trợ lý điều tra": "Investigation Assistant", "Tra cứu WHOIS & DNS": "WHOIS & DNS Lookup",
    "Tra cứu URLhaus": "URLhaus Lookup", "Tra cứu Spamhaus": "Spamhaus Lookup", "Phân tích Sandbox": "Sandbox Analysis",
    "Gỡ bỏ hàng loạt": "Bulk Takedown", "Gửi yêu cầu gỡ bỏ": "Takedown Request", "Gỡ khỏi danh sách đen": "Blocklist Delisting",
    "Cảnh báo Telegram": "Telegram Alerts", "Website chính chủ": "Owned Site Health", "Gửi yêu cầu gỡ bỏ tới nhà cung cấp": "Send a takedown request to the provider",
    "Tra cứu & báo cáo URLhaus": "URLhaus lookup & report",
    "Chủ thương hiệu": "Brand owner", "Đăng xuất": "Log out",
    "Tìm trang, tác vụ, cài đặt...": "Search pages, tasks, settings...",
    "Nguồn dữ liệu: Trực tuyến": "Data source: Live",
    // assistant
    "Hôm nay bạn muốn xử lý gì?": "What do you want to handle today?",
    "Dán tên miền nghi vấn — Raccoon tra cứu nhà cung cấp, chấm điểm rủi ro và soạn sẵn đơn báo cáo tới registrar/host phù hợp để bạn rà lại rồi gửi.":
      "Paste a suspicious domain — Raccoon looks up its providers, scores the risk and drafts a ready report to the right registrar/host for you to review and send.",
    "Dán mẫu": "Paste sample", "Tra cứu domain": "Domain lookup", "Soạn đơn báo cáo": "Draft report", "Phân tích": "Analyze",
    // recon
    "Tra cứu thông tin tên miền": "Domain information lookup",
    "Tra cứu WHOIS, DNS, MX và chấm điểm rủi ro theo thời gian thực (qua RDAP). Thông tin WHOIS đầy đủ hiển thị ngay bên dưới.":
      "Look up WHOIS, DNS, MX and score risk in real time (via RDAP). Full WHOIS is shown below.",
    "Tra cứu": "Look up", "DNS & định tuyến": "DNS & routing", "Tóm tắt WHOIS": "WHOIS summary",
    "Xem bản gốc trên RDAP": "View original on RDAP", "Đánh giá nguy cơ": "Risk assessment", "Chuyển sang báo cáo": "Go to report",
    // virustotal
    "Đối chiếu tên miền / URL với hàng chục bộ máy antivirus và nguồn threat-intel. Kết quả dưới đây là dữ liệu mẫu — bấm “Mở trên VirusTotal” để xem báo cáo thật.":
      "Check the domain / URL against dozens of antivirus engines and threat-intel sources. Results below are sample data — click “Open on VirusTotal” for the real report.",
    "Kiểm tra": "Check", "Kết quả phát hiện": "Detection results", "Mở trên VirusTotal": "Open on VirusTotal",
    "Chi tiết theo bộ máy": "Per-engine details", "Bộ máy (engine)": "Engine", "Kết quả": "Result", "Loại": "Type",
    // urlhaus
    "Kiểm tra & báo cáo URLhaus": "URLhaus check & report",
    "Nội dung báo cáo (nếu độc hại)": "Report content (if malicious)", "Sao chép báo cáo": "Copy report",
    "Mở URLhaus": "Open URLhaus", "Trạng thái": "Status",
    // safe browsing
    "Hành động": "Actions", "Báo trang lừa đảo (site của người khác)": "Report a phishing site (someone else's)",
    "Xin xét duyệt lại (site của bạn bị nhầm)": "Request a review (your own site flagged)",
    "Soạn thư kháng cáo →": "Draft appeal letter →",
    // spamhaus
    "Tra trên Spamhaus": "Look up on Spamhaus", "Soạn đơn gỡ niêm yết →": "Draft delisting request →",
    // triage
    "Điểm đe doạ": "Threat score", "Nhật ký hành vi": "Behavior log",
    // brand monitoring
    "Giám sát thương hiệu": "Brand SERP Monitoring",
    "Mỗi chiến dịch theo dõi một brand với nhiều từ khoá. Hệ thống quét trang 1 kết quả tìm kiếm theo chu kỳ; nếu có domain lạ (ngoài whitelist) lọt trang 1 → báo Telegram và tự soạn sẵn đơn báo cáo.":
      "Each campaign tracks one brand with multiple keywords. The system scans page 1 of search results on a schedule; if an unknown domain (outside your whitelist) appears on page 1 → it alerts Telegram and auto-drafts a report.",
    "+ Thêm chiến dịch": "+ Add campaign", "Chiến dịch": "Campaigns", "Từ khoá giám sát": "Monitored keywords",
    "Domain lạ đã phát hiện": "Unknown domains found", "Chiến dịch mới": "New campaign",
    "Tên brand / chiến dịch": "Brand / campaign name", "Kênh báo cáo khi phát hiện": "Report channel on detection",
    "Registrar của tên miền": "Domain registrar", "Nhà cung cấp hosting": "Hosting provider",
    "Web cờ bạc/lừa đảo phạm pháp": "Illegal gambling/scam site", "Quốc gia tìm kiếm (SERP)": "Search country (SERP)",
    "Từ khoá giám sát (mỗi dòng hoặc ngăn cách bằng dấu phẩy)": "Monitored keywords (one per line or comma-separated)",
    "Từ khoá nhận diện brand (chỉ gắn cờ khi domain HOẶC tiêu đề chứa các từ này; để trống = dùng tên chiến dịch)":
      "Brand-identifying terms (flag only when the domain OR title contains these; empty = use campaign name)",
    "Domain nhà — các website HỢP LỆ của bạn (sẽ luôn bỏ qua)": "House domains — your LEGITIMATE sites (always ignored)",
    "Domain loại trừ thêm (mạng xã hội, sàn TMĐT… đã tự loại sẵn Facebook/YouTube/TikTok/Zalo… — thêm ở đây nếu cần)":
      "Extra excluded domains (social/marketplaces — Facebook/YouTube/TikTok/Zalo already auto-excluded — add more here)",
    "Telegram Chat ID riêng (tuỳ chọn — để trống dùng mặc định)": "Custom Telegram Chat ID (optional — empty uses default)",
    "Lưu chiến dịch": "Save campaign", "Huỷ": "Cancel",
    // bulk
    "Dán danh sách tên miền giả mạo → quét một lượt (rủi ro + nhà cung cấp + kênh báo cáo) → soạn toàn bộ đơn. Kênh email gửi thẳng được qua backend; kênh cổng web xếp hàng để bạn duyệt.":
      "Paste a list of impersonating domains → scan all at once (risk + provider + report channel) → draft every letter. Email channels send directly via backend; web-portal channels are queued for your review.",
    "Danh sách tên miền (mỗi dòng một tên)": "Domain list (one per line)", "Sao chép CSV": "Copy CSV",
    "Tên miền": "Domain", "Rủi ro": "Risk", "Nhà cung cấp": "Provider", "Kênh báo cáo": "Report channel",
    "Cách gửi": "Send via", "Đơn": "Letter", "Xếp hàng cổng web để duyệt": "Queue web portals for review",
    "Gửi email tới registrar/host": "Email registrar/host",
    // report
    "Báo cáo vi phạm tới nhà cung cấp": "Report abuse to the provider",
    "Soạn đơn khiếu nại abuse gửi tới registrar / hosting / CDN của tên miền giả mạo. Raccoon chuẩn bị nội dung và mở cổng chính thức — bạn kiểm tra rồi tự gửi.":
      "Draft an abuse complaint to the registrar / hosting / CDN of the fake domain. Raccoon prepares the content and opens the official portal — you review and send.",
    "Tên miền vi phạm": "Violating domain", "Gửi tới": "Send to", "Cloudflare Abuse": "Cloudflare Abuse",
    "DMCA (gỡ bản quyền)": "DMCA (copyright takedown)", "Thương hiệu bị giả mạo": "Impersonated brand",
    "Bằng chứng (link ảnh chụp, so sánh, WHOIS…)": "Evidence (screenshot links, comparison, WHOIS…)",
    "Thương hiệu bị giả mạo (nếu có)": "Impersonated brand (if any)", "Bằng chứng (tuỳ chọn)": "Evidence (optional)",
    "VD: ae888xyz.cc hoặc dán cả link": "e.g. ae888xyz.cc or paste the full link",
    "Bỏ trống nếu web không mạo danh ai": "Leave empty if the site impersonates no one",
    "Tự chụp màn hình trang chủ khi nhập tên miền. Có thể dán link ảnh của bạn thay thế.": "The homepage is screenshotted automatically when you enter a domain. You can paste your own image link instead.",
    "Cần cấu hình URLSCAN_API_KEY để tự chụp màn hình": "Set URLSCAN_API_KEY to enable automatic screenshots", "Đang chụp màn hình trang chủ": "Taking a homepage screenshot of",
    "Ảnh đang xử lý, mở link urlscan để xem.": "Image still processing — open the urlscan link to view it.",
    "Ảnh chụp trang chủ đã gắn vào bằng chứng": "Homepage screenshot attached as evidence", "Chụp lại": "Retake",
    "Không chụp được màn hình": "Couldn't take a screenshot", "đã gắn link tra cứu thay thế.": "lookup links attached instead.",
    "Đang chờ ảnh chụp màn hình…": "Waiting for the screenshot…",
    "Tải ảnh lên": "Upload image", "hoặc chụp màn hình (Win+Shift+S) rồi bấm Ctrl+V ở trang này / kéo thả ảnh vào ô": "or take a screenshot (Win+Shift+S) and press Ctrl+V on this page / drag an image onto the field",
    "Chỉ nhận file ảnh": "Images only", "Đang tải ảnh…": "Uploading…", "Tải ảnh lỗi": "Upload failed",
    "Ảnh chụp màn hình trang vi phạm": "Screenshot of the violating page", "Đã gắn ảnh vào bằng chứng": "Image attached as evidence",
    "Registrar của tên miền": "Domain registrar", "(đang tra WHOIS…)": "(looking up WHOIS…)",
    "Đang tra WHOIS để lấy email abuse thật…": "Looking up WHOIS for the real abuse email…",
    "Không tra được email abuse của registrar — dùng 🚀 Báo cáo đồng loạt hoặc cổng web": "Couldn't find the registrar's abuse email — use 🚀 Bulk report or the web portal",
    "Trang chặn máy quét": "Site blocks scanners", "đang thử lại cách khác": "retrying another way",
    "Website chặn mọi máy quét nên ảnh chỉ thấy trang chặn — chưa gắn ảnh này vào đơn. Hãy tự chụp màn hình trang web và dán link ảnh vào ô Bằng chứng.": "The site blocks every scanner, so the image only shows a block page — it was NOT attached. Take your own screenshot of the site and paste the image link into Evidence.",
    "VD: myshop.vn": "e.g. myshop.com", "Link giấy phép kinh doanh, kết quả quét sạch, WHOIS…": "Business license link, clean scan results, WHOIS…",
    "Hướng dẫn thêm cho AI (tuỳ chọn — giọng văn, điểm cần nhấn, độ dài…)": "Extra instructions for AI (optional — tone, key points, length…)",
    "Nội dung đơn (tự soạn, bạn chỉnh được)": "Letter content (auto-drafted, you can edit)",
    "Sao chép đơn": "Copy letter", "Mở cổng báo cáo chính thức": "Open official report portal",
    "Địa chỉ tiếp nhận": "Recipient", "Nơi gửi báo cáo": "Report destinations", "✨ Soạn bằng AI": "✨ Draft with AI", "✉ Gửi email trực tiếp": "✉ Send email directly",
    "🚀 Báo cáo đồng loạt": "🚀 Blast report",
    "🎯 Thu hồi tận gốc — khoá tên miền / gỡ nội dung (nhanh nhất, tự động qua email)":
      "🎯 Full takedown — lock the domain / remove content (fastest, auto via email)",
    "Không tra được abuse desk của registrar/host cho domain này.": "Could not resolve the registrar/host abuse desk for this domain.",
    "🛡 Cảnh báo & chặn người dùng — blocklist/trình duyệt (tự động)": "🛡 Warn & block users — blocklists/browsers (automatic)",
    "Tuỳ chọn — form có CAPTCHA/đăng nhập, không gửi tự động được (nội dung đơn đã soạn sẵn ở ô trên):":
      "Optional — these forms have CAPTCHA/login and can't be auto-submitted (the letter above is ready to paste):",
    "🎯 Thu hồi tận gốc": "🎯 Full takedown", "🛡 Chặn & cảnh báo": "🛡 Block & warn",
    "tự tra WHOIS": "auto via WHOIS", "tự tra theo IP": "auto via IP",
    "nếu site dùng Cloudflare": "if the site uses Cloudflare", "form": "web form",
    "Bấm 🚀 Báo cáo đồng loạt để gửi tự động tới mọi kênh có thể (email + API). Kết quả từng kênh hiện bên dưới ô đơn.":
      "Click 🚀 Blast report to auto-send to every possible channel (email + API). Per-channel results appear below the letter box.",
    // dispute
    "Kháng cáo domain bị gắn cờ nhầm": "Appeal a wrongly-flagged domain",
    "Tên miền cần kháng cáo": "Domain to appeal", "Đơn vị cần kháng cáo": "Appeal to", "Loại website": "Website type",
    "Thương mại điện tử": "E-commerce", "Thanh toán / tài chính": "Payments / finance", "Tin tức / nội dung": "News / content",
    "Bằng chứng tính hợp pháp": "Proof of legitimacy", "Hướng dẫn thêm cho AI (tuỳ chọn)": "Extra instructions for AI (optional)",
    "Thư giải trình": "Explanation letter", "Soạn lại": "Regenerate", "Sao chép thư": "Copy letter",
    "Mở cổng kháng cáo": "Open appeal portal", "Lưu vào nhật ký": "Save to log", "Cổng tiếp nhận": "Portal",
    "Nhật ký case kháng cáo": "Appeal case log", "Mã case": "Case ID", "Thời gian": "Time", "Đơn vị": "Party", "+ Case mới": "+ New case",
    // telegram
    "Nhận cảnh báo khi phát hiện domain mạo danh mới hoặc khi trạng thái case thay đổi.":
      "Get alerts when a new impersonating domain is found or a case status changes.",
    "Lưu cấu hình": "Save config", "Gửi tin nhắn test": "Send test message",
    // login / register
    "Raccoon — Đăng nhập": "Raccoon — Sign in", "Nhập email & mật khẩu để tiếp tục.": "Enter email & password to continue.",
    "Email / Tài khoản": "Email / Username", "Mật khẩu": "Password", "Đăng nhập": "Sign in",
    "Chưa có tài khoản? Đăng ký": "No account? Sign up", "Raccoon — Đăng ký": "Raccoon — Sign up",
    "Tạo tài khoản bằng email của bạn.": "Create an account with your email.", "Tên hiển thị": "Display name",
    "Mật khẩu (tối thiểu 6 ký tự)": "Password (at least 6 characters)", "Đăng ký & vào": "Sign up & enter",
    "Đã có tài khoản? Đăng nhập": "Already have an account? Sign in",
    // account modal
    "Tài khoản": "Account", "Đóng": "Close", "Email gửi báo cáo của bạn": "Your report sender email",
    "SMTP user (email của bạn)": "SMTP user (your email)", "SMTP pass (app password)": "SMTP pass (app password)",
    "Tên hiển thị người gửi (From)": "Sender display name (From)", "Lưu SMTP cá nhân": "Save personal SMTP",
    "Xoá (dùng SMTP chung)": "Clear (use shared SMTP)", "Quản lý người dùng (admin)": "User management (admin)",
    "Thêm / cập nhật user": "Add / update user", "Lưu user": "Save user", "Quyền": "Role",
    "Tên": "Name", "Thao tác": "Action", "Xoá": "Delete",
    // mô tả trang phụ
    "Đối chiếu URL với cơ sở dữ liệu phát tán mã độc của abuse.ch (URLhaus). Nếu là URL độc hại, soạn báo cáo để bạn gửi thủ công.":
      "Check the URL against abuse.ch's malware-distribution database (URLhaus). If it's malicious, draft a report for you to submit manually.",
    "Hướng dẫn gửi URLhaus": "URLhaus submit guide",
    "Kiểm tra URL có đang bị gắn “Deceptive site ahead” trên Chrome không, và mở đúng cổng để báo lừa đảo hoặc xin xét duyệt lại.":
      "Check whether the URL shows “Deceptive site ahead” in Chrome, and open the right portal to report phishing or request a review.",
    "Tra tên miền / IP trong các danh sách DBL, SBL, ZEN của Spamhaus. Nếu bị liệt kê nhầm, chuyển sang kháng cáo để xin gỡ.":
      "Look up the domain / IP in Spamhaus DBL, SBL, ZEN lists. If wrongly listed, switch to appeal to request removal.",
    "Gửi URL vào sandbox để quan sát hành vi (chuyển hướng, form thu thập thông tin, tải mã độc) trước khi kết luận và báo cáo.":
      "Send the URL to a sandbox to observe its behavior (redirects, data-collection forms, malware downloads) before concluding and reporting.",
    "Khi bạn gửi đơn báo cáo, hệ thống dùng email này. Điền SMTP riêng để gửi bằng chính hòm thư của bạn (không bắt buộc — để trống thì dùng SMTP chung, email bạn được đặt ở Reply-To).":
      "When you send a report, the system uses this email. Enter your own SMTP to send from your own mailbox (optional — leave empty to use the shared SMTP, with your email set as Reply-To).",
    // ghi chú (có <b> -> dịch theo mảnh)
    "Raccoon chỉ": "Raccoon only", "soạn sẵn": "prepares",
    "nội dung. Bạn rà lại và tự gửi qua cổng chính thức để đơn hợp lệ — không gửi tự động bằng bot, không giải captcha hộ.":
      "the content. You review and send it yourself via the official portal so the report is valid — no bot auto-submit, no CAPTCHA solving.",
    "Gỡ cờ đỏ / blocklist cho": "Remove the red flag / blocklist for", "tên miền của chính bạn": "your own domain",
    "bị đánh dấu nhầm bởi Cloudflare, Google Safe Browsing, Spamhaus, URLhaus hoặc registrar. Soạn thư giải trình để bạn gửi.":
      "wrongly flagged by Cloudflare, Google Safe Browsing, Spamhaus, URLhaus or the registrar. Draft an explanation letter to send.",
    "Chỉ dùng cho": "Only for", "tên miền bạn sở hữu": "domains you own",
    "bị gắn cờ nhầm. Hãy quét sạch mã độc trước khi kháng cáo — giải trình đúng sự thật mới được gỡ cờ.":
      "that were wrongly flagged. Clean any malware before appealing — truthful explanations get the flag removed.",
    "Token lưu tại trình duyệt của bạn. Việc gửi tin Telegram thật cần một backend nhỏ gọi Bot API (artifact không gọi ra ngoài được).":
      "The token is stored in your browser. Sending real Telegram messages needs a small backend calling the Bot API.",
    "Lưu ý: user thêm ở đây lưu tạm trên server; khi deploy lại sẽ mất. User cố định nên khai báo trong biến môi trường":
      "Note: users added here are stored temporarily on the server and lost on redeploy. Put permanent users in the environment variable",
    // thẻ chiến dịch (campaign card) + bảng
    "Đang theo dõi": "Monitoring", "Tạm tắt": "Paused", "Quét ngay": "Scan now", "Sửa": "Edit",
    "Xem đơn": "View letter", "Bỏ qua": "Ignore", "Sao chép đơn": "Copy letter",
    "Domain lạ": "Unknown domain", "Từ khoá": "Keyword", "Vị trí": "Position", "Phát hiện": "Found", "Trạng thái": "Status",
    "Đã gửi": "Sent", "Đã xử lý": "Done", "Chưa có email": "No email", "Mới": "New",
    "Chưa phát hiện domain lạ nào trên trang 1. ✓": "No unknown domains on page 1 yet. ✓",
    "Chưa có chiến dịch nào. Bấm “+ Thêm chiến dịch” để bắt đầu.": "No campaigns yet. Click “+ Add campaign” to start.",
    "✓ đã gửi": "✓ sent", "— bỏ qua": "— skipped", "✕ lỗi": "✕ error",
    "Hãy chọn và nhấn Ctrl/Cmd+C": "Select the text and press Ctrl/Cmd+C",
    // bảng xử lý hàng loạt / user
    "Tài khoản": "Account",
    // quốc gia SERP
    "Việt Nam": "Vietnam", "Hoa Kỳ (US)": "United States", "Thái Lan": "Thailand", "Campuchia": "Cambodia",
    "Lào": "Laos", "Nhật Bản": "Japan", "Hàn Quốc": "South Korea", "Đài Loan": "Taiwan", "Trung Quốc": "China",
    "Ấn Độ": "India", "Úc": "Australia", "Anh (UK)": "United Kingdom", "Đức": "Germany", "Pháp": "France", "Nga": "Russia",
    // hướng dẫn Telegram
    "Nhận cảnh báo domain lạ và điều khiển Raccoon ngay trong Telegram.": "Get unknown-domain alerts and control Raccoon right inside Telegram.",
    "Đang kiểm tra bot…": "Checking bot…", "Bot đang dùng:": "Bot in use:", "Mở bot ↗": "Open bot ↗",
    "Đây là bot gửi cảnh báo và nhận lệnh. Mở bot, bấm Start rồi gõ /help để bắt đầu.": "This bot sends alerts and takes commands. Open it, tap Start, then type /help.",
    "Chưa kết nối được bot Telegram — kiểm tra TELEGRAM_BOT_TOKEN trên server.": "Can't reach the Telegram bot — check TELEGRAM_BOT_TOKEN on the server.",
    "1. Nhận cảnh báo": "1. Receive alerts", "2. Chọn nơi nhận cảnh báo": "2. Choose where alerts go", "3. Ra lệnh cho bot": "3. Command the bot",
    "Hệ thống quét các chiến dịch theo chu kỳ. Khi có domain lạ lọt trang 1, bot gửi tin cảnh báo kèm 2 nút:": "Campaigns are scanned on a schedule. When an unknown domain reaches page 1, the bot sends an alert with 2 buttons:",
    "Duyệt & gửi tất cả": "Approve & send all", "(gửi đồng loạt báo cáo) và": "(sends all reports at once) and", "Bỏ qua tất cả": "Ignore all",
    "Mặc định cảnh báo gửi về chat chính đã cấu hình trên server. Muốn chiến dịch nào báo về chỗ riêng, chọn một trong hai cách:": "By default, alerts go to the main chat configured on the server. To send a campaign's alerts somewhere else, pick one of two ways:",
    "A. Nhận riêng cho cá nhân (chat 1-1 với bot)": "A. Personal (1-to-1 chat with the bot)",
    "B. Nhận trong nhóm (cả team cùng xem)": "B. In a group (the whole team sees it)",
    "Mở bot ở dòng “Bot đang dùng” phía trên và bấm Start (bắt buộc — Telegram không cho bot nhắn trước cho người chưa bấm Start).": "Open the bot from the “Bot in use” line above and tap Start (required — Telegram won't let a bot message someone who hasn't tapped Start).",
    "Gõ /id. Bot trả về Chat ID cá nhân (một dãy số dương, vd 123456789).": "Send /id. The bot replies with your personal Chat ID (a positive number, e.g. 123456789).",
    "Dán số đó vào ô “Telegram Chat ID riêng” của chiến dịch, lưu, bấm “Test Telegram”.": "Paste it into the campaign's “Custom Telegram Chat ID” field, save, and click “Test Telegram”.",
    "Thêm bot vào nhóm Telegram.": "Add the bot to the Telegram group.",
    "Gõ /id trong nhóm. Bot trả về Chat ID nhóm (dạng -100…).": "Send /id in the group. The bot replies with the group Chat ID (looks like -100…).",
    "Dán vào ô “Telegram Chat ID riêng” của chiến dịch, lưu, bấm “Test Telegram”.": "Paste it into the campaign's “Custom Telegram Chat ID” field, save, and click “Test Telegram”.",
    "Sau khi gắn, chat đó dùng được các lệnh bên dưới cho đúng chiến dịch của mình. Muốn dừng nhận: xoá Chat ID khỏi chiến dịch.": "Once linked, that chat can use the commands below for its own campaigns. To stop receiving alerts, remove the Chat ID from the campaign.",
    "Xem Chat ID của chat hiện tại (ai cũng dùng được)": "Show the current chat's Chat ID (works for anyone)",
    "Nhắn cho bot (hoặc gõ trong nhóm đã gắn chiến dịch). Gõ dấu / để hiện menu lệnh.": "Message the bot (or type in a group linked to a campaign). Type / to show the command menu.",
    "Lệnh": "Command", "Tác dụng": "What it does",
    "Quét chiến dịch theo tên; bỏ trống = quét tất cả": "Scan a campaign by name; leave empty = scan all",
    "Gửi đồng loạt báo cáo cho các domain lạ mới": "Send reports for all new unknown domains at once",
    "Danh sách chiến dịch và số domain mới": "List campaigns and their new-domain counts", "Xem hướng dẫn lệnh": "Show command help",
    "Ví dụ: /quet na888. Nếu nhóm có nhiều bot, gõ kèm tên bot, vd /quet@TenBot.": "Example: /quet na888. If the group has several bots, add the bot name, e.g. /quet@BotName.",
    "Bảo mật: bot chỉ nghe lệnh từ chat chính và các nhóm đã gắn vào chiến dịch; mỗi nhóm chỉ điều khiển chiến dịch của nhóm đó. Chat lạ gõ lệnh, bot sẽ im lặng (trừ /id, chỉ trả về ID của chính chat đó). Cùng một domain không bị báo lại cho cùng một hòm abuse trong 7 ngày để tránh bị coi là spam.":
      "Security: the bot only obeys the main chat and groups linked to a campaign; each group controls only its own campaigns. Commands from unknown chats are ignored (except /id, which only returns that chat's own ID). The same domain is not re-reported to the same abuse inbox within 7 days, to avoid being flagged as spam.",
    // toasts thường gặp
    "Nhập tên miền trước": "Enter a domain first", "Cần backend online": "Backend must be online",
    "Lỗi mạng khi gửi đồng loạt": "Network error during blast", "Soạn AI lỗi mạng": "AI draft network error",
    "Cần cấu hình AI key (Anthropic/OpenAI) ở backend để dùng tính năng này": "Configure an AI key (Anthropic/OpenAI) on the backend to use this feature",
    "Đã sao chép đơn báo cáo": "Report letter copied", "Đã sao chép thư kháng cáo": "Appeal letter copied",
    "Đã sao chép": "Copied", "Nhập tài khoản và mật khẩu": "Enter username and password",
    "Đăng nhập thất bại": "Sign-in failed", "Lỗi mạng": "Network error", "Nhập email và mật khẩu": "Enter email and password",
    "Đăng ký thất bại": "Sign-up failed", "Cần cấu hình SMTP ở backend để gửi email": "Configure SMTP on the backend to send email",
    "Cần host + user + pass": "Need host + user + pass", "Đã lưu SMTP cá nhân": "Personal SMTP saved",
    "Đã xoá SMTP cá nhân (dùng SMTP chung)": "Personal SMTP cleared (using shared SMTP)",
    "Cần backend online để tạo chiến dịch": "Backend must be online to create a campaign",
    "Nhập tên brand/chiến dịch": "Enter a brand/campaign name", "Đã tạo chiến dịch": "Campaign created",
    "Đã lưu thay đổi": "Changes saved", "Đã xoá": "Deleted", "Lỗi mạng khi lưu": "Network error while saving",
    "Chưa cấu hình nguồn tìm kiếm (Google CSE / SerpAPI) ở backend": "No search source configured (Google CSE / SerpAPI) on the backend",
    "Lỗi mạng khi quét": "Network error while scanning", "Lỗi mạng": "Network error",
    "Đang quét...": "Scanning...", "Đang gửi...": "Sending...",
  };
  function t(vi) { return (LANG === "en" && EN[vi]) ? EN[vi] : vi; }
  function applyI18n() {
    try { document.documentElement.lang = LANG; } catch (e) {}
    // Chỉ CACHE bản gốc khi thực sự dịch (en), và chỉ KHÔI PHỤC node từng dịch (có __vi)
    // -> không đụng vào các node JS cập nhật động (tên user, số liệu…).
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false);
    var nodes = [], n;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (node) {
      var cur = node.nodeValue || "";
      var key = cur.trim();
      if (LANG === "en") {
        if (key && EN[key]) { node.__vi = cur; node.nodeValue = cur.replace(key, EN[key]); }
      } else if (node.__vi !== undefined) {
        node.nodeValue = node.__vi; node.__vi = undefined;
      }
    });
    $$("[placeholder]").forEach(function (el) {
      var cur = el.getAttribute("placeholder") || "";
      var key = cur.trim();
      if (LANG === "en") {
        if (key && EN[key]) { el.__viPh = cur; el.setAttribute("placeholder", EN[key]); }
      } else if (el.__viPh !== undefined) {
        el.setAttribute("placeholder", el.__viPh); el.__viPh = undefined;
      }
    });
    var label = LANG === "en" ? "VI" : "EN";
    var lt = $("#lang-toggle"); if (lt) lt.textContent = label;
    var ll = $("#login-lang"); if (ll) ll.textContent = label;
  }
  function setLang(l) {
    LANG = l === "en" ? "en" : "vi";
    try { localStorage.setItem("rc_lang", LANG); } catch (e) {}
    if (typeof swRender === "function" && $("#view-sitewatch") && !$("#view-sitewatch").hidden) swRender();
    applyI18n();
  }

  /* ---------- API (same-origin) ---------- */
  var FEATURES = { vt: false, sb: false, urlhaus: false, urlscan: false, smtp: false, ai: false };
  var API_UP = false;
  async function getJSON(path) {
    var res = await fetch(path, { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error("http_" + res.status);
    return res.json();
  }
  async function postJSON(path, body) {
    var res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body || {}) });
    return res.json();
  }
  async function putJSON(path, body) {
    var res = await fetch(path, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body || {}) });
    return res.json();
  }
  async function delJSON(path) {
    var res = await fetch(path, { method: "DELETE" });
    return res.json();
  }

  /* ---------- toast ---------- */
  var toastEl = $("#toast"), tt;
  function toast(m) { toastEl.textContent = t(m); toastEl.classList.add("show"); clearTimeout(tt); tt = setTimeout(function () { toastEl.classList.remove("show"); }, 2300); }
  function copy(text, msg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(msg || "Đã sao chép"); }).catch(function () { toast("Hãy chọn và nhấn Ctrl/Cmd+C"); });
    } else { toast("Hãy chọn và nhấn Ctrl/Cmd+C"); }
  }

  /* ---------- navigation ---------- */
  var VIEWS = ["assistant", "recon", "virustotal", "urlhaus", "safebrowsing", "spamhaus", "triage", "brand", "sitewatch", "batch", "report", "dispute", "mailpool", "telegram"];
  function navigate(v) {
    VIEWS.forEach(function (x) { var el = $("#view-" + x); if (el) el.hidden = (x !== v); });
    $$(".nav-item").forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-view") === v); });
    $(".scroll").scrollTop = 0;
    if (v === "brand" && typeof loadCampaigns === "function") loadCampaigns();
    if (v === "telegram") loadTgStatus();
    if (v === "mailpool" && typeof loadMailboxes === "function") loadMailboxes();
    if (typeof swOnView === "function") swOnView(v);
    applyI18n();
  }
  $("#nav").addEventListener("click", function (e) { var b = e.target.closest(".nav-item"); if (b) navigate(b.getAttribute("data-view")); });

  /* ---------- fallback mock (khi API chưa bật) ---------- */
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0); }
  function rnd(s) { return (hash(s) % 1000) / 1000; }
  function isSuspicious(d) { return /verify|secure|login|account|bank|-vn|vn-|official|pay|khuyenmai|uudai/.test(d); }
  function ringSvg(score, col) {
    var circ = 2 * Math.PI * 48;
    return '<svg width="108" height="108" viewBox="0 0 108 108"><circle cx="54" cy="54" r="48" fill="none" stroke="var(--line)" stroke-width="8"/>' +
      '<circle cx="54" cy="54" r="48" fill="none" stroke="' + col + '" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + circ + '" stroke-dashoffset="' + (circ * (1 - score / 100)) + '"/></svg><div class="num" style="color:' + col + '">' + score + '</div>';
  }
  function levelColor(l) { return l === "crit" ? "var(--crit)" : l === "warn" ? "var(--warn)" : "var(--ok)"; }
  function flagRows(arr) { return arr.map(function (f) { return '<div class="flag"><span>' + f[0] + '</span><span style="font-weight:600; color:' + (f[2] || "var(--fg)") + '">' + f[1] + '</span></div>'; }).join(""); }

  var REGISTRARS = [
    { name: "Namecheap", abuse: "abuse@namecheap.com", portal: "https://www.namecheap.com/legal/domains/domain-abuse-policy/" },
    { name: "GoDaddy", abuse: "abuse@godaddy.com", portal: "https://supportcenter.godaddy.com/AbuseReport" },
    { name: "PA Việt Nam", abuse: "abuse@pavietnam.vn", portal: "https://www.pavietnam.vn/vn/lien-he.html" },
    { name: "Mắt Bão", abuse: "abuse@matbao.vn", portal: "https://www.matbao.net/lien-he.html" },
    { name: "Tucows", abuse: "abuse@tucows.com", portal: "https://tucowsdomains.com/report-abuse/" }
  ];
  // Registrar THẬT (tra RDAP ở server). Chưa tra xong -> tạm ghi chưa rõ, KHÔNG đoán bừa.
  var REAL_REG = {};
  function regPortal(name, dom) {
    var n = String(name || "").toLowerCase();
    for (var i = 0; i < REGISTRARS.length; i++) if (n && n.indexOf(REGISTRARS[i].name.toLowerCase()) >= 0) return REGISTRARS[i].portal;
    return "https://lookup.icann.org/en/lookup?name=" + encodeURIComponent(dom || "");
  }
  function regFor(dom) {
    dom = cleanDom(dom);
    var r = REAL_REG[dom];
    if (r && r.ok) return { name: r.registrar || t("Registrar của tên miền"), abuse: r.abuseEmail || "—", portal: regPortal(r.registrar, dom), real: true };
    if (r && r.pending) return { name: t("(đang tra WHOIS…)"), abuse: "—", portal: regPortal("", dom) };
    return { name: t("Registrar của tên miền"), abuse: "—", portal: regPortal("", dom) };
  }
  function fetchRegistrar(dom, cb) {
    dom = cleanDom(dom);
    if (!dom || dom.indexOf(".") < 0 || !API_UP) return;
    if (REAL_REG[dom] && (REAL_REG[dom].ok || REAL_REG[dom].pending)) { if (cb && REAL_REG[dom].ok) cb(); return; }
    REAL_REG[dom] = { pending: true };
    getJSON("/api/whois?domain=" + encodeURIComponent(dom)).then(function (r) {
      REAL_REG[dom] = (r && r.ok) ? { ok: true, registrar: r.registrar, abuseEmail: r.abuseEmail } : { ok: false };
      if (cb) cb();
    }).catch(function () { REAL_REG[dom] = { ok: false }; if (cb) cb(); });
  }
  var TARGETS = {
    cloudflare: { name: "Cloudflare Abuse", abuse: "—", portal: "https://abuse.cloudflare.com/" },
    google: { name: "Google Safe Browsing", abuse: "—", portal: "https://safebrowsing.google.com/safebrowsing/report_phish/" },
    spamhaus: { name: "Spamhaus", abuse: "—", portal: "https://www.spamhaus.org/report/" },
    host: { name: "Nhà cung cấp hosting", abuse: "abuse@host.example", portal: "https://www.abuseipdb.com/" },
    dmca: { name: "DMCA Agent / Google DMCA", abuse: "—", portal: "https://reportcontent.google.com/forms/dmca_search?authuser=0" }
  };
  var APPEAL_TARGETS = {
    cloudflare: { name: "Cloudflare Trust & Safety", portal: "https://abuse.cloudflare.com/" },
    google: { name: "Google Safe Browsing", portal: "https://safebrowsing.google.com/safebrowsing/report_error/" },
    spamhaus: { name: "Spamhaus Removal", portal: "https://check.spamhaus.org/" },
    registrar: { name: "Registrar Abuse Dept", portal: "https://www.namecheap.com/support/" },
    urlhaus: { name: "URLhaus / abuse.ch", portal: "https://urlhaus.abuse.ch/" }
  };

  /* ================= RECON ================= */
  async function runRecon() {
    var dom = ($("#recon-dom").value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "") || "brand-verify.vn";
    var data = null;
    if (API_UP) { try { data = await getJSON("/api/recon?domain=" + encodeURIComponent(dom)); } catch (e) {} }
    if (data && !data.error) return renderRecon(dom, data, true);
    renderRecon(dom, mockRecon(dom), false);
  }
  function mockRecon(dom) {
    var reg = regFor(dom), r = rnd(dom), ageDays = 1 + (hash(dom + "age") % 400);
    var hasMX = rnd(dom + "mx") > 0.4, listed = rnd(dom + "bl") > 0.45, combo = isSuspicious(dom);
    var score = Math.min(99, 20 + Math.round(r * 30) + (ageDays < 30 ? 28 : ageDays < 90 ? 14 : 0) + (hasMX ? 14 : 0) + (listed ? 16 : 0) + (combo ? 10 : 0));
    var level = score >= 70 ? "crit" : score >= 45 ? "warn" : "ok";
    return {
      dns: { a: ["104." + (hash(dom) % 90 + 10) + "." + (hash(dom + "2") % 250) + "." + (hash(dom + "3") % 250)], ns: ["ns1." + reg.name.toLowerCase().replace(/[^a-z]/g, "") + ".com"], mx: hasMX ? [{ exchange: "mx.protection.mail" }] : [], hasMX: hasMX },
      rdap: { registrar: reg.name, registrarIana: "" + (900 + hash(dom) % 99), abuseEmail: reg.abuse, abusePhone: "+1." + (1000000000 + hash(dom + "ph") % 899999999), ageDays: ageDays, createdAt: new Date(Date.now() - ageDays * 86400000).toISOString(), updatedAt: new Date(Date.now() - (hash(dom + "u") % 200) * 86400000).toISOString(), expiresAt: new Date(Date.now() + (365 - hash(dom + "e") % 300) * 86400000).toISOString(), nameServers: ["ns1." + reg.name.toLowerCase().replace(/[^a-z]/g, "") + ".com", "ns2." + reg.name.toLowerCase().replace(/[^a-z]/g, "") + ".com"], dnssec: false, registrantOrg: null, registrantCountry: combo ? "VN" : "US", status: [listed ? "listed" : "clientTransferProhibited"] },
      registrar: { name: reg.name, abuse: reg.abuse, portal: reg.portal },
      spamhaus: { dbl: listed, zen: false },
      risk: { score: score, level: level, flags: [
        ["Tuổi tên miền", ageDays + " ngày", ageDays < 30 ? "var(--crit)" : "var(--fg)"],
        ["Bản ghi MX", hasMX ? "Có (gửi mail được)" : "Không", hasMX ? "var(--crit)" : "var(--fg)"],
        ["Blacklist", listed ? "Listed (Spamhaus)" : "Sạch", listed ? "var(--crit)" : "var(--fg)"],
        ["Từ khoá nghi vấn", combo ? "Có" : "Không", combo ? "var(--crit)" : "var(--fg)"]
      ] }
    };
  }
  function fmtDate(s) { if (!s) return "—"; try { return new Date(s).toISOString().slice(0, 10); } catch (e) { return s; } }
  function renderRecon(dom, d, live) {
    var reg = d.registrar || {};
    var rd = d.rdap || {};
    var mx = (d.dns.mx && d.dns.mx.length) ? d.dns.mx.map(function (m) { return m.exchange; }).join(", ") : "— (không có)";
    var ns = (rd.nameServers && rd.nameServers.length) ? rd.nameServers : (d.dns.ns || []);
    $("#recon-dns").innerHTML = [
      ["A record (IPv4)", (d.dns.a && d.dns.a.join(", ")) || "—"],
      ["Name servers", (ns && ns.join(", ")) || "—"],
      ["MX (mail)", mx],
      ["Registrar", reg.name || "—"]
    ].map(function (p) { return '<div style="min-width:0"><div style="color:var(--faint); font-size:.72rem; margin-bottom:4px">' + p[0] + '</div><div class="mono" style="font-size:.78rem; background:var(--bg); border:1px solid var(--line); border-radius:7px; padding:6px 9px; word-break:break-all">' + p[1] + '</div></div>'; }).join("");
    // Khối WHOIS đầy đủ
    var lines = [
      ["Domain Name", dom.toUpperCase()],
      ["Registrar", reg.name || "—"],
      ["Registrar IANA ID", rd.registrarIana || "—"],
      ["Creation Date", fmtDate(rd.createdAt) + (rd.ageDays != null ? "  (" + rd.ageDays + " ngày trước)" : "")],
      ["Updated Date", fmtDate(rd.updatedAt)],
      ["Expiry Date", fmtDate(rd.expiresAt)],
      ["Domain Status", (rd.status || []).join(", ") || "—"],
      ["Name Server", (ns && ns.join("\n                 ")) || "—"],
      ["DNSSEC", rd.dnssec == null ? "—" : (rd.dnssec ? "signed" : "unsigned")],
      ["Registrant Org", rd.registrantOrg || "(ẩn theo chính sách GDPR)"],
      ["Registrant Country", rd.registrantCountry || "—"],
      ["Abuse Contact Email", reg.abuse || rd.abuseEmail || "—"],
      ["Abuse Contact Phone", rd.abusePhone || "—"]
    ];
    $("#recon-whois").textContent = lines.map(function (l) {
      var pad = "                 ".slice(0, Math.max(0, 17 - l[0].length));
      return l[0] + ":" + pad + " " + l[1];
    }).join("\n");
    var col = levelColor(d.risk.level);
    $("#recon-ring").innerHTML = ringSvg(d.risk.score, col);
    var lv = $("#recon-level"); lv.textContent = d.risk.level === "crit" ? "Nguy cơ cao (nghi phishing)" : d.risk.level === "warn" ? "Cần theo dõi" : "Rủi ro thấp"; lv.className = "badge b-" + d.risk.level;
    $("#recon-flags").innerHTML = flagRows((d.risk.flags || []).map(function (f) { return f.k ? [f.k, f.v, f.bad ? "var(--crit)" : "var(--fg)"] : f; }));
    $("#recon-rdap").href = "https://rdap.org/domain/" + encodeURIComponent(dom);
    $("#recon-toreport").onclick = function () { $("#rp-dom").value = dom; renderReport(); navigate("report"); takeScreenshot(false); fetchRegistrar(dom, renderReport); };
    badge(live);
  }
  $("#recon-run").addEventListener("click", runRecon);

  /* ================= VIRUSTOTAL ================= */
  async function runVT() {
    var dom = ($("#vt-dom").value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "") || "brand-verify.vn";
    if (API_UP && FEATURES.vt) {
      try {
        var d = await getJSON("/api/virustotal?domain=" + encodeURIComponent(dom));
        if (d && d.enabled && !d.error && d.stats) return renderVT(dom, d.stats, d.engines || [], true);
        if (d && d.enabled && d.found === false) return renderVT(dom, { malicious: 0, suspicious: 0, harmless: 0, undetected: 0, total: 0 }, [], true);
      } catch (e) {}
    }
    renderVTMock(dom);
  }
  function renderVT(dom, st, engines, live) {
    var total = st.total || (st.malicious + st.suspicious + st.harmless + st.undetected) || 1;
    var mal = st.malicious || 0;
    var col = mal >= 5 ? "var(--crit)" : mal >= 1 ? "var(--warn)" : "var(--ok)";
    var verdict = mal >= 5 ? "crit" : mal >= 1 ? "warn" : "ok";
    var circ = 2 * Math.PI * 48, ratio = mal / total;
    $("#vt-ring").innerHTML = '<svg width="108" height="108" viewBox="0 0 108 108"><circle cx="54" cy="54" r="48" fill="none" stroke="var(--line)" stroke-width="8"/><circle cx="54" cy="54" r="48" fill="none" stroke="' + col + '" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + circ + '" stroke-dashoffset="' + (circ * (1 - Math.max(ratio, mal ? 0.06 : 0))) + '"/></svg><div class="num" style="color:' + col + '; font-size:1.2rem">' + mal + '/' + total + '</div>';
    var v = $("#vt-verdict"); v.textContent = mal >= 5 ? mal + "/" + total + " cảnh báo độc hại" : mal >= 1 ? mal + "/" + total + " nghi ngờ" : "Sạch (0 phát hiện)"; v.className = "badge b-" + verdict;
    $("#vt-stats").innerHTML = flagRows([
      ["Độc hại (malicious)", mal, mal ? "var(--crit)" : "var(--fg)"],
      ["Nghi ngờ (suspicious)", st.suspicious || 0, "var(--warn)"],
      ["An toàn (harmless)", st.harmless || 0, "var(--ok)"],
      ["Chưa phát hiện", st.undetected || 0, "var(--muted)"]
    ]);
    $("#vt-engines").innerHTML = (engines.length ? engines : []).map(function (e) {
      var bad = e.category === "malicious" || e.category === "suspicious";
      return '<tr><td style="font-weight:600">' + e.name + '</td><td><span class="badge b-' + (bad ? "crit" : "ok") + '">' + (bad ? "⚠ " + (e.result || e.category) : "✓ clean") + '</span></td><td style="color:var(--muted)">' + e.category + '</td></tr>';
    }).join("") || '<tr><td colspan="3" style="color:var(--faint)">Không có chi tiết engine.</td></tr>';
    $("#vt-link").href = "https://www.virustotal.com/gui/domain/" + encodeURIComponent(dom);
    badge(live);
  }
  function renderVTMock(dom) {
    var total = 90 + (hash(dom) % 6), sus = isSuspicious(dom), base = rnd(dom + "vt");
    var mal = sus ? 6 + Math.round(base * 12) : Math.round(base * 3); if (mal > total) mal = total;
    var names = ["Google Safebrowsing", "Kaspersky", "BitDefender", "Fortinet", "ESET", "Sophos", "Phishtank", "CRDF", "Emsisoft", "Avira", "Cyren", "Spamhaus", "OpenPhish", "Webroot", "Forcepoint"];
    var engines = names.map(function (n, i) { var bad = i < mal && (rnd(dom + n) > 0.15 || i < Math.min(mal, 4)); return { name: n, category: bad ? "malicious" : "harmless", result: bad ? (/phish|safebrows|openphish/i.test(n) ? "phishing" : "malicious") : "clean" }; });
    renderVT(dom, { malicious: mal, suspicious: sus ? 2 : 0, harmless: total - mal - (sus ? 2 : 0), undetected: sus ? 2 : 0, total: total }, engines, false);
  }
  $("#vt-run").addEventListener("click", runVT);

  /* ================= SAFE BROWSING ================= */
  async function runSB() {
    var dom = ($("#sb-dom").value || "").trim().replace(/^https?:\/\//, "").split("/")[0] || "brand-verify.vn";
    var flagged = isSuspicious(dom) || rnd(dom + "sb") > 0.5, live = false, threats = [];
    if (API_UP && FEATURES.sb) {
      try { var d = await getJSON("/api/safebrowsing?url=" + encodeURIComponent("http://" + dom)); if (d && d.enabled && !d.error) { flagged = d.flagged; threats = d.threats || []; live = true; } } catch (e) {}
    }
    var v = $("#sb-verdict"); v.textContent = flagged ? 'Cờ đỏ: "Deceptive site ahead"' : "Không bị gắn cờ"; v.className = "badge b-" + (flagged ? "crit" : "ok");
    $("#sb-stats").innerHTML = flagRows([
      ["Social engineering", flagged && (!threats.length || threats.indexOf("SOCIAL_ENGINEERING") > -1) ? "Có" : "Không", flagged ? "var(--crit)" : "var(--ok)"],
      ["Malware", threats.indexOf("MALWARE") > -1 ? "Có" : "Không", "var(--fg)"],
      ["Unwanted software", threats.indexOf("UNWANTED_SOFTWARE") > -1 ? "Có" : "Không"],
      ["Thời gian xét duyệt lại", "4–24 giờ"]
    ]);
    $("#sb-toappeal").onclick = function () { $("#dp-dom").value = dom; $("#dp-target").value = "google"; renderDispute(); navigate("dispute"); };
    badge(live);
  }
  $("#sb-run").addEventListener("click", runSB);

  /* ================= SPAMHAUS ================= */
  async function runSH() {
    var dom = ($("#sh-dom").value || "").trim().replace(/^https?:\/\//, "").split("/")[0] || "brand-verify.vn";
    var dbl = isSuspicious(dom) || rnd(dom + "dbl") > 0.5, sbl = rnd(dom + "sbl") > 0.7, zen = rnd(dom + "zen") > 0.6, live = false;
    if (API_UP) { try { var d = await getJSON("/api/spamhaus?domain=" + encodeURIComponent(dom)); if (d && !d.error) { dbl = d.dbl; zen = d.zen; sbl = d.zen; live = true; } } catch (e) {} }
    var lists = [["DBL", "Domain Block List", dbl], ["SBL", "Spamhaus Block List", sbl], ["ZEN", "Combined zone", zen]];
    $("#sh-lists").innerHTML = lists.map(function (l) { return '<div class="stat"><div class="k">' + l[0] + ' · ' + l[1] + '</div><div style="margin-top:8px"><span class="badge b-' + (l[2] ? "crit" : "ok") + '">' + (l[2] ? "Listed" : "Not listed") + '</span></div></div>'; }).join("");
    $("#sh-link").href = "https://check.spamhaus.org/results?query=" + encodeURIComponent(dom);
    $("#sh-toappeal").onclick = function () { $("#dp-dom").value = dom; $("#dp-target").value = "spamhaus"; renderDispute(); navigate("dispute"); };
    badge(live);
  }
  $("#sh-run").addEventListener("click", runSH);

  /* ================= URLHAUS ================= */
  async function runUH() {
    var raw = ($("#uh-dom").value || "").trim(); var dom = raw.replace(/^https?:\/\//, "").split("/")[0] || "brand-verify.vn";
    var bad = isSuspicious(raw) || rnd(raw + "uh") > 0.55, tags = "phishing", last = (1 + hash(raw) % 20) + " giờ trước", live = false;
    if (API_UP && FEATURES.urlhaus) {
      try { var d = await getJSON("/api/urlhaus?domain=" + encodeURIComponent(dom)); if (d && d.enabled && !d.error) { bad = !!(d.found && d.online); tags = (d.tags || []).join(", ") || "—"; live = true; } } catch (e) {}
    }
    var v = $("#uh-verdict"); v.textContent = bad ? "Độc hại (có trong URLhaus)" : "Chưa ghi nhận"; v.className = "badge b-" + (bad ? "crit" : "ok");
    $("#uh-stats").innerHTML = flagRows([
      ["Trạng thái", bad ? "online" : "không rõ", bad ? "var(--crit)" : "var(--muted)"],
      ["Loại đe doạ", bad ? "phishing / credential" : "—", bad ? "var(--crit)" : "var(--muted)"],
      ["Tags", bad ? tags : "—"],
      ["Lần thấy gần nhất", bad ? last : "—"]
    ]);
    $("#uh-letter").value = bad
      ? "URLHAUS SUBMISSION\n------------------\nURL: " + raw + "\nThreat: phishing\nReason: Trang giả mạo thương hiệu, thu thập thông tin đăng nhập người dùng.\nReference: ảnh chụp, so sánh với trang gốc.\nReporter: (địa chỉ của bạn)"
      : "URL chưa bị ghi nhận là độc hại. Nếu bạn có bằng chứng, bổ sung link ảnh chụp trước khi gửi.";
    $("#uh-link").href = "https://urlhaus.abuse.ch/browse.php?search=" + encodeURIComponent(dom);
    badge(live);
  }
  $("#uh-run").addEventListener("click", runUH);
  $("#uh-copy").addEventListener("click", function () { copy($("#uh-letter").value, "Đã sao chép báo cáo URLhaus"); });

  /* ================= TRIAGE (mock — nối sandbox API khi cần) ================= */
  async function runTR() {
    var raw = ($("#tr-dom").value || "").trim() || "https://brand-verify.vn/login";
    if (!/^https?:\/\//i.test(raw)) raw = "http://" + raw;
    if (API_UP && FEATURES.urlscan) {
      var vv0 = $("#tr-verdict"); vv0.textContent = "Đang quét (urlscan)..."; vv0.className = "badge b-info";
      $("#tr-log").textContent = "[..] Đang nộp URL tới urlscan.io và chờ kết quả (~15-25s)...";
      try {
        var d = await getJSON("/api/triage?url=" + encodeURIComponent(raw));
        if (d && d.enabled && !d.error && !d.pending) return renderTRLive(raw, d);
        if (d && d.pending) { renderTRMock(raw); $("#tr-log").textContent += "\n[i] urlscan đang quét, mở link kết quả sau: " + (d.resultUrl || ""); return; }
        if (d && d.error) { toast("urlscan: " + (d.message || d.error)); }
      } catch (e) {}
    }
    renderTRMock(raw);
  }
  function renderTRLive(raw, d) {
    // urlscan score: ~0..100+ ; chuẩn hoá về 0..99 để vẽ vòng
    var score = Math.max(0, Math.min(99, Math.round((d.score || 0))));
    if (d.malicious && score < 70) score = 80;
    var level = d.malicious || score >= 70 ? "crit" : score >= 30 ? "warn" : "ok", col = levelColor(level);
    $("#tr-ring").innerHTML = ringSvg(score, col);
    var vv = $("#tr-verdict"); vv.textContent = d.malicious ? "Nguy hiểm" : score >= 30 ? "Đáng ngờ" : "Sạch"; vv.className = "badge b-" + level;
    $("#tr-meta").innerHTML = flagRows([
      ["Thương hiệu bắt chước", (d.brands && d.brands.length) ? d.brands.join(", ") : "—", (d.brands && d.brands.length) ? "var(--crit)" : "var(--fg)"],
      ["Phân loại", (d.categories && d.categories.length) ? d.categories.join(", ") : "—"],
      ["Domain liên hệ", d.domainsContacted != null ? d.domainsContacted : "—"],
      ["IP liên hệ", d.ipsContacted != null ? d.ipsContacted : "—"],
      ["Máy chủ / Quốc gia", (d.ip || "—") + (d.country ? " / " + d.country : "")]
    ]);
    var log = [
      "[urlscan] URL cuối: " + (d.finalUrl || raw),
      "[urlscan] IP: " + (d.ip || "—") + (d.server ? " · server: " + d.server : ""),
      "[urlscan] TLS: " + (d.tlsIssuer || "—"),
      "[urlscan] Số domain/IP liên hệ: " + (d.domainsContacted || 0) + " / " + (d.ipsContacted || 0),
      "[urlscan] Điểm: " + (d.score || 0) + (d.malicious ? "  ⚠ ĐÁNH GIÁ: ĐỘC HẠI" : ""),
      (d.brands && d.brands.length ? "[urlscan] ⚠ Giả mạo thương hiệu: " + d.brands.join(", ") : "[urlscan] Không phát hiện giả mạo thương hiệu rõ ràng"),
      "[urlscan] Báo cáo đầy đủ: " + (d.resultUrl || "")
    ];
    $("#tr-log").textContent = log.join("\n");
    badge(true);
  }
  function renderTRMock(raw) {
    var dom = raw.replace(/^https?:\/\//, "").split("/")[0], sus = isSuspicious(raw);
    var score = Math.min(99, 25 + Math.round(rnd(raw + "tr") * 30) + (sus ? 35 : 0));
    var level = score >= 70 ? "crit" : score >= 45 ? "warn" : "ok", col = levelColor(level);
    $("#tr-ring").innerHTML = ringSvg(score, col);
    var vv = $("#tr-verdict"); vv.textContent = level === "crit" ? "Nguy hiểm" : level === "warn" ? "Đáng ngờ" : "Sạch"; vv.className = "badge b-" + level;
    $("#tr-meta").innerHTML = flagRows([
      ["Chuyển hướng", sus ? (2 + hash(raw) % 3) + " lần" : "0"],
      ["Form nhập liệu", sus ? "Có (password)" : "Không", sus ? "var(--crit)" : "var(--fg)"],
      ["Tải file", rnd(raw + "f") > 0.7 ? "Có (.exe)" : "Không"],
      ["Thương hiệu bắt chước", sus ? dom.split(/[-.]/)[0] : "—"]
    ]);
    var log = ["[mô phỏng] Mở " + raw, "[00.4s] DNS → " + (104 + hash(dom) % 20) + ".x.x.x", "[00.9s] Tải trang, " + (sus ? "logo + CSS giống thương hiệu gốc" : "nội dung thông thường")];
    if (sus) log.push("[01.6s] ⚠ Form POST tới /collect — thu thập user/password", "[02.3s] ⚠ Chuyển hướng cổng thanh toán giả", "[02.8s] Kết luận: PHISHING KIT");
    else log.push("[01.5s] Không thấy hành vi thu thập thông tin", "[02.0s] Kết luận: không rõ dấu hiệu");
    log.push("[i] Chưa cấu hình URLSCAN_API_KEY — đây là dữ liệu mô phỏng.");
    $("#tr-log").textContent = log.join("\n");
  }
  $("#tr-run").addEventListener("click", runTR);

  /* ================= REPORT ================= */
  var REPORT_BODY = {
    registrar: function (d, b) { return "Chúng tôi là chủ sở hữu hợp pháp của thương hiệu \"" + b + "\". Tên miền " + d + " đang được dùng để mạo danh thương hiệu/tên miền gốc của chúng tôi nhằm lừa đảo người dùng (phishing), vi phạm chính sách chống lạm dụng của quý Registrar và điều khoản của ICANN.\n\nĐề nghị: xác minh và TẠM NGỪNG/THU HỒI (suspend) tên miền vi phạm, hoặc chuyển hồ sơ tới chủ thể đăng ký để xử lý."; },
    host: function (d, b) { return "Website đặt tại hạ tầng của quý nhà cung cấp, tên miền " + d + ", đang giả mạo thương hiệu \"" + b + "\" của chúng tôi để thu thập thông tin đăng nhập/thanh toán của người dùng (phishing).\n\nĐề nghị: gỡ bỏ nội dung vi phạm hoặc tạm ngừng dịch vụ lưu trữ (hosting) đối với tên miền này theo chính sách AUP/abuse."; },
    cloudflare: function (d, b) { return "Tên miền " + d + " sử dụng dịch vụ Cloudflare và đang mạo danh thương hiệu \"" + b + "\" của chúng tôi để lừa đảo (phishing). Chúng tôi gửi báo cáo theo biểu mẫu Trust & Safety.\n\nĐề nghị: chuyển tiếp báo cáo tới nhà cung cấp hạ tầng phía sau (origin host) và registrar, áp dụng cảnh báo phù hợp."; },
    google: function (d, b) { return "Trang " + d + " giả mạo thương hiệu \"" + b + "\" của chúng tôi, lừa người dùng cung cấp thông tin đăng nhập/thanh toán. Chúng tôi báo cáo trang lừa đảo qua Google Safe Browsing.\n\nĐề nghị: đưa trang vào danh sách cảnh báo \"Deceptive site\" trên Chrome / Safe Browsing."; },
    spamhaus: function (d, b) { return "Tên miền " + d + " phục vụ hạ tầng lừa đảo/mạo danh thương hiệu \"" + b + "\" của chúng tôi.\n\nĐề nghị: đánh giá và niêm yết tên miền vào Domain Block List (DBL)."; },
    scam: function (d) { return "Website tại " + d + " đang tổ chức/quảng bá CỜ BẠC TRÁI PHÉP và/hoặc có dấu hiệu LỪA ĐẢO chiếm đoạt tài sản, vi phạm pháp luật Việt Nam (tổ chức đánh bạc, lừa đảo) và vi phạm chính sách chống lạm dụng (AUP) của quý nhà cung cấp.\n\nĐề nghị: kiểm tra và gỡ bỏ/tạm ngừng dịch vụ đối với website/tên miền vi phạm. Vụ việc cũng đã/đang được trình báo tới cơ quan chức năng có thẩm quyền."; }
  };
  function dmcaLetter(dom, brand, ev, recv) {
    var b = brand || "(tác phẩm/website của chúng tôi)";
    var url = /^https?:\/\//i.test(dom) ? dom : ("https://" + dom);
    return "GỠ NỘI DUNG KHỎI GOOGLE SEARCH — DMCA\n" +
      "Form: https://reportcontent.google.com/forms/dmca_search\n" +
      "(Copy từng mục bên dưới dán vào ô tương ứng trên form)\n" +
      "------------------------------------------------\n" +
      "\n1) THÔNG TIN LIÊN HỆ / Contact information\n" +
      "   First name (Tên): ____________________\n" +
      "   Last name (Họ): ____________________\n" +
      "   Company (Công ty, nếu có): ____________________\n" +
      "   Email: ____________________\n" +
      "   Country/Region: Vietnam\n" +
      "\n2) MÔ TẢ TÁC PHẨM CÓ BẢN QUYỀN / Describe the copyrighted work\n   " +
      b + " — nội dung/giao diện/hình ảnh/bài viết gốc do chúng tôi sở hữu và chưa cho phép bên thứ ba sử dụng.\n" +
      "\n3) URL BẢN GỐC HỢP PHÁP / Authorized example (URL)\n   " +
      "____________________ (dán link trang gốc hợp pháp của bạn)\n" +
      "\n4) URL VI PHẠM CẦN GỠ / Location of infringing material\n   " + url + "\n" +
      "\n5) GHI CHÚ / BẰNG CHỨNG (nếu form có ô mô tả thêm):\n   " + (ev || "(ảnh so sánh trang gốc và trang vi phạm, ngày xuất bản bản gốc)") + "\n" +
      "\n6) TUYÊN BỐ BẮT BUỘC — tích vào các ô trên form / Required sworn statements (check the boxes):\n" +
      "   ☐ I have a good faith belief that the use of the copyrighted material is not authorized by the copyright owner, its agent, or the law.\n" +
      "   ☐ The information in this notification is accurate.\n" +
      "   ☐ UNDER PENALTY OF PERJURY, I am the copyright owner or authorized to act on behalf of the owner.\n" +
      "\n7) CHỮ KÝ / Signature (gõ họ tên đầy đủ): ____________________\n" +
      "   Ngày / Date: " + new Date().toLocaleDateString("vi-VN");
  }
  // Lấy tên miền gọn từ input (chấp nhận dán cả link https://.../path).
  function cleanDom(v) { return String(v || "").trim().replace(/^[a-z]+:\/\//i, "").replace(/[\/?#].*$/, "").replace(/^www\./i, "").toLowerCase(); }
  // Bằng chứng tự động khi người dùng bỏ trống: link tra cứu công khai, bên nhận bấm vào là xem được ngay.
  function autoEvidence(dom) {
    if (!dom) return "";
    return "WHOIS/RDAP: https://rdap.org/domain/" + dom +
      " ; VirusTotal: https://www.virustotal.com/gui/domain/" + dom +
      " ; urlscan: https://urlscan.io/search/#domain:" + dom;
  }
  // ===== Bằng chứng mặc định: CHỤP MÀN HÌNH TRANG CHỦ website bị báo cáo (qua urlscan.io) =====
  // Tự chạy khi nhập tên miền, nếu ô bằng chứng đang trống hoặc đang là ảnh tự chụp trước đó.
  // Người dùng gõ tay vào ô bằng chứng -> không ghi đè nữa.
  var shotPending = null, shotFor = "";
  function shotBox() {
    var b = $("#rp-shot");
    if (!b) {
      b = document.createElement("div"); b.id = "rp-shot";
      b.style.cssText = "margin:-4px 0 10px; font-size:.78rem; color:var(--muted)";
      var lab = $("#rp-ev").closest("label"); lab.parentNode.insertBefore(b, lab.nextSibling);
    }
    return b;
  }
  function takeScreenshot(force) {
    var dom = cleanDom($("#rp-dom").value), evEl = $("#rp-ev");
    if (!dom || dom.indexOf(".") < 0) return;
    if (!API_UP || !FEATURES.urlscan) { shotBox().textContent = t("Cần cấu hình URLSCAN_API_KEY để tự chụp màn hình"); return; }
    if (evEl.value.trim() && evEl.dataset.auto !== "1") return;      // đang dùng bằng chứng tự nhập
    if (!force && dom === shotFor && (shotPending || evEl.value.trim())) return;
    shotFor = dom;
    if (evEl.dataset.auto === "1") evEl.value = "";
    var box = shotBox(); box.innerHTML = "📸 " + esc(t("Đang chụp màn hình trang chủ")) + " " + esc(dom) + "… (~20–30s)";
    function attemptShot(n, force) {
      return postJSON("/api/evidence/screenshot", { domain: dom, lang: LANG, attempt: n, force: !!force }).then(function (r) {
        if (shotFor !== dom) return r;
        // Trang chặn máy quét -> thử chiến lược tiếp theo (quét từ VN/SG, giả điện thoại...).
        if (r && r.ok && r.blocked && r.nextAttempt != null) {
          box.innerHTML = "🛡 " + esc(t("Trang chặn máy quét")) + " (" + esc(r.via || "") + ") — " + esc(t("đang thử lại cách khác")) + "… (" + (r.nextAttempt + 1) + "/3)";
          return attemptShot(r.nextAttempt, force);
        }
        return r;
      });
    }
    function thumb(r) {
      return '<a href="' + esc(r.result) + '" target="_blank" rel="noopener" style="display:inline-block">' +
        '<img src="' + esc(r.image) + '" alt="" style="max-width:100%; max-height:200px; border-radius:8px; border:1px solid var(--line); display:block" onerror="this.parentNode.outerHTML=\'<span>' + esc(t("Ảnh đang xử lý, mở link urlscan để xem.")) + '</span>\'"></a>';
    }
    var mine = shotPending = attemptShot(0, force).then(function (r) {
      if (shotFor !== dom) return;                                   // người dùng đã đổi domain
      if (evEl.value.trim() && evEl.dataset.auto !== "1") { box.innerHTML = ""; return; }   // đã có bằng chứng tự nhập/tải lên
      if (r && r.ok && r.text && !r.blocked) {
        evEl.value = r.text; evEl.dataset.auto = "1";
        box.innerHTML = thumb(r) +
          '<div style="margin-top:4px">📸 ' + esc(t("Ảnh chụp trang chủ đã gắn vào bằng chứng")) + (r.via ? " (" + esc(r.via) + ")" : "") + ' · <a href="#" id="rp-reshot">' + esc(t("Chụp lại")) + '</a></div>';
      } else if (r && r.ok && r.blocked) {
        evEl.value = autoEvidence(dom); evEl.dataset.auto = "1";
        box.innerHTML = thumb(r) +
          '<div style="margin-top:4px; color:var(--warn, #f5a524)">⚠ ' + esc(t("Website chặn mọi máy quét nên ảnh chỉ thấy trang chặn — chưa gắn ảnh này vào đơn. Hãy tự chụp màn hình trang web và dán link ảnh vào ô Bằng chứng.")) +
          ' · <a href="#" id="rp-reshot">' + esc(t("Chụp lại")) + '</a></div>';
      } else {
        evEl.value = autoEvidence(dom); evEl.dataset.auto = "1";
        box.innerHTML = "⚠ " + esc(t("Không chụp được màn hình")) + ": " + esc((r && r.reason) || "?") + " — " + esc(t("đã gắn link tra cứu thay thế.")) + ' · <a href="#" id="rp-reshot">' + esc(t("Chụp lại")) + '</a>';
      }
      var rs = $("#rp-reshot"); if (rs) rs.addEventListener("click", function (e) { e.preventDefault(); evEl.dataset.auto = "1"; takeScreenshot(true); });
    }).catch(function () {
      if (shotFor === dom) { evEl.value = autoEvidence(dom); evEl.dataset.auto = "1"; box.textContent = "⚠ " + t("Không chụp được màn hình") + "."; }
    }).finally(function () { if (shotPending === mine) shotPending = null; renderReport(); });
    renderReport();
  }
  // ===== Tải ảnh bằng chứng lên / dán bằng Ctrl+V / kéo thả =====
  // Ảnh được thu nhỏ (tối đa 1600px) rồi lưu ở server, trả link công khai /e/<id> để gắn vào đơn.
  function uploadsBox() {
    var b = $("#rp-uploads");
    if (!b) {
      var lab = $("#rp-ev").closest("label");
      var bar = document.createElement("div");
      bar.style.cssText = "display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin:-4px 0 8px; font-size:.78rem; color:var(--muted)";
      bar.innerHTML = '<button type="button" class="btn" id="rp-upbtn" style="padding:6px 12px; font-size:.8rem">📎 ' + esc(t("Tải ảnh lên")) + '</button>' +
        '<span>' + esc(t("hoặc chụp màn hình (Win+Shift+S) rồi bấm Ctrl+V ở trang này / kéo thả ảnh vào ô")) + '</span>' +
        '<input type="file" id="rp-upfile" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden>';
      lab.parentNode.insertBefore(bar, lab.nextSibling);
      b = document.createElement("div"); b.id = "rp-uploads";
      b.style.cssText = "display:flex; gap:8px; flex-wrap:wrap; margin:0 0 10px";
      bar.parentNode.insertBefore(b, bar.nextSibling);
      $("#rp-upbtn").addEventListener("click", function () { $("#rp-upfile").click(); });
      $("#rp-upfile").addEventListener("change", function () { Array.prototype.forEach.call(this.files || [], uploadEvidence); this.value = ""; });
    }
    return b;
  }
  function shrinkImage(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onerror = function () { reject(new Error("read")); };
      fr.onload = function () {
        var src = fr.result;
        if (file.size < 900 * 1024 && /png|jpeg|webp/.test(file.type)) { resolve(src); return; }
        var img = new Image();
        img.onerror = function () { resolve(src); };
        img.onload = function () {
          var k = Math.min(1, 1600 / Math.max(img.width, img.height));
          var c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL("image/jpeg", 0.85));
        };
        img.src = src;
      };
      fr.readAsDataURL(file);
    });
  }
  async function uploadEvidence(file) {
    if (!file || !/^image\//.test(file.type)) { toast(t("Chỉ nhận file ảnh")); return; }
    if (!API_UP) { toast("Cần backend online"); return; }
    var box = uploadsBox();
    var chip = document.createElement("div");
    chip.style.cssText = "font-size:.75rem; color:var(--muted)"; chip.textContent = "⏳ " + t("Đang tải ảnh…");
    box.appendChild(chip);
    try {
      var dataUrl = await shrinkImage(file);
      var r = await postJSON("/api/evidence/upload", { image: dataUrl, domain: cleanDom($("#rp-dom").value) });
      if (!r || !r.ok) { chip.textContent = "⚠ " + ((r && r.reason) || t("Tải ảnh lỗi")); return; }
      chip.innerHTML = '<a href="' + esc(r.url) + '" target="_blank" rel="noopener"><img src="' + esc(r.url) + '" alt="" style="height:90px; border-radius:6px; border:1px solid var(--line); display:block"></a>';
      var evEl = $("#rp-ev"), line = t("Ảnh chụp màn hình trang vi phạm") + ": " + r.url;
      if (!evEl.value.trim() || evEl.dataset.auto === "1") evEl.value = line;   // thay bằng chứng tự động
      else evEl.value = evEl.value.trim() + " ; " + line;                       // thêm vào bằng chứng tự nhập
      evEl.dataset.auto = "";
      shotFor = cleanDom($("#rp-dom").value);
      var sb = $("#rp-shot"); if (sb) sb.innerHTML = "";
      renderReport();
      toast(t("Đã gắn ảnh vào bằng chứng"));
    } catch (e) { chip.textContent = "⚠ " + t("Tải ảnh lỗi"); }
  }
  // Ctrl+V khi đang ở trang Báo cáo vi phạm
  document.addEventListener("paste", function (e) {
    var view = $("#view-report"); if (!view || view.hidden) return;
    var items = (e.clipboardData && e.clipboardData.items) || [];
    var files = [];
    for (var i = 0; i < items.length; i++) if (items[i].kind === "file" && /^image\//.test(items[i].type)) files.push(items[i].getAsFile());
    if (!files.length) return;
    e.preventDefault(); files.forEach(uploadEvidence);
  });
  // Kéo thả ảnh vào ô bằng chứng
  ["dragover", "drop"].forEach(function (ev) {
    $("#rp-ev").addEventListener(ev, function (e) {
      var dt = e.dataTransfer; if (!dt) return;
      if (ev === "dragover") { if (Array.prototype.some.call(dt.items || [], function (x) { return x.kind === "file"; })) e.preventDefault(); return; }
      var fs = Array.prototype.filter.call(dt.files || [], function (f) { return /^image\//.test(f.type); });
      if (fs.length) { e.preventDefault(); fs.forEach(uploadEvidence); }
    });
  });
  uploadsBox();

  // Đợi ảnh đang chụp (nếu có) rồi trả bằng chứng hiện tại.
  async function evidenceReady() {
    if (shotPending) { toast(t("Đang chờ ảnh chụp màn hình…")); try { await shotPending; } catch (e) {} }
    return ($("#rp-ev").value || "").trim();
  }
  function reportLetter(dom, target, brand, ev) {
    var reg = regFor(dom);
    var recv = (target === "registrar" || target === "scam") ? (reg.name + (reg.abuse && reg.abuse !== "—" ? " (" + reg.abuse + ")" : "")) : (TARGETS[target] ? TARGETS[target].name : "Bộ phận tiếp nhận vi phạm");
    if (target === "dmca") return dmcaLetter(dom, brand, ev, recv);
    // Không nhập thương hiệu = web cờ bạc/lừa đảo không mạo danh ai -> dùng nội dung tố cáo cờ bạc/lừa đảo.
    var bodyFn = brand ? (REPORT_BODY[target] || REPORT_BODY.registrar) : REPORT_BODY.scam;
    return "ĐƠN BÁO CÁO VI PHẠM / ABUSE REPORT\n------------------------------------\nKính gửi: " + recv + "\nNgày: " + new Date().toLocaleDateString("vi-VN") +
      "\n\nTên miền vi phạm: " + dom + (brand ? "\nThương hiệu bị giả mạo: " + brand : "") +
      "\n\nNội dung:\n" + bodyFn(dom, brand) +
      "\n\nBằng chứng kèm theo: " + ev +
      "\n\nThông tin liên hệ: (tên, chức danh, email, điện thoại của người đại diện)\n\nTrân trọng,\n(Người đại diện chủ thương hiệu)";
  }
  function reportDestinationsHtml() {
    function row(icon, name, note) {
      return '<div class="flag"><span>' + icon + ' ' + esc(name) + '</span><span style="color:var(--muted); font-size:.72rem">' + esc(note) + '</span></div>';
    }
    return '<div style="font-size:.78rem; color:var(--crit); font-weight:700; margin:2px 0 6px">' + t("🎯 Thu hồi tận gốc") + '</div>' +
      row("✉", "Registrar abuse", t("tự tra WHOIS")) +
      row("✉", "Hosting / IP abuse", t("tự tra theo IP")) +
      row("🌐", "Cloudflare", t("nếu site dùng Cloudflare")) +
      '<div style="font-size:.78rem; font-weight:700; margin:12px 0 6px">' + t("🛡 Chặn & cảnh báo") + '</div>' +
      row("🛡", "VirusTotal", "API") +
      row("🛡", "Netcraft", "API") +
      row("✉", "APWG", "email") +
      row("🌐", "Google Safe Browsing", t("form")) +
      row("🌐", "Microsoft SmartScreen", t("form")) +
      row("🌐", "PhishTank", t("form")) +
      '<div class="note" style="margin-top:12px; font-size:.75rem">' + t("Bấm 🚀 Báo cáo đồng loạt để gửi tự động tới mọi kênh có thể (email + API). Kết quả từng kênh hiện bên dưới ô đơn.") + '</div>';
  }
  function renderReport() {
    var dom = cleanDom($("#rp-dom").value) || "____", target = $("#rp-target").value;
    var brand = ($("#rp-brand").value || "").trim(), ev = ($("#rp-ev").value || "").trim() || (shotPending ? "(đang chụp màn hình trang chủ…)" : autoEvidence(cleanDom($("#rp-dom").value))) || "(ảnh chụp trang vi phạm)";
    $("#rp-letter").value = reportLetter(dom, target, brand, ev);
    var reg = regFor(dom);
    var tg = (target === "registrar" || target === "scam") ? { name: reg.name, abuse: reg.abuse, portal: reg.portal } : TARGETS[target];
    $("#rp-portal").href = tg.portal;
    $("#rp-info").innerHTML = reportDestinationsHtml();
    // nút gửi email (tạo một lần)
    if (!$("#rp-sendmail")) {
      var btn = document.createElement("button");
      btn.id = "rp-sendmail"; btn.className = "btn"; btn.innerHTML = "✉ Gửi email trực tiếp";
      btn.addEventListener("click", sendReportEmail);
      $("#rp-copy").parentNode.insertBefore(btn, $("#rp-copy").nextSibling);
    }
    // nút soạn bằng AI (tạo một lần)
    if (!$("#rp-ai")) {
      var aib = document.createElement("button");
      aib.id = "rp-ai"; aib.className = "btn"; aib.innerHTML = "✨ Soạn bằng AI";
      aib.addEventListener("click", aiDraftReport);
      $("#rp-copy").parentNode.insertBefore(aib, $("#rp-copy"));
    }
    // nút BÁO CÁO ĐỒNG LOẠT (tạo một lần) — gửi tự động tới nhiều nền tảng
    if (!$("#rp-blast")) {
      var bb = document.createElement("button");
      bb.id = "rp-blast"; bb.className = "btn primary"; bb.innerHTML = "🚀 Báo cáo đồng loạt";
      bb.title = "Gửi tự động tới VirusTotal + Netcraft + abuse desk (registrar/APWG) — không cần mở Gmail";
      bb.addEventListener("click", blastReport);
      $("#rp-copy").parentNode.insertBefore(bb, $("#rp-copy"));
    }
    applyI18n();
  }
  async function blastReport() {
    if (!API_UP) { toast("Cần backend online"); return; }
    var dom = ($("#rp-dom").value || "").trim(); if (!dom) { toast("Nhập tên miền trước"); return; }
    var target = $("#rp-target").value, brand = ($("#rp-brand").value || "").trim();
    var ev = await evidenceReady();
    var bb = $("#rp-blast"); bb.disabled = true; var old = bb.innerHTML; bb.innerHTML = "🚀 Đang gửi đồng loạt...";
    try {
      var r = await postJSON("/api/report/blast", { domain: cleanDom(dom), brand: brand, evidence: ev, target: target, lang: LANG });
      renderBlastResult(r);
      var sent = (r && r.results || []).filter(function (x) { return x.ok; }).length;
      toast(sent ? ("Đã gửi tự động " + sent + " kênh ✓") : "Không gửi được kênh nào — kiểm tra cấu hình");
    } catch (e) { toast("Lỗi mạng khi gửi đồng loạt"); }
    finally { bb.disabled = false; bb.innerHTML = old; }
  }
  function renderBlastResult(r) {
    var box = $("#rp-blast-result");
    if (!box) {
      box = document.createElement("div");
      box.id = "rp-blast-result"; box.style.marginTop = "14px";
      $("#rp-letter").parentNode.appendChild(box);
    }
    if (!r || !r.results) { box.innerHTML = ""; return; }
    function rowOf(x) {
      var st = x.ok ? '<span class="badge b-ok">' + t("✓ đã gửi") + '</span>'
        : (x.skipped ? '<span class="badge b-warn">' + t("— bỏ qua") + '</span>' : '<span class="badge b-crit">' + t("✕ lỗi") + '</span>');
      var icon = x.channel === "api" ? "🛡 " : "✉ ";
      var note = (x.reason || x.detail) ? ' <span style="color:var(--muted); font-size:.75rem">' + esc(x.reason || x.detail) + '</span>' : '';
      return '<div class="flag"><span>' + icon + esc(x.platform) + '</span><span>' + st + note + '</span></div>';
    }
    function portalOf(p) {
      return '<a class="btn ghost" href="' + p.url + '" target="_blank" rel="noopener" style="margin:4px 6px 0 0">' + esc(p.platform) + (p.note ? ' (' + esc(p.note) + ')' : '') + ' ↗</a>';
    }
    var td = r.results.filter(function (x) { return x.tier === "takedown"; });
    var bl = r.results.filter(function (x) { return x.tier !== "takedown"; });
    var pTd = (r.portals || []).filter(function (p) { return p.tier === "takedown"; });
    var pBl = (r.portals || []).filter(function (p) { return p.tier !== "takedown"; });
    var host = r.host || {};
    var hostLine = '<div style="color:var(--muted); font-size:.78rem; margin-bottom:10px">' +
      '🏢 Registrar: <b>' + esc(host.registrar || "?") + '</b> &nbsp;·&nbsp; Host: <b>' + esc(host.org || host.ip || "?") + '</b>' +
      (host.behindCloudflare ? ' &nbsp;·&nbsp; <span style="color:var(--warn)">⚠ nấp sau Cloudflare</span>' : '') +
      '</div>';
    box.innerHTML =
      '<div class="panel" style="background:var(--bg)"><div class="pbody">' +
      hostLine +
      '<h4 style="font-size:.9rem; margin-bottom:8px; color:var(--crit)">' + t("🎯 Thu hồi tận gốc — khoá tên miền / gỡ nội dung (nhanh nhất, tự động qua email)") + '</h4>' +
      (td.map(rowOf).join("") || '<div class="note">' + t("Không tra được abuse desk của registrar/host cho domain này.") + '</div>') +
      (pTd.length ? ('<div style="margin-top:8px">' + pTd.map(portalOf).join("") + '</div>') : '') +
      '<h4 style="font-size:.9rem; margin:16px 0 8px">' + t("🛡 Cảnh báo & chặn người dùng — blocklist/trình duyệt (tự động)") + '</h4>' +
      bl.map(rowOf).join("") +
      (pBl.length ? ('<h4 style="font-size:.82rem; margin:12px 0 6px; color:var(--muted)">' + t("Tuỳ chọn — form có CAPTCHA/đăng nhập, không gửi tự động được (nội dung đơn đã soạn sẵn ở ô trên):") + '</h4><div>' + pBl.map(portalOf).join("") + '</div>') : '') +
      '</div></div>';
  }
  async function aiDraftReport() {
    if (!API_UP || !FEATURES.ai) { toast("Cần cấu hình AI key (Anthropic/OpenAI) ở backend để dùng tính năng này"); return; }
    var dom = ($("#rp-dom").value || "").trim(); if (!dom) { toast("Nhập tên miền trước"); return; }
    var target = $("#rp-target").value, brand = ($("#rp-brand").value || "").trim();
    var ev = await evidenceReady();
    var instr = ($("#rp-instr") && $("#rp-instr").value || "").trim();
    var aib = $("#rp-ai"); aib.disabled = true; var old = aib.innerHTML; aib.innerHTML = "✨ Đang soạn...";
    try {
      var r = await postJSON("/api/letter/ai", { kind: "report", domain: cleanDom(dom), brand: brand, evidence: ev || autoEvidence(cleanDom(dom)), target: target, instructions: instr, lang: LANG, current: $("#rp-letter").value });
      if (r && r.ok && r.text) { $("#rp-letter").value = r.text; toast("AI đã soạn đơn (" + (r.provider || "") + ")"); }
      else toast("Soạn AI lỗi: " + ((r && (r.reason || r.error)) || "?"));
    } catch (e) { toast("Soạn AI lỗi mạng"); }
    finally { aib.disabled = false; aib.innerHTML = old; }
  }
  async function sendReportEmail() {
    var target = $("#rp-target").value, reg = regFor(($("#rp-dom").value || "").trim());
    if ((target === "registrar" || target === "scam") && !reg.real) {
      if (!sendReportEmail._retry) { sendReportEmail._retry = true; toast(t("Đang tra WHOIS để lấy email abuse thật…")); fetchRegistrar($("#rp-dom").value, function () { renderReport(); sendReportEmail(); }); return; }
      sendReportEmail._retry = false; toast(t("Không tra được email abuse của registrar — dùng 🚀 Báo cáo đồng loạt hoặc cổng web")); return;
    }
    sendReportEmail._retry = false;
    var to = (target === "registrar" || target === "scam") ? reg.abuse : (TARGETS[target] && TARGETS[target].abuse);
    if (!to || to.indexOf("@") < 0) { toast("Kênh này phải gửi qua cổng web, không có email"); return; }
    if (!API_UP || !FEATURES.smtp) { toast("Cần cấu hình SMTP ở backend để gửi email"); return; }
    var r = await postJSON("/api/report/email", { to: to, subject: "Abuse report: " + ($("#rp-dom").value || "").trim(), body: $("#rp-letter").value });
    toast(r.ok ? ("Đã gửi email tới " + to) : ("Gửi lỗi: " + (r.reason || r.error || "?")));
  }
  ["#rp-dom", "#rp-target", "#rp-brand", "#rp-ev"].forEach(function (s) { $(s).addEventListener("input", renderReport); $(s).addEventListener("change", renderReport); });
  // Gõ tay vào ô bằng chứng -> thành bằng chứng do người dùng nhập (không tự ghi đè).
  $("#rp-ev").addEventListener("input", function () { this.dataset.auto = ""; if (!this.value.trim()) takeScreenshot(true); });
  var shotTimer = null;
  function onDomainSettled() { takeScreenshot(false); fetchRegistrar($("#rp-dom").value, renderReport); }
  $("#rp-dom").addEventListener("input", function () { clearTimeout(shotTimer); shotTimer = setTimeout(onDomainSettled, 1500); });
  $("#rp-dom").addEventListener("change", function () { clearTimeout(shotTimer); onDomainSettled(); });
  $("#rp-copy").addEventListener("click", function () { copy($("#rp-letter").value, "Đã sao chép đơn báo cáo"); });

  /* ================= DISPUTE ================= */
  var APPEAL = {
    cloudflare: "KÍNH GỬI CLOUDFLARE TRUST & SAFETY,\n\nTên miền: {D}\nNgày: {DATE}\n\nChúng tôi khiếu nại việc gắn cờ cảnh báo đối với {D} (False Positive).\n- Đây là dịch vụ hợp pháp thuộc sở hữu của chúng tôi, không phishing, không mã độc.\n- Toàn bộ mã nguồn đã được rà soát sạch.\n- Bằng chứng: {EV}\n\nĐề nghị kiểm tra lại và gỡ cờ cảnh báo.\n\nTrân trọng,\nBộ phận Pháp lý & Bảo mật",
    google: "KÍNH GỬI GOOGLE SAFE BROWSING,\n\nĐề nghị xem xét lại (Request a Review) cảnh báo đối với: {D}\n- {D} là website chính thức của chúng tôi.\n- Đã quét toàn diện qua Search Console Security Issues (0 threats).\n- Bằng chứng: {EV}\n\nYêu cầu gỡ cảnh báo trên Chrome / Safe Browsing.\n\nTrân trọng,\nWebmaster",
    spamhaus: "KÍNH GỬI SPAMHAUS (DELIST),\n\nTên miền: {D}\n- Không gửi spam, không liên quan botnet.\n- Đã cấu hình SPF, DKIM, DMARC p=reject.\n- Bằng chứng: {EV}\n\nĐề nghị kiểm tra và gỡ khỏi DBL.\n\nXin cảm ơn.",
    registrar: "KÍNH GỬI BỘ PHẬN ABUSE CỦA REGISTRAR,\n\nV/v: kháng nghị thông báo tạm dừng đối với: {D}\n- Tên miền thuộc sở hữu hợp pháp, tuân thủ ToS.\n- Khiếu nại trước đó là sai sự thật.\n- Hồ sơ: {EV}\n\nĐề nghị giữ nguyên trạng thái Active.",
    urlhaus: "KÍNH GỬI URLHAUS / ABUSE.CH,\n\nYêu cầu phản hồi False Positive cho: {D}\n- File/URL là hợp pháp, không chứa chữ ký độc hại.\n- Bằng chứng: {EV}\n\nĐề nghị gỡ nhãn khỏi cơ sở dữ liệu."
  };
  function renderDispute() {
    var dom = cleanDom($("#dp-dom").value) || "____", tk = $("#dp-target").value, ev = ($("#dp-ev").value || "").trim() || "(giấy phép kinh doanh, WHOIS, kết quả quét sạch)";
    $("#dp-letter").value = (APPEAL[tk] || APPEAL.cloudflare).replace(/{D}/g, dom).replace(/{DATE}/g, new Date().toISOString().split("T")[0]).replace(/{EV}/g, ev);
    var t = APPEAL_TARGETS[tk]; $("#dp-portal").href = t.portal;
    $("#dp-info").innerHTML = '<dt>Đơn vị</dt><dd>' + t.name + '</dd><dt>Cổng</dt><dd style="color:var(--accent)">' + t.portal.replace(/^https?:\/\//, "") + '</dd><dt>Thời gian xử lý</dt><dd>' + (tk === "google" ? "4–24 giờ" : tk === "spamhaus" ? "1–3 ngày" : "vài ngày") + '</dd>';
    if (!$("#dp-ai")) {
      var aib = document.createElement("button");
      aib.id = "dp-ai"; aib.className = "btn"; aib.innerHTML = "✨ Soạn bằng AI";
      aib.addEventListener("click", aiDraftAppeal);
      $("#dp-copy").parentNode.insertBefore(aib, $("#dp-copy"));
    }
    if (!$("#dp-sendmail")) {
      var sm = document.createElement("button");
      sm.id = "dp-sendmail"; sm.className = "btn"; sm.innerHTML = "✉ Gửi email trực tiếp";
      sm.title = "Gửi thẳng thư kháng cáo tới registrar (không cần mở tab)";
      sm.addEventListener("click", sendAppealEmail);
      $("#dp-copy").parentNode.insertBefore(sm, $("#dp-copy").nextSibling);
    }
    // Chỉ kênh Registrar gửi được email trực tiếp; còn lại bắt buộc qua cổng web.
    $("#dp-sendmail").style.display = (tk === "registrar") ? "" : "none";
    applyI18n();
  }
  async function sendAppealEmail() {
    var tk = $("#dp-target").value;
    if (tk !== "registrar") { toast("Kênh này phải gửi qua cổng web (đăng nhập/CAPTCHA)"); return; }
    var dom = ($("#dp-dom").value || "").trim(); if (!dom) { toast("Nhập tên miền trước"); return; }
    if (!API_UP || !FEATURES.smtp) { toast("Cần cấu hình SMTP ở backend để gửi email"); return; }
    var sm = $("#dp-sendmail"); sm.disabled = true; var old = sm.innerHTML; sm.innerHTML = "✉ Đang gửi...";
    try {
      var r = await postJSON("/api/appeal/send", { domain: dom, target: tk, body: $("#dp-letter").value });
      if (r && r.ok) toast("Đã gửi kháng cáo tới " + (r.to || "registrar"));
      else toast("Gửi lỗi: " + ((r && (r.reason || r.error)) || "?"));
    } catch (e) { toast("Lỗi mạng khi gửi"); }
    finally { sm.disabled = false; sm.innerHTML = old; }
  }
  async function aiDraftAppeal() {
    if (!API_UP || !FEATURES.ai) { toast("Cần cấu hình AI key (Anthropic/OpenAI) ở backend để dùng tính năng này"); return; }
    var dom = ($("#dp-dom").value || "").trim(); if (!dom) { toast("Nhập tên miền trước"); return; }
    var tk = $("#dp-target").value, ev = ($("#dp-ev").value || "").trim();
    var instr = ($("#dp-instr") && $("#dp-instr").value || "").trim();
    var aib = $("#dp-ai"); aib.disabled = true; var old = aib.innerHTML; aib.innerHTML = "✨ Đang soạn...";
    try {
      var r = await postJSON("/api/letter/ai", { kind: "appeal", domain: dom, evidence: ev, target: tk, instructions: instr, lang: LANG, current: $("#dp-letter").value });
      if (r && r.ok && r.text) { $("#dp-letter").value = r.text; toast("AI đã soạn thư (" + (r.provider || "") + ")"); }
      else toast("Soạn AI lỗi: " + ((r && (r.reason || r.error)) || "?"));
    } catch (e) { toast("Soạn AI lỗi mạng"); }
    finally { aib.disabled = false; aib.innerHTML = old; }
  }
  ["#dp-dom", "#dp-target", "#dp-ev"].forEach(function (s) { $(s).addEventListener("input", renderDispute); $(s).addEventListener("change", renderDispute); });
  $("#dp-regen").addEventListener("click", function () { renderDispute(); toast("Đã soạn lại thư"); });
  $("#dp-copy").addEventListener("click", function () { copy($("#dp-letter").value, "Đã sao chép thư kháng cáo"); });
  $("#dp-new").addEventListener("click", function () { $("#dp-dom").value = ""; $("#dp-ev").value = ""; renderDispute(); $("#dp-dom").focus(); });
  var disputeCases = [
    ["#DISP-081", "myshop-official.com", "Google Safe Browsing", "2026-10-02 08:30", "warn", "Đang xét duyệt"],
    ["#DISP-079", "shop-sale-vn.info", "Namecheap Abuse", "2026-10-01 15:10", "ok", "Đã gỡ cờ"],
    ["#DISP-075", "gateway-store.net", "Spamhaus DBL", "2026-09-28 09:40", "ok", "Đã gỡ cờ"]
  ];
  function renderCases() {
    $("#dp-rows").innerHTML = disputeCases.map(function (c) { return '<tr><td class="mono" style="color:var(--accent); font-weight:700">' + c[0] + '</td><td style="font-weight:600">' + c[1] + '</td><td>' + c[2] + '</td><td style="color:var(--muted)">' + c[3] + '</td><td><span class="badge b-' + c[4] + '">' + c[5] + '</span></td></tr>'; }).join("");
  }
  $("#dp-save").addEventListener("click", function () {
    var n = "#DISP-" + String(82 + disputeCases.length).padStart(3, "0"), tk = $("#dp-target").value;
    disputeCases.unshift([n, ($("#dp-dom").value || "").trim() || "—", APPEAL_TARGETS[tk].name, new Date().toISOString().slice(0, 16).replace("T", " "), "warn", "Chờ gửi"]);
    renderCases(); toast("Đã lưu case " + n);
  });

  /* ================= BATCH ================= */
  var batchData = [];
  async function runBatch() {
    var doms = (($("#bt-list").value || "").match(/[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi) || []);
    doms = doms.filter(function (d, i) { return doms.indexOf(d) === i; }).slice(0, 25);
    if (!doms.length) { toast("Dán ít nhất một tên miền"); return; }
    toast("Đang quét " + doms.length + " tên miền...");
    var rows = null;
    if (API_UP) { try { var d = await postJSON("/api/batch", { domains: doms }); if (d && d.rows) rows = d.rows; } catch (e) {} }
    if (!rows) rows = doms.map(function (dm) {
      var reg = regFor(dm), r = rnd(dm + "b"), age = 1 + hash(dm + "age") % 400, mx = rnd(dm + "mx") > 0.4, listed = rnd(dm + "bl") > 0.45;
      var s = Math.min(99, 20 + Math.round(r * 30) + (age < 30 ? 28 : age < 90 ? 14 : 0) + (mx ? 14 : 0) + (listed ? 16 : 0) + (isSuspicious(dm) ? 10 : 0));
      return { domain: dm, score: s, level: s >= 70 ? "crit" : s >= 45 ? "warn" : "ok", registrar: reg.name, abuse: reg.abuse, via: "Email", channel: s >= 70 ? "Registrar + Safe Browsing" : s >= 45 ? "Registrar" : "Theo dõi" };
    });
    batchData = rows;
    var crit = rows.filter(function (x) { return x.level === "crit"; }).length;
    var mail = rows.filter(function (x) { return x.via === "Email"; }).length;
    $("#bt-tiles").hidden = false;
    $("#bt-tiles").innerHTML = '<div class="stat"><div class="k">Tổng tên miền</div><div class="v tnum">' + rows.length + '</div></div><div class="stat"><div class="k">Nguy cơ cao</div><div class="v tnum" style="color:var(--crit)">' + crit + '</div></div><div class="stat"><div class="k">Gửi được qua email</div><div class="v tnum" style="color:var(--ok)">' + mail + '</div></div>';
    $("#bt-resultpanel").hidden = false; $("#bt-count").textContent = rows.length;
    $("#bt-rows").innerHTML = rows.map(function (x, i) {
      var col = levelColor(x.level || "ok");
      return '<tr><td class="mono" style="font-weight:600">' + x.domain + '</td><td><span style="font-weight:700; color:' + col + '">' + (x.score != null ? x.score : "—") + '</span></td><td>' + (x.registrar || "—") + '</td><td style="color:var(--muted)">' + (x.channel || "—") + '</td><td><span class="badge b-' + (x.via === "Email" ? "ok" : "info") + '">' + (x.via || "—") + '</span></td><td style="text-align:right"><button class="lnk" data-i="' + i + '">Mở đơn →</button></td></tr>';
    }).join("");
    badge(API_UP && rows[0] && rows[0].abuse !== undefined && !rows[0].error);
  }
  $("#bt-run").addEventListener("click", runBatch);
  $("#bt-rows").addEventListener("click", function (e) { var b = e.target.closest(".lnk"); if (!b) return; var x = batchData[+b.getAttribute("data-i")]; $("#rp-dom").value = x.domain; $("#rp-target").value = "registrar"; renderReport(); navigate("report"); takeScreenshot(false); fetchRegistrar(x.domain, renderReport); });
  $("#bt-csv").addEventListener("click", function () {
    if (!batchData.length) { toast("Quét trước đã"); return; }
    var csv = "domain,risk,registrar,abuse,channel,via\n" + batchData.map(function (x) { return [x.domain, x.score, x.registrar, x.abuse, x.channel, x.via].join(","); }).join("\n");
    copy(csv, "Đã sao chép CSV kết quả");
  });
  $("#bt-sendmail").addEventListener("click", async function () {
    var targets = batchData.filter(function (x) { return x.via === "Email" && x.abuse && x.level !== "ok"; });
    if (!targets.length) { toast("Không có tên miền cần gửi email"); return; }
    if (!API_UP) { toast("Cần backend để gửi email"); return; }
    toast("Đang gửi " + targets.length + " tên miền qua hộp thư…");
    var r = await postJSON("/api/report/blast-bulk", {
      domains: targets.map(function (x) { return x.domain; }),
      brand: $("#rp-brand") ? $("#rp-brand").value : "",
    }).catch(function () { return null; });
    if (!r || !r.ok) { toast("Không gửi được — kiểm tra Hộp thư & Proxy"); return; }
    var sent = 0, total = 0;
    (r.results || []).forEach(function (x) { sent += x.sent || 0; total += x.total || 0; });
    toast("Đã gửi " + sent + "/" + total + " báo cáo cho " + r.domains + " tên miền");
  });
  $("#bt-queue").addEventListener("click", function () { var n = batchData.filter(function (x) { return x.via === "Cổng web"; }).length; toast("Đã xếp hàng " + n + " tên miền để duyệt thủ công"); });

  /* ================= MAIL POOL (hộp thư & proxy) ================= */
  var mpCache = [];
  function mpStatus(st) {
    var map = { ready: ["Sẵn sàng", "ok"], quota: ["Hết quota", "warn"], proxy_error: ["Proxy lỗi", "crit"], disabled: ["Đã tắt", "crit"], incomplete: ["Thiếu cấu hình", "warn"] };
    var v = map[st] || [st, "info"];
    return '<span class="badge b-' + v[1] + '">' + v[0] + '</span>';
  }
  function mpChan(c) { return c === "hosting" ? "hosting" : c === "registrar" ? "registrar" : "blocklist"; }
  function renderMailboxes() {
    var rows = $("#mp-rows"); if (!rows) return;
    if (!mpCache.length) {
      rows.innerHTML = '<tr><td colspan="6" style="color:var(--muted)">Chưa có hộp thư nào. Bấm “+ Thêm hộp thư” để thêm hộp đầu tiên.</td></tr>';
    } else {
      rows.innerHTML = mpCache.map(function (b) {
        var chans = (b.channels || []).map(function (c) { return '<span class="badge b-info" style="margin-right:4px">' + mpChan(c) + '</span>'; }).join("");
        return '<tr><td><b>' + esc(b.name) + '</b><br><span class="mono" style="color:var(--muted);font-size:.74rem">' + esc(b.email) + '</span></td>' +
          '<td>' + chans + '</td>' +
          '<td class="mono" style="font-size:.74rem">' + (b.proxy ? esc(b.proxy) : '—') + '</td>' +
          '<td class="tnum">' + b.sentToday + ' / ' + b.quota + '</td>' +
          '<td>' + mpStatus(b.status) + '</td>' +
          '<td style="text-align:right; white-space:nowrap">' +
          '<button class="lnk" data-mp-act="edit" data-id="' + b.id + '">Sửa</button> · ' +
          '<button class="lnk" data-mp-act="test" data-id="' + b.id + '">Test</button>' +
          (b.proxyFails > 0 ? ' · <button class="lnk" data-mp-act="reset" data-id="' + b.id + '">Bật proxy</button>' : '') +
          '</td></tr>';
      }).join("");
    }
    var total = mpCache.length;
    var on = mpCache.filter(function (b) { return b.enabled; }).length;
    var sent = mpCache.reduce(function (s, b) { return s + (b.sentToday || 0); }, 0);
    var cap = mpCache.reduce(function (s, b) { return s + (b.quota || 0); }, 0);
    $("#mp-stats").innerHTML = '<div class="stat"><div class="k">Hộp thư đang bật</div><div class="v tnum">' + on + ' / ' + total + '</div></div>' +
      '<div class="stat"><div class="k">Đã gửi hôm nay</div><div class="v tnum">' + sent + '</div></div>' +
      '<div class="stat"><div class="k">Hạn mức/ngày</div><div class="v tnum">' + cap + '</div></div>';
  }
  async function loadMailboxes() {
    var rows = $("#mp-rows"); if (!rows) return;
    if (!API_UP) { rows.innerHTML = '<tr><td colspan="6" style="color:var(--muted)">Cần backend để quản lý hộp thư.</td></tr>'; return; }
    try { var d = await getJSON("/api/mailboxes"); mpCache = d.mailboxes || []; renderMailboxes(); }
    catch (e) { rows.innerHTML = '<tr><td colspan="6" style="color:var(--crit)">Không tải được danh sách hộp thư (kiểm tra đăng nhập).</td></tr>'; }
  }
  function mpOpen(id) {
    var b = mpCache.filter(function (x) { return x.id === id; })[0] || null;
    $("#mp-formpanel").hidden = false;
    $("#mp-formtitle").textContent = b ? "Sửa hộp thư" : "Thêm hộp thư";
    $("#mp-id").value = b ? b.id : "";
    $("#mp-name").value = b ? b.name : "";
    $("#mp-email").value = b ? b.email : "";
    $("#mp-host").value = b ? b.host : "smtp.gmail.com";
    $("#mp-port").value = b ? b.port : 465;
    $("#mp-user").value = b ? b.user : "";
    $("#mp-pass").value = "";
    $("#mp-pass").placeholder = b ? "Để trống nếu không đổi" : "App password";
    $("#mp-from").value = b ? b.from : "";
    $("#mp-reply").value = b ? b.replyTo : "";
    $("#mp-proxy").value = "";
    $("#mp-proxy").placeholder = (b && b.hasProxy) ? ("Đang dùng " + b.proxy + " — nhập mới để đổi") : "socks5://user:pass@host:1080";
    $("#mp-quota").value = b ? b.quota : 40;
    $("#mp-ch-hosting").checked = b ? b.channels.indexOf("hosting") >= 0 : true;
    $("#mp-ch-registrar").checked = b ? b.channels.indexOf("registrar") >= 0 : true;
    $("#mp-ch-blocklist").checked = b ? b.channels.indexOf("blocklist") >= 0 : false;
    $("#mp-enabled").checked = b ? b.enabled : true;
    $("#mp-del").hidden = !b;
    $("#mp-formpanel").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  async function mpSave() {
    var id = $("#mp-id").value;
    var chans = [];
    if ($("#mp-ch-hosting").checked) chans.push("hosting");
    if ($("#mp-ch-registrar").checked) chans.push("registrar");
    if ($("#mp-ch-blocklist").checked) chans.push("blocklist");
    if (!chans.length) { toast("Chọn ít nhất một kênh phụ trách"); return; }
    var port = parseInt($("#mp-port").value || "465", 10);
    var payload = {
      id: id || undefined,
      name: $("#mp-name").value.trim(),
      email: $("#mp-email").value.trim(),
      host: $("#mp-host").value.trim(),
      port: port,
      secure: port === 465,
      starttls: port !== 465,
      user: $("#mp-user").value.trim(),
      from: $("#mp-from").value.trim(),
      replyTo: $("#mp-reply").value.trim(),
      quota: parseInt($("#mp-quota").value || "40", 10),
      channels: chans,
      enabled: $("#mp-enabled").checked,
    };
    var pw = $("#mp-pass").value; if (pw) payload.pass = pw;
    var px = $("#mp-proxy").value.trim();
    if (px) payload.proxy = px; else if (!id) payload.proxy = "";
    var r = await postJSON("/api/mailboxes", payload).catch(function () { return null; });
    if (r && r.ok) { toast("Đã lưu hộp thư"); $("#mp-formpanel").hidden = true; loadMailboxes(); }
    else toast((r && r.error) || "Lưu thất bại — kiểm tra lại thông tin");
  }
  $("#mp-add").addEventListener("click", function () { mpOpen(null); });
  $("#mp-formclose").addEventListener("click", function () { $("#mp-formpanel").hidden = true; });
  $("#mp-save").addEventListener("click", mpSave);
  $("#mp-test").addEventListener("click", async function () {
    var id = $("#mp-id").value;
    if (!id) { toast("Lưu hộp thư trước rồi mới kiểm tra được"); return; }
    toast("Đang kiểm tra kết nối SMTP…");
    var r = await postJSON("/api/mailboxes/test", { id: id }).catch(function () { return null; });
    if (r && r.ok) toast("Kết nối OK — đăng nhập thành công");
    else toast("Lỗi: " + ((r && (r.error || (r.mailbox && r.mailbox.lastError))) || "không kết nối được"));
    loadMailboxes();
  });
  $("#mp-del").addEventListener("click", async function () {
    var id = $("#mp-id").value;
    if (!id) return;
    if (!confirm("Xoá hộp thư này?")) return;
    await delJSON("/api/mailboxes/" + encodeURIComponent(id)).catch(function () {});
    $("#mp-formpanel").hidden = true; toast("Đã xoá hộp thư"); loadMailboxes();
  });
  $("#mp-rows").addEventListener("click", async function (e) {
    var b = e.target.closest("[data-mp-act]"); if (!b) return;
    var act = b.getAttribute("data-mp-act"), id = b.getAttribute("data-id");
    if (act === "edit") return mpOpen(id);
    if (act === "test") {
      toast("Đang kiểm tra…");
      var r = await postJSON("/api/mailboxes/test", { id: id }).catch(function () { return null; });
      toast(r && r.ok ? "Kết nối OK" : ("Lỗi: " + ((r && r.error) || "không kết nối được")));
      return loadMailboxes();
    }
    if (act === "reset") {
      await postJSON("/api/mailboxes/reset-proxy", { id: id }).catch(function () {});
      toast("Đã bật lại proxy"); return loadMailboxes();
    }
  });

  /* ================= TELEGRAM ================= */

  // Hiển thị bot Telegram thật đang dùng (lấy từ server), để người dùng biết nhắn cho bot nào.
  async function loadTgStatus() {
    var box = $("#tg-status"); if (!box) return;
    var r = null;
    try { r = await getJSON("/api/telegram/info"); } catch (e) {}
    if (r && r.ok && r.username) {
      box.innerHTML = '<div>' + t("Bot đang dùng:") + ' <b>@' + esc(r.username) + '</b> &nbsp;<a href="https://t.me/' + encodeURIComponent(r.username) +
        '" target="_blank" rel="noopener">' + t("Mở bot ↗") + '</a><br><span style="color:var(--muted); font-size:.8rem">' +
        t("Đây là bot gửi cảnh báo và nhận lệnh. Mở bot, bấm Start rồi gõ /help để bắt đầu.") + '</span></div>';
    } else {
      box.innerHTML = '<div>' + t("Chưa kết nối được bot Telegram — kiểm tra TELEGRAM_BOT_TOKEN trên server.") + '</div>';
    }
  }

  /* ================= ASSISTANT ================= */
  $("#t-sample").addEventListener("click", function () { $("#ai-input").value = "Các site đang giả mạo thương hiệu của tôi:\nbrand-verify.vn\nfake-brand-login.com\n\nHãy tra nhà cung cấp và soạn đơn báo cáo phù hợp."; });
  $("#t-run").addEventListener("click", function () {
    var txt = ($("#ai-input").value || "").trim(); if (!txt) { toast("Nhập tên miền hoặc nội dung trước"); return; }
    var doms = (txt.match(/[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi) || []).slice(0, 6); if (!doms.length) doms = ["brand-verify.vn"];
    var plan = $("#ai-plan"); plan.hidden = false;
    var cards = doms.map(function (dm) { var reg = regFor(dm); return '<div class="target"><div class="t-dom">' + dm + '</div><dl class="kv"><dt>Registrar</dt><dd>' + reg.name + '</dd><dt>Abuse</dt><dd>' + reg.abuse + '</dd><dt>Đề xuất</dt><dd>Báo cáo registrar + Safe Browsing</dd></dl></div>'; }).join("");
    plan.innerHTML = '<div class="bubble-u">' + txt.replace(/</g, "&lt;") + '</div><div class="bubble-b"><div class="rb"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="8" width="16" height="12" rx="2"/><path d="M12 8V4M9 2h6M9 14h.01M15 14h.01"/></svg></div><div class="body"><div><h4 style="font-size:.92rem">Kế hoạch báo cáo</h4><p style="color:var(--muted); font-size:.78rem; margin:4px 0 0">Đã phân tích ' + doms.length + ' tên miền.</p></div>' + cards + '<button class="btn primary" id="ai-go" style="justify-content:center">Quét hàng loạt →</button></div></div>';
    plan.scrollIntoView({ behavior: "smooth" });
    $("#ai-go").addEventListener("click", function () { $("#bt-list").value = doms.join("\n"); navigate("batch"); runBatch(); });
  });
  /* ================= GIÁM SÁT THƯƠNG HIỆU (chiến dịch) ================= */
  var campaigns = [], brandStatus = {};
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

  async function loadCampaigns() {
    if (!API_UP) { renderBrandOffline(); return; }
    try {
      var d = await getJSON("/api/campaigns");
      campaigns = (d && d.campaigns) || [];
      brandStatus = (d && d.status) || {};
      renderBrand();
    } catch (e) { renderBrandOffline(); }
  }
  function renderBrandOffline() {
    $("#brand-status").innerHTML = "⚠ Cần backend online để quản lý chiến dịch giám sát. (Đang chạy dữ liệu mẫu)";
    $("#brand-list").innerHTML = "";
  }
  function renderBrand() {
    var s = brandStatus;
    var bits = [];
    bits.push("Nguồn tìm kiếm: " + (s.serp ? ("<b style='color:var(--ok)'>" + (s.serpProvider || "đã bật") + "</b>") : "<b style='color:var(--warn)'>chưa cấu hình</b>"));
    bits.push("Telegram: " + (s.telegram ? "<b style='color:var(--ok)'>đã bật</b>" : "<b style='color:var(--warn)'>chưa cấu hình</b>"));
    bits.push("AI soạn đơn: " + (s.ai ? "<b style='color:var(--ok)'>đã bật</b>" : "–"));
    bits.push("Chu kỳ quét: mỗi <b>" + (s.intervalMin || 60) + "</b> phút");
    $("#brand-status").innerHTML = bits.join(" &nbsp;·&nbsp; ");

    $("#b-camp").textContent = campaigns.length;
    var kw = 0, fd = 0;
    campaigns.forEach(function (c) { kw += (c.keywords || []).length; fd += (c.findings || []).length; });
    $("#b-kw").textContent = kw; $("#b-find").textContent = fd;

    if (!campaigns.length) { $("#brand-list").innerHTML = '<div class="note">' + t("Chưa có chiến dịch nào. Bấm “+ Thêm chiến dịch” để bắt đầu.") + '</div>'; applyI18n(); return; }
    $("#brand-list").innerHTML = campaigns.map(campaignCard).join("");
    applyI18n();
  }
  function campaignCard(c) {
    var findings = (c.findings || []);
    var head = '<div class="panel" style="background:var(--bg); margin-bottom:14px" data-cmp="' + c.id + '"><div class="pbody">' +
      '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap">' +
      '<div><h4 style="font-size:.95rem; margin-bottom:4px">' + esc(c.name) +
      (c.active === false ? ' <span class="badge b-warn">Tạm tắt</span>' : ' <span class="badge b-ok">Đang theo dõi</span>') +
      (c.useAI ? ' <span class="badge b-info">AI</span>' : '') + '</h4>' +
      '<div style="color:var(--muted); font-size:.8rem">🌐 ' + (c.country || "vn").toUpperCase() + ' · ' + (c.keywords || []).length + ' từ khoá · ' + (c.whitelist || []).length + ' domain whitelist · ' +
      (c.lastRun ? ("quét gần nhất: " + new Date(c.lastRun).toLocaleString("vi-VN")) : "chưa quét") + '</div></div>' +
      '<div style="display:flex; gap:7px; flex-wrap:wrap">' +
      '<button class="btn" data-act="run" data-id="' + c.id + '">Quét ngay</button>' +
      '<button class="btn ghost" data-act="testtg" data-id="' + c.id + '">Test Telegram</button>' +
      '<button class="btn ghost" data-act="edit" data-id="' + c.id + '">Sửa</button>' +
      '<button class="btn ghost" data-act="del" data-id="' + c.id + '">Xoá</button>' +
      '</div></div>';
    var body;
    if (!findings.length) {
      body = '<div class="note" style="margin-top:12px">Chưa phát hiện domain lạ nào trên trang 1. ✓</div>';
    } else {
      body = '<div class="tbl-wrap" style="margin-top:12px"><table><thead><tr><th>Domain lạ</th><th>Từ khoá</th><th>Vị trí</th><th>Phát hiện</th><th>Trạng thái</th><th style="text-align:right">Thao tác</th></tr></thead><tbody>' +
        findings.map(function (f) {
          return '<tr><td class="mono" style="font-weight:600; color:var(--crit)">' + esc(f.domain) + '</td>' +
            '<td style="color:var(--muted)">' + esc(f.keyword) + '</td>' +
            '<td class="tnum">#' + (f.position || "?") + '</td>' +
            '<td style="color:var(--muted); font-size:.8rem">' + (f.firstSeen ? new Date(f.firstSeen).toLocaleDateString("vi-VN") : "—") + '</td>' +
            '<td><span class="badge b-' + (f.status === "sent" || f.status === "done" ? "ok" : f.status === "ignored" || f.status === "no-email" ? "warn" : "crit") + '">' + (f.status === "sent" ? "Đã gửi" : f.status === "done" ? "Đã xử lý" : f.status === "ignored" ? "Bỏ qua" : f.status === "no-email" ? "Chưa có email" : "Mới") + '</span></td>' +
            '<td style="text-align:right; white-space:nowrap">' +
            '<button class="lnk" data-act="draft" data-id="' + c.id + '" data-key="' + encodeURIComponent(f.key) + '">Xem đơn</button> · ' +
            '<button class="lnk" data-act="ignore" data-id="' + c.id + '" data-key="' + encodeURIComponent(f.key) + '">Bỏ qua</button>' +
            '</td></tr>' +
            '<tr class="draft-row" data-key="' + encodeURIComponent(f.key) + '" hidden><td colspan="7"><textarea class="inp mono" rows="10" readonly>' + esc(f.draft || "(chưa soạn được đơn)") + '</textarea>' +
            '<div style="margin-top:8px"><button class="btn draft-copy">Sao chép đơn</button></div></td></tr>';
        }).join("") + '</tbody></table></div>';
    }
    return head + body + '</div></div>';
  }

  // Thành phố theo từng quốc gia (value = chuỗi location cho SerpApi "City,Country").
  var CITY_BY_COUNTRY = {
    vn: [["Hanoi,Vietnam", "Hà Nội"], ["Ho Chi Minh City,Vietnam", "TP. Hồ Chí Minh"], ["Da Nang,Vietnam", "Đà Nẵng"], ["Hai Phong,Vietnam", "Hải Phòng"], ["Can Tho,Vietnam", "Cần Thơ"], ["Bien Hoa,Vietnam", "Biên Hòa"], ["Nha Trang,Vietnam", "Nha Trang"], ["Hue,Vietnam", "Huế"], ["Vung Tau,Vietnam", "Vũng Tàu"]],
    th: [["Bangkok,Thailand", "Bangkok"], ["Chiang Mai,Thailand", "Chiang Mai"]],
    id: [["Jakarta,Indonesia", "Jakarta"], ["Surabaya,Indonesia", "Surabaya"]],
    ph: [["Manila,Philippines", "Manila"], ["Cebu City,Philippines", "Cebu City"]],
    my: [["Kuala Lumpur,Malaysia", "Kuala Lumpur"], ["George Town,Malaysia", "George Town"]],
    kh: [["Phnom Penh,Cambodia", "Phnom Penh"]],
    la: [["Vientiane,Laos", "Vientiane"]],
    sg: [["Singapore", "Singapore"]],
    jp: [["Tokyo,Japan", "Tokyo"], ["Osaka,Japan", "Osaka"]],
    kr: [["Seoul,South Korea", "Seoul"], ["Busan,South Korea", "Busan"]],
    tw: [["Taipei,Taiwan", "Taipei"]],
    us: [["New York,New York,United States", "New York"], ["Los Angeles,California,United States", "Los Angeles"]],
    au: [["Sydney,Australia", "Sydney"], ["Melbourne,Australia", "Melbourne"]],
    gb: [["London,United Kingdom", "London"], ["Manchester,United Kingdom", "Manchester"]],
    in: [["Mumbai,India", "Mumbai"], ["Delhi,India", "Delhi"]],
  };
  function populateCities(country, selected) {
    var sel = $("#bf-city"); if (!sel) return;
    var cities = CITY_BY_COUNTRY[country] || [];
    var html = '<option value="">' + (LANG === "en" ? "Whole country" : "Toàn quốc (cả nước)") + '</option>';
    cities.forEach(function (c) { html += '<option value="' + c[0] + '">' + c[1] + '</option>'; });
    sel.innerHTML = html;
    sel.value = selected || "";
  }

  // Form thêm/sửa
  function openForm(c) {
    $("#brand-form").hidden = false;
    $("#bf-title").textContent = c ? ("Sửa: " + c.name) : "Chiến dịch mới";
    $("#bf-id").value = c ? c.id : "";
    $("#bf-name").value = c ? c.name : "";
    $("#bf-target").value = c ? (c.reportTarget || "registrar") : "registrar";
    $("#bf-country").value = c ? (c.country || "vn") : "vn";
    populateCities($("#bf-country").value, c ? (c.city || "") : "");
    $("#bf-brandmatch").checked = c ? !!c.brandMatchOnly : false;
    $("#bf-keywords").value = c ? (c.keywords || []).join("\n") : "";
    $("#bf-brandterms").value = c ? (c.brandTerms || []).join("\n") : "";
    $("#bf-whitelist").value = c ? (c.whitelist || []).join("\n") : "";
    $("#bf-exclude").value = c ? (c.excludeDomains || []).join("\n") : "";
    $("#bf-telegram").value = c ? (c.telegramChatId || "") : "";
    $("#bf-ai").checked = c ? !!c.useAI : false;
    $("#bf-active").checked = c ? c.active !== false : true;
    $("#brand-form").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function closeForm() { $("#brand-form").hidden = true; }
  $("#brand-add").addEventListener("click", function () {
    if (!API_UP) { toast("Cần backend online để tạo chiến dịch"); return; }
    openForm(null);
  });
  $("#bf-cancel").addEventListener("click", closeForm);
  if ($("#bf-country")) $("#bf-country").addEventListener("change", function () { populateCities(this.value, ""); });
  $("#bf-save").addEventListener("click", async function () {
    var name = ($("#bf-name").value || "").trim();
    if (!name) { toast("Nhập tên brand/chiến dịch"); return; }
    var payload = {
      name: name,
      keywords: $("#bf-keywords").value,
      country: $("#bf-country").value,
      city: $("#bf-city").value,
      brandMatchOnly: $("#bf-brandmatch").checked,
      brandTerms: $("#bf-brandterms").value,
      whitelist: $("#bf-whitelist").value,
      excludeDomains: $("#bf-exclude").value,
      telegramChatId: ($("#bf-telegram").value || "").trim(),
      reportTarget: $("#bf-target").value,
      useAI: $("#bf-ai").checked,
      active: $("#bf-active").checked,
    };
    var id = $("#bf-id").value;
    try {
      var r = id ? await putJSON("/api/campaigns/" + id, payload) : await postJSON("/api/campaigns", payload);
      if (r && (r.ok || r.campaign)) { toast(id ? "Đã lưu thay đổi" : "Đã tạo chiến dịch"); closeForm(); await loadCampaigns(); }
      else toast("Lỗi: " + ((r && (r.error || r.reason)) || "?"));
    } catch (e) { toast("Lỗi mạng khi lưu"); }
  });

  // Uỷ quyền sự kiện cho danh sách chiến dịch
  $("#brand-list").addEventListener("click", async function (e) {
    var btn = e.target.closest("[data-act]"); if (!btn) return;
    var act = btn.getAttribute("data-act"), id = btn.getAttribute("data-id");
    if (act === "draft-copy") return;
    if (act === "edit") { var c = campaigns.find(function (x) { return x.id === id; }); if (c) openForm(c); return; }
    if (act === "del") {
      var c2 = campaigns.find(function (x) { return x.id === id; });
      if (!confirm("Xoá chiến dịch “" + (c2 ? c2.name : "") + "”?")) return;
      try { await delJSON("/api/campaigns/" + id); toast("Đã xoá"); await loadCampaigns(); } catch (er) { toast("Lỗi khi xoá"); }
      return;
    }
    if (act === "run") {
      if (!brandStatus.serp) { toast("Chưa cấu hình nguồn tìm kiếm (Google CSE / SerpAPI) ở backend"); return; }
      btn.disabled = true; var old = btn.textContent; btn.textContent = "Đang quét...";
      try {
        var r = await postJSON("/api/campaigns/" + id + "/run", {});
        if (r && r.ok) {
          var n = (r.result && r.result.newFindings && r.result.newFindings.length) || 0;
          var er2 = (r.result && r.result.errors && r.result.errors.length) || 0;
          toast(n ? ("Phát hiện " + n + " domain lạ mới!") : ("Quét xong, không có domain lạ mới" + (er2 ? " (" + er2 + " từ khoá lỗi)" : "")));
          await loadCampaigns();
        } else toast("Quét lỗi: " + ((r && r.error) || "?"));
      } catch (er) { toast("Lỗi mạng khi quét"); }
      finally { btn.disabled = false; btn.textContent = old; }
      return;
    }
    if (act === "testtg") {
      btn.disabled = true; var o = btn.textContent; btn.textContent = "Đang gửi...";
      try { var tr = await postJSON("/api/campaigns/" + id + "/test-telegram", {}); toast(tr && tr.ok ? "Đã gửi test — kiểm tra Telegram" : ("Lỗi: " + ((tr && tr.reason) || "?"))); }
      catch (er) { toast("Lỗi mạng"); }
      finally { btn.disabled = false; btn.textContent = o; }
      return;
    }
    if (act === "draft") {
      var card = btn.closest("[data-cmp]"); var key = btn.getAttribute("data-key");
      var row = card.querySelector('.draft-row[data-key="' + key + '"]');
      if (row) row.hidden = !row.hidden;
      return;
    }
    if (act === "ignore") {
      var key2 = decodeURIComponent(btn.getAttribute("data-key"));
      try { await postJSON("/api/campaigns/" + id + "/finding", { key: key2, status: "ignored" }); await loadCampaigns(); } catch (er) {}
      return;
    }
  });
  // Nút sao chép đơn trong hàng draft
  $("#brand-list").addEventListener("click", function (e) {
    var cp = e.target.closest(".draft-copy"); if (!cp) return;
    var ta = cp.closest("td").querySelector("textarea"); if (ta) copy(ta.value, "Đã sao chép đơn báo cáo");
  });

  /* ---------- status badge (live vs sample) ---------- */
  var pill = $(".pill");
  function badge(live) {
    if (!pill) return;
    if (live) { pill.innerHTML = '<span class="dot"></span>Dữ liệu trực tiếp'; pill.style.color = "var(--ok)"; }
  }

  /* ---------- boot ---------- */
  async function boot() {
    try { var h = await getJSON("/api/health"); API_UP = !!(h && h.ok); FEATURES = h.features || FEATURES; } catch (e) { API_UP = false; }
    if (pill) {
      if (!API_UP) pill.innerHTML = '<span class="dot" style="background:var(--warn)"></span>Dữ liệu mẫu (API offline)';
      else pill.innerHTML = '<span class="dot"></span>Backend online · VT:' + (FEATURES.vt ? "✓" : "–") + ' SB:' + (FEATURES.sb ? "✓" : "–") + ' US:' + (FEATURES.urlscan ? "✓" : "–") + ' SMTP:' + (FEATURES.smtp ? "✓" : "–") + ' AI:' + (FEATURES.ai ? "✓" : "–");
    }
    runRecon(); runVT(); runUH(); runSB(); runSH(); runTR(); renderReport(); renderDispute(); renderCases(); loadCampaigns();
  }

  /* ================= AUTH (đăng nhập nhiều người) ================= */
  var CURRENT_USER = null;
  function show(el, on, mode) { var e = $(el); if (!e) return; if (on) { e.hidden = false; e.removeAttribute("hidden"); e.style.display = mode || "flex"; } else { e.style.display = "none"; } }
  async function initAuth() {
    var me = null;
    // Dùng fetch trực tiếp (getJSON ném lỗi khi 401, sẽ nuốt mất trạng thái needLogin)
    try { me = await fetch("/api/auth/me", { headers: { accept: "application/json" } }).then(function (r) { return r.json(); }); } catch (e) {}
    // Chưa đăng nhập: /auth/me trả 401 {needLogin:true} HOẶC {enabled:true,user:null}
    if (me && (me.needLogin || (me.enabled && !me.user))) { show("#login-overlay", true); return; }
    CURRENT_USER = me && me.user ? me.user : null;
    if (CURRENT_USER) {
      show("#user-chip", true);
      $("#acct-name").textContent = CURRENT_USER.name || CURRENT_USER.username;
    }
    boot();
  }
  async function doLogin() {
    var u = ($("#login-user").value || "").trim(), p = $("#login-pass").value || "";
    $("#login-err").textContent = "";
    if (!u || !p) { $("#login-err").textContent = "Nhập tài khoản và mật khẩu"; return; }
    try {
      var r = await postJSON("/api/auth/login", { username: u, password: p });
      if (r && r.ok) { show("#login-overlay", false); location.reload(); }
      else $("#login-err").textContent = (r && r.error) || "Đăng nhập thất bại";
    } catch (e) { $("#login-err").textContent = "Lỗi mạng"; }
  }
  if ($("#login-btn")) $("#login-btn").addEventListener("click", doLogin);
  if ($("#login-pass")) $("#login-pass").addEventListener("keydown", function (e) { if (e.key === "Enter") doLogin(); });
  // Chuyển qua lại Đăng nhập / Đăng ký
  if ($("#to-reg")) $("#to-reg").addEventListener("click", function (e) { e.preventDefault(); show("#login-box", false); show("#reg-box", true, "block"); });
  if ($("#to-login")) $("#to-login").addEventListener("click", function (e) { e.preventDefault(); show("#reg-box", false); show("#login-box", true, "block"); });
  async function doRegister() {
    var email = ($("#reg-email").value || "").trim(), name = ($("#reg-name").value || "").trim(), pass = $("#reg-pass").value || "";
    $("#reg-err").textContent = "";
    if (!email || !pass) { $("#reg-err").textContent = "Nhập email và mật khẩu"; return; }
    try {
      var r = await postJSON("/api/auth/register", { email: email, name: name, password: pass });
      if (r && r.ok) { location.reload(); }
      else $("#reg-err").textContent = (r && r.reason) || "Đăng ký thất bại";
    } catch (e) { $("#reg-err").textContent = "Lỗi mạng"; }
  }
  if ($("#reg-btn")) $("#reg-btn").addEventListener("click", doRegister);
  if ($("#reg-pass")) $("#reg-pass").addEventListener("keydown", function (e) { if (e.key === "Enter") doRegister(); });
  if ($("#logout-btn")) $("#logout-btn").addEventListener("click", async function () { try { await postJSON("/api/auth/logout", {}); } catch (e) {} location.reload(); });

  // ----- Tài khoản modal -----
  function openAcct() {
    if (!CURRENT_USER) return;
    $("#acct-sub").textContent = CURRENT_USER.username + " · " + (CURRENT_USER.email || "(chưa có email)") + " · " + CURRENT_USER.role;
    $("#sm-from").value = ""; $("#sm-host").value = ""; $("#sm-port").value = ""; $("#sm-user").value = ""; $("#sm-pass").value = "";
    show("#admin-users", CURRENT_USER.role === "admin", "block");
    if (CURRENT_USER.role === "admin") loadUsers();
    show("#acct-overlay", true);
  }
  if ($("#acct-btn")) $("#acct-btn").addEventListener("click", openAcct);
  if ($("#acct-close")) $("#acct-close").addEventListener("click", function () { show("#acct-overlay", false); });
  if ($("#sm-save")) $("#sm-save").addEventListener("click", async function () {
    var smtp = { host: $("#sm-host").value.trim(), port: $("#sm-port").value.trim() || "465", user: $("#sm-user").value.trim(), pass: $("#sm-pass").value, from: $("#sm-from").value.trim() };
    if (!smtp.host || !smtp.user || !smtp.pass) { toast("Cần host + user + pass"); return; }
    var r = await postJSON("/api/auth/smtp", { smtp: smtp });
    toast(r && r.ok ? "Đã lưu SMTP cá nhân" : ("Lỗi: " + ((r && r.reason) || "?")));
  });
  if ($("#sm-clear")) $("#sm-clear").addEventListener("click", async function () {
    var r = await postJSON("/api/auth/smtp", { smtp: null });
    toast(r && r.ok ? "Đã xoá SMTP cá nhân (dùng SMTP chung)" : "Lỗi");
  });
  async function loadUsers() {
    try {
      var d = await getJSON("/api/users");
      var rows = (d && d.users) || [];
      $("#users-rows").innerHTML = rows.map(function (u) {
        return '<tr><td class="mono">' + esc(u.username) + '</td><td>' + esc(u.name || "") + '</td><td style="color:var(--muted)">' + esc(u.email || "") + '</td><td>' + esc(u.role) + '</td>' +
          '<td style="text-align:right"><button class="lnk" data-del="' + esc(u.username) + '">Xoá</button></td></tr>';
      }).join("");
      applyI18n();
    } catch (e) {}
  }
  if ($("#users-rows")) $("#users-rows").addEventListener("click", async function (e) {
    var b = e.target.closest("[data-del]"); if (!b) return;
    if (!confirm("Xoá user " + b.getAttribute("data-del") + "?")) return;
    try { await delJSON("/api/users/" + encodeURIComponent(b.getAttribute("data-del"))); toast("Đã xoá"); loadUsers(); } catch (er) { toast("Lỗi"); }
  });
  if ($("#nu-save")) $("#nu-save").addEventListener("click", async function () {
    var payload = { username: $("#nu-user").value.trim(), name: $("#nu-name").value.trim(), email: $("#nu-email").value.trim(), password: $("#nu-pass").value, role: $("#nu-role").value };
    if (!payload.username) { toast("Nhập tài khoản"); return; }
    var r = await postJSON("/api/users", payload);
    if (r && r.ok) { toast("Đã lưu user"); $("#nu-user").value = ""; $("#nu-name").value = ""; $("#nu-email").value = ""; $("#nu-pass").value = ""; loadUsers(); }
    else toast("Lỗi: " + ((r && (r.reason || r.error)) || "?"));
  });


  /* ================= GIÁM SÁT WEBSITE ================= */
  Object.assign(EN, {
    "Giám sát domain": "Domain monitoring",
    "Theo dõi các website hợp lệ của công ty. Hệ thống tự kiểm tra định kỳ: bị Google gắn cờ “Dangerous site” (trang đỏ trên Chrome), có mã độc chuyển hướng/cloaking, hoặc không truy cập được. Có thay đổi là báo Telegram.": "Watch your company's legitimate websites. The system checks them on a schedule: flagged by Google as a “Dangerous site” (Chrome's red warning), malicious redirects/cloaking code, or unreachable. Any change triggers a Telegram alert.",
    "Quét tất cả ngay": "Scan all now", "Tải CSV": "Download CSV",
    "Tổng domain": "Total domains", "Bị Google gắn cờ": "Flagged by Google", "Nghi mã độc": "Suspected malware",
    "Không truy cập": "Unreachable", "Bình thường": "Healthy", "Thêm domain": "Add domains",
    "Dán danh sách tên miền (mỗi dòng một tên, hoặc cách nhau bằng dấu phẩy — copy cả cột từ Excel cũng được)": "Paste domains (one per line or comma-separated — a whole column copied from Excel works too)",
    "Nhóm / thương hiệu (tuỳ chọn)": "Group / brand (optional)", "VD: Bất động sản": "e.g. Real estate",
    "Thêm vào giám sát": "Add to monitoring", "Thêm & quét ngay": "Add & scan now", "Danh sách (": "Domains (", "Tìm domain hoặc nhóm...": "Search domain or group...",
    "Tên miền": "Domain", "Nhóm": "Group", "Trạng thái": "Status", "Chi tiết": "Details", "Kiểm tra lúc": "Checked at", "Thao tác": "Actions",
    "Khi một domain bị gắn cờ: mở Search Console › Vấn đề bảo mật để xem URL mẫu, dọn mã độc trước rồi mới bấm “Yêu cầu xem xét”. Kháng khi chưa dọn, Google gắn cờ lại và có thể khoá kháng cáo 30 ngày.": "When a domain is flagged: open Search Console › Security issues to see sample URLs, clean the malware first, then click “Request review”. Appealing before cleaning gets the site re-flagged and can lock appeals for 30 days.",
    "Gắn cờ": "Flagged", "Mã độc?": "Malware?", "Chờ quét": "Pending", "OK": "OK",
    "Kiểm tra": "Check", "Lịch sử": "History", "Xoá": "Delete", "Đã thêm": "Added", "domain mới": "new domain(s)",
    "đã có sẵn": "already listed", "Không có tên miền hợp lệ": "No valid domains", "Đang quét nền — kết quả tự cập nhật": "Scanning in the background — results update automatically",
    "Đang quét...": "Scanning...", "Chưa có domain nào. Dán danh sách ở trên để bắt đầu.": "No domains yet. Paste a list above to get started.",
    "Không có domain nào khớp bộ lọc.": "No domains match this filter.", "Chưa có lịch sử thay đổi.": "No status changes yet.",
    "Google Safe Browsing: đã bật": "Google Safe Browsing: on", "Google Safe Browsing: CHƯA cấu hình SAFEBROWSING_API_KEY": "Google Safe Browsing: SAFEBROWSING_API_KEY not configured",
    "Telegram: đã bật": "Telegram: on", "Telegram: chưa cấu hình": "Telegram: not configured",
    "Tự quét mỗi": "Auto-scan every", "phút": "min", "Lần quét gần nhất": "Last scan", "chưa quét": "never",
    "Đang quét": "Scanning", "Xoá domain": "Remove domain", "khỏi giám sát?": "from monitoring?",
    "Chuyển hướng sang": "Redirects to", "Mã nghi vấn": "Suspicious code", "Không tải được": "Failed to load",
    "Đã kiểm tra": "Checked", "từ": "since",
    "Nhật ký quét": "Scan log", "Sao chép kết quả": "Copy results", "Không có dữ liệu để sao chép": "Nothing to copy",
    "Đã sao chép": "Copied", "dòng — dán vào Google Sheets/Excel": "rows — paste into Google Sheets/Excel", "Bắt đầu sự cố": "Issue since", "Lần quét": "Scan", "Mới nhất (hiện tại)": "Latest (current)", "Kết quả quét (": "Scan results (",
    "Đang xem kết quả lần quét lúc": "Viewing results of the scan at", "Về kết quả mới nhất": "Back to latest results",
    "Thay đổi trong lần quét này": "Changes in this scan", "Thay đổi ở lần quét gần nhất": "Changes in the latest scan", "kiểm tra": "check", "Telegram: tắt (chỉ xem trên web)": "Telegram: off (web only)",
    "Nhận cảnh báo qua Telegram (Chat ID riêng của tài khoản bạn — để trống nếu chỉ xem trên web)": "Telegram alerts (your account's own Chat ID — leave empty to view on the web only)",
    "Lưu": "Save", "Gửi thử": "Send test", "Đã lưu": "Saved", "Đã gửi tin thử — kiểm tra Telegram": "Test sent — check Telegram",
    "Lấy Chat ID: nhắn": "Get your Chat ID: send", "cho bot Telegram của Raccoon. Mỗi tài khoản chỉ nhận cảnh báo cho domain của chính mình.": "to Raccoon's Telegram bot. Each account only gets alerts for its own domains.", "Kết quả từng lượt quét và các domain thay đổi trạng thái, giống nội dung bot Telegram gửi.": "Results of each scan and every domain that changed status — the same content the Telegram bot sends.",
    "Đang quét…": "Scanning…", "Đang hỏi Google Safe Browsing…": "Asking Google Safe Browsing…", "Đang kiểm tra": "Checking",
    "Chưa có lượt quét nào. Bấm “Quét tất cả ngay” để bắt đầu.": "No scans yet. Click “Scan all now” to start.",
    "Tự động": "Automatic", "Bot Telegram": "Telegram bot", "Quét bởi": "Run by", "giây": "s",
    "Thay đổi trạng thái": "Status changes", "Domain đang có vấn đề": "Domains with problems", "Không có thay đổi so với lượt trước.": "No changes since the previous scan.",
    "Không có domain nào gặp vấn đề.": "No domains have problems.", "Telegram: đã gửi": "Telegram: sent", "Telegram: gửi lỗi": "Telegram: failed", "Telegram: không cần gửi": "Telegram: nothing to send",
    "Lỗi Safe Browsing": "Safe Browsing error", "thay đổi": "changes", "vấn đề": "problems", "Trỏ về": "Points to", "không chuyển hướng": "no redirect",
    "Chấp nhận đích": "Accept target", "Đã chấp nhận domain đích": "Target domain accepted",
    "Googlebot đến": "Googlebot lands on", "Googlebot và khách bị đưa tới 2 nơi khác nhau": "Googlebot and visitors land on different sites", "chưa rõ": "unknown"
  });

  var swSites = [], swStatus = {}, swFilter = "all", swPoll = null;
  function swLabel(st) {
    return st === "flagged" ? '<span class="badge b-crit">' + t("Gắn cờ") + '</span>' :
      st === "suspicious" ? '<span class="badge b-ok">' + t("OK") + '</span>' :
      st === "down" ? '<span class="badge" style="background:var(--raised); color:var(--muted)">' + t("Không truy cập") + '</span>' :
      st === "ok" ? '<span class="badge b-ok">' + t("OK") + '</span>' :
      '<span class="badge b-info">' + t("Chờ quét") + '</span>';
  }
  function swDetail(s) {
    var parts = [];
    (s.threats || []).forEach(function (x) { parts.push("Google: " + x); });
    var seen = {};
    (s.detail || []).forEach(function (d) {
      if (d.type === "redirect") {
        var hv = d.value; try { hv = new URL(String(d.value).split(" | ")[0]).hostname; } catch (e) {}
        if (d.via === "Googlebot ≠ khách") { parts.push(t("Googlebot và khách bị đưa tới 2 nơi khác nhau")); return; }
        if (seen[hv]) { seen[hv].push(d.via); return; }
        seen[hv] = [d.via]; parts.push({ host: hv, vias: seen[hv] });
        return;
      }
      else if (d.type === "code") parts.push(t("Mã nghi vấn") + ": " + d.value + " (" + d.via + ")");
      else if (d.type === "down") parts.push(t("Không tải được") + " (" + d.value + ")");
    });
    return parts.map(function (x) {
      return typeof x === "string" ? x : t("Chuyển hướng sang") + " " + x.host + " (" + x.vias.join(" + ") + ")";
    });
  }
  function swTarget(s) {
    if (!s.target) return '<span class="same">' + t("chưa rõ") + '</span>';
    var h = "", path = "";
    try { var u = new URL(s.target); h = u.hostname; path = u.pathname === "/" ? "" : u.pathname; } catch (e) { h = s.target; }
    var bare = function (x) { return String(x || "").toLowerCase().replace(/^www\./, ""); };
    var out = bare(h) === bare(s.domain)
      ? '<span class="same">' + esc(h + path) + ' · ' + t("không chuyển hướng") + '</span>'
      : '<span class="ext">→&nbsp;' + esc(h + path) + '</span>';
    if (s.targetBot) { var hb = s.targetBot; try { hb = new URL(s.targetBot).hostname; } catch (e) {} out += '<span class="bot">' + t("Googlebot đến") + ': ' + esc(hb) + '</span>'; }
    return out;
  }
  function swFmtShort(iso) {
    if (!iso) return "—";
    var d = new Date(iso), p = function (n) { return (n < 10 ? "0" : "") + n; };
    return p(d.getHours()) + ":" + p(d.getMinutes()) + "<br>" + p(d.getDate()) + "/" + p(d.getMonth() + 1);
  }
  function swFmt(iso) { return iso ? new Date(iso).toLocaleString(LANG === "en" ? "en-GB" : "vi-VN") : "—"; }
  function swRender() {
    if (!$("#sw-rows")) return;
    var past = !!(swView && swViewRun);
    var liveSum = (swStatus && swStatus.summary) || {};
    var sum = past ? (swViewRun.summary || {}) : liveSum;
    var src = past ? (swViewRun.rows || []) : swSites;
    $("#sw-n-all").textContent = src.length;
    ["flagged", "down"].forEach(function (k) { $("#sw-n-" + k).textContent = sum[k] || 0; });
    $("#sw-n-ok").textContent = (sum.ok || 0) + (sum.suspicious || 0);
    $$(".sw-filter").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-f") === swFilter); });
    var st = [];
    st.push(swStatus.sb ? t("Google Safe Browsing: đã bật") : t("Google Safe Browsing: CHƯA cấu hình SAFEBROWSING_API_KEY"));
    st.push(swStatus.telegram ? t("Telegram: đã bật") : t("Telegram: tắt (chỉ xem trên web)"));
    var tgi = $("#sw-tgchat"); if (tgi && document.activeElement !== tgi && !tgi.__dirty) tgi.value = swStatus.tgChat || "";
    st.push(t("Tự quét mỗi") + " " + (swStatus.intervalMin || 60) + " " + t("phút"));
    st.push(swStatus.running ? "⏳ " + t("Đang quét") + "…" : t("Lần quét gần nhất") + ": " + (swStatus.lastRun ? swFmt(swStatus.lastRun) : t("chưa quét")));
    $("#sw-status").textContent = st.join(" · ");
    swRenderProgress(swStatus);
    var nb = $("#sw-nav-badge"), nbad = (liveSum.flagged || 0) + (liveSum.down || 0);
    if (nb) { nb.hidden = !nbad; nb.textContent = nbad; }
    swRenderRunPicker();
    swRenderViewing(past);
    $("#sw-run").disabled = !!swStatus.running;
    $("#sw-run").textContent = swStatus.running ? t("Đang quét...") : t("Quét tất cả ngay");

    var q = ($("#sw-search").value || "").trim().toLowerCase();
    var order = { flagged: 0, suspicious: 1, down: 2, pending: 3, ok: 4 };
    var tbl = $("#sw-rows").closest("table"); if (tbl) tbl.classList.toggle("sw-past", past);
    var rows = src.filter(function (s) {
      if (swFilter !== "all" && (s.status === "suspicious" ? "ok" : s.status) !== swFilter) return false;
      return !q || s.domain.indexOf(q) >= 0 || String(s.group || "").toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return (order[a.status] - order[b.status]) || a.domain.localeCompare(b.domain); });
    $("#sw-count").textContent = rows.length;
    swShown = rows;
    if (!src.length) { $("#sw-rows").innerHTML = '<tr><td colspan="7" style="color:var(--muted)">' + t("Chưa có domain nào. Dán danh sách ở trên để bắt đầu.") + '</td></tr>'; return; }
    if (!rows.length) { $("#sw-rows").innerHTML = '<tr><td colspan="7" style="color:var(--muted)">' + t("Không có domain nào khớp bộ lọc.") + '</td></tr>'; return; }
    $("#sw-rows").innerHTML = rows.map(function (s) {
      var det = swDetail(s);
      var d = encodeURIComponent(s.domain);
      return '<tr><td class="mono" style="white-space:nowrap; font-weight:600' + (s.status === "flagged" ? "; color:var(--crit)" : "") + '"><a href="https://' + esc(s.domain) + '/" target="_blank" rel="noopener noreferrer" style="color:inherit">' + esc(s.domain) + '</a></td>' +
        '<td style="color:var(--muted); white-space:nowrap">' + esc(s.group || "—") + '</td>' +
        '<td style="white-space:nowrap">' + swLabel(s.status) + (s.since ? '<div style="color:var(--faint); font-size:.7rem; margin-top:3px; white-space:nowrap">' + t("từ") + ' ' + swFmtShort(s.since).replace("<br>", " ") + '</div>' : '') + '</td>' +
        '<td class="sw-target">' + swTarget(s) + '</td>' +
        '<td class="sw-detail">' + (det.length ? det.map(esc).join("<br>") : "—") + '</td>' +
        '<td style="color:var(--muted); font-size:.76rem">' + swFmtShort(s.lastCheck) + '</td>' +
        '<td class="sw-act">' +
        '<button class="lnk" data-sw="check" data-d="' + d + '">' + t("Kiểm tra") + '</button>' +
        '<button class="lnk" data-sw="hist" data-d="' + d + '">' + t("Lịch sử") + '</button>' +
        '<button class="lnk" data-sw="del" data-d="' + d + '">' + t("Xoá") + '</button></td></tr>' +
        '<tr class="sw-hist" data-d="' + d + '" hidden><td colspan="7">' +
        ((s.events || []).length ? '<ul class="sw-events">' + s.events.map(function (e) {
          return '<li>' + swFmt(e.at) + ' — ' + swLabel(e.from) + ' → ' + swLabel(e.to) + (e.note ? ' <span>' + esc(e.note) + '</span>' : '') + '</li>';
        }).join("") + '</ul>' : '<span style="color:var(--muted); font-size:.78rem">' + t("Chưa có lịch sử thay đổi.") + '</span>') +
        '</td></tr>';
    }).join("");
  }
  var swRuns = [], swView = "", swViewRun = null, swShown = [];
  var LBL = { flagged: "Gắn cờ", suspicious: "OK", down: "Không truy cập", ok: "OK", pending: "Chờ quét" };
  function swRenderProgress(st) {
    var box = $("#sw-progress"); if (!box) return;
    var p = st && st.running && st.progress;
    box.hidden = !(st && st.running);
    if (!st || !st.running) return;
    var bar = $("#sw-bar"), fill = $("#sw-bar-fill");
    if (!p || p.phase === "safebrowsing" || !p.total) {
      bar.classList.add("indet"); $("#sw-progress-label").textContent = t("Đang hỏi Google Safe Browsing…"); $("#sw-progress-pct").textContent = ""; return;
    }
    bar.classList.remove("indet");
    var pct = Math.min(100, Math.round(p.done * 100 / p.total));
    fill.style.width = pct + "%"; bar.setAttribute("aria-valuenow", pct);
    $("#sw-progress-label").textContent = t("Đang kiểm tra") + " " + p.done + "/" + p.total + " domain";
    $("#sw-progress-pct").textContent = pct + "%";
  }
  function swRunLabel(r) {
    var c = r.summary || {};
    var who = r.trigger === "auto" ? t("Tự động") : r.trigger === "telegram" ? t("Bot Telegram") : (r.trigger || "web");
    var what = r.single ? (t("kiểm tra") + " " + r.single) : ((r.checked || 0) + " domain");
    var bad = (c.flagged || 0) + (c.down || 0);
    return swFmt(r.at) + " · " + what + " · " + who + (bad ? " · ⚠ " + bad : " · ✓");
  }
  function swRenderRunPicker() {
    var sel = $("#sw-runsel"); if (!sel) return;
    var html = '<option value="">' + t("Mới nhất (hiện tại)") + '</option>' + swRuns.filter(function (r) { return r.hasRows; }).map(function (r) {
      return '<option value="' + esc(r.id || r.at) + '"' + ((r.id || r.at) === swView ? " selected" : "") + '>' + esc(swRunLabel(r)) + '</option>';
    }).join("");
    if (sel.__html !== html) { sel.innerHTML = html; sel.__html = html; }
    sel.value = swView || "";
  }
  function swRenderViewing(past) {
    var v = $("#sw-viewing"), ch = $("#sw-changes"); if (!v) return;
    v.hidden = !past;
    if (past) v.innerHTML = '<span>' + t("Đang xem kết quả lần quét lúc") + ' <b>' + swFmt(swViewRun.at) + '</b> (' + esc(swRunLabel(swViewRun).split(" · ").slice(1).join(" · ")) + ')</span>' +
      '<button class="btn" id="sw-backlive">' + t("Về kết quả mới nhất") + '</button>';
    var r = past ? swViewRun : swRuns[0];
    var changes = (r && r.changes) || [];
    ch.hidden = !(r && changes.length);
    if (r && changes.length) ch.innerHTML = '<h5>' + (past ? t("Thay đổi trong lần quét này") : t("Thay đổi ở lần quét gần nhất") + " (" + swFmt(r.at) + ")") + '</h5><ul>' +
      changes.map(function (x) { return '<li><b class="mono">' + esc(x.domain) + '</b> ' + swLabel(x.from) + ' → ' + swLabel(x.to) + (x.note ? ' <span style="color:var(--muted)">' + esc(x.note) + '</span>' : '') + '</li>'; }).join("") + '</ul>';
  }
  async function swSelectRun(id) {
    swView = id || "";
    if (!swView) { swViewRun = null; return swRender(); }
    try { var d = await getJSON("/api/sitewatch/runs/" + encodeURIComponent(swView)); swViewRun = d.run; }
    catch (e) { swView = ""; swViewRun = null; toast("Lỗi mạng"); }
    swRender();
  }
  async function swPollStatus() {
    try {
      var st = await getJSON("/api/sitewatch/status");
      var wasRunning = swStatus.running;
      swStatus = st || {};
      swRenderProgress(swStatus);
      if ($("#sw-run")) { $("#sw-run").disabled = !!swStatus.running; $("#sw-run").textContent = swStatus.running ? t("Đang quét...") : t("Quét tất cả ngay"); }
      if (wasRunning && !swStatus.running) { return swLoad(); }
      if (swStatus.running && !$("#view-sitewatch").hidden) swPoll = setTimeout(swPollStatus, 1500);
    } catch (e) { swPoll = setTimeout(swPollStatus, 4000); }
  }
  async function swLoad() {
    try {
      var d = await getJSON("/api/sitewatch");
      swSites = (d && d.sites) || []; swStatus = (d && d.status) || {}; swRuns = (d && d.runs) || [];
      swRender();
      clearTimeout(swPoll);
      if (swStatus.running && !$("#view-sitewatch").hidden) swPoll = setTimeout(swPollStatus, 1500);
    } catch (e) { if ($("#sw-status")) $("#sw-status").textContent = t("Lỗi mạng"); }
  }
  async function swBadge() {
    try {
      var st = await getJSON("/api/sitewatch/status"), c = (st && st.summary) || {};
      var n = (c.flagged || 0) + (c.down || 0), nb = $("#sw-nav-badge");
      if (nb) { nb.hidden = !n; nb.textContent = n; }
    } catch (e) {}
  }
  setTimeout(swBadge, 2500); setInterval(swBadge, 5 * 60 * 1000);
  function swOnView(v) { if (v === "sitewatch") swLoad(); else clearTimeout(swPoll); }

  if ($("#view-sitewatch")) {
    $("#sw-add").addEventListener("click", async function () {
      var txt = $("#sw-input").value;
      if (!txt.trim()) { toast("Không có tên miền hợp lệ"); return; }
      try {
        var r = await postJSON("/api/sitewatch", { domains: txt, group: $("#sw-group").value });
        if (r && r.ok) {
          toastEl.textContent = t("Đã thêm") + " " + r.added.length + " " + t("domain mới") + (r.existed.length ? " · " + r.existed.length + " " + t("đã có sẵn") : "");
          toastEl.classList.add("show"); clearTimeout(tt); tt = setTimeout(function () { toastEl.classList.remove("show"); }, 2600);
          $("#sw-input").value = "";
          await postJSON("/api/sitewatch/run", {});
          setTimeout(swLoad, 400);
          var tbl = $("#sw-rows"); if (tbl) tbl.closest(".panel").scrollIntoView({ behavior: "smooth", block: "start" });
        } else toast((r && r.error) || "Không có tên miền hợp lệ");
      } catch (e) { toast("Lỗi mạng"); }
    });
    // Nếu ô nhập còn domain chưa thêm -> thêm luôn rồi quét (tránh bấm Quét mà domain mới chưa vào danh sách).
    $("#sw-run").addEventListener("click", async function () {
      if ($("#sw-input").value.trim()) { $("#sw-add").click(); return; }
      try { await postJSON("/api/sitewatch/run", {}); toast("Đang quét nền — kết quả tự cập nhật"); setTimeout(swLoad, 400); } catch (e) { toast("Lỗi mạng"); }
    });
    $("#sw-runsel").addEventListener("change", function () { swSelectRun(this.value); });
    $("#sw-viewing").addEventListener("click", function (e) { if (e.target.closest("#sw-backlive")) swSelectRun(""); });
    $("#sw-search").addEventListener("input", swRender);
    $("#sw-tgchat").addEventListener("input", function () { this.__dirty = true; });
    $("#sw-tgsave").addEventListener("click", async function () {
      try {
        var r = await putJSON("/api/sitewatch/settings", { tgChat: $("#sw-tgchat").value });
        if (r && r.ok) { $("#sw-tgchat").value = r.settings.tgChat || ""; $("#sw-tgchat").__dirty = false; toast("Đã lưu"); swLoad(); }
        else toast((r && (r.error || r.reason)) || "Lỗi");
      } catch (e) { toast("Lỗi mạng"); }
    });
    $("#sw-tgtest").addEventListener("click", async function () {
      try { var r = await postJSON("/api/sitewatch/settings/test", {}); toast(r && r.ok ? "Đã gửi tin thử — kiểm tra Telegram" : ("Lỗi: " + ((r && r.reason) || "?"))); }
      catch (e) { toast("Lỗi mạng"); }
    });
    $$(".sw-filter").forEach(function (b) { b.addEventListener("click", function () { swFilter = b.getAttribute("data-f"); swRender(); }); });
    $("#sw-rows").addEventListener("click", async function (e) {
      var b = e.target.closest("[data-sw]"); if (!b) return;
      var d = b.getAttribute("data-d"), act = b.getAttribute("data-sw");
      if (act === "hist") { var row = $('.sw-hist[data-d="' + d + '"]'); if (row) row.hidden = !row.hidden; return; }
      if (act === "del") {
        if (!confirm(t("Xoá domain") + " " + decodeURIComponent(d) + " " + t("khỏi giám sát?"))) return;
        try { await delJSON("/api/sitewatch/" + d); toast("Đã xoá"); swLoad(); } catch (er) { toast("Lỗi mạng"); }
        return;
      }
      if (act === "allow") {
        if (!confirm(t("Chấp nhận đích") + "?\n" + decodeURIComponent(d))) return;
        try { var ar = await postJSON("/api/sitewatch/" + d + "/allow-target", {}); toast(ar && ar.ok ? "Đã chấp nhận domain đích" : ((ar && ar.error) || "Lỗi")); } catch (er) { toast("Lỗi mạng"); }
        swLoad(); return;
      }
      if (act === "check") {
        b.textContent = t("Đang quét...");
        try { await postJSON("/api/sitewatch/" + d + "/check", {}); toast("Đã kiểm tra"); } catch (er) { toast("Lỗi mạng"); }
        swLoad();
      }
    });
    // Sao chép bảng đang hiển thị (đúng lần quét + bộ lọc đang chọn) dạng TSV -> dán thẳng vào Google Sheets / Excel.
    $("#sw-copy").addEventListener("click", function () {
      if (!swShown.length) { toast("Không có dữ liệu để sao chép"); return; }
      var clean = function (v) { return String(v == null ? "" : v).replace(/[\t\r\n]+/g, " ").trim(); };
      var plainLbl = function (st) { return t(LBL[st] || st); };
      var host = function (u) { try { return new URL(u).hostname + (new URL(u).pathname === "/" ? "" : new URL(u).pathname); } catch (e) { return u || ""; } };
      var head = [t("Tên miền"), t("Nhóm"), t("Trạng thái"), t("Trỏ về"), t("Googlebot đến"), t("Chi tiết"), t("Bắt đầu sự cố"), t("Kiểm tra lúc")];
      var at = swView && swViewRun ? swViewRun.at : null;
      var lines = [head.join("\t")].concat(swShown.map(function (s) {
        return [s.domain, s.group || "", plainLbl(s.status), host(s.target), s.targetBot ? host(s.targetBot) : "",
          swDetail(s).join("; "), s.since ? swFmt(s.since) : "", s.lastCheck ? swFmt(s.lastCheck) : ""].map(clean).join("\t");
      }));
      var text = lines.join("\n");
      var done = function () { toast(t("Đã sao chép") + " " + swShown.length + " " + t("dòng — dán vào Google Sheets/Excel") + (at ? " (" + swFmt(at) + ")" : "")); };
      var fallback = function () {
        var ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); done(); } catch (e) { toast("Hãy chọn và nhấn Ctrl/Cmd+C"); }
        ta.remove();
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(fallback);
      else fallback();
    });
    $("#sw-csv").addEventListener("click", function () {
      var head = ["domain", "group", "status", "points_to", "googlebot_lands_on", "since", "details", "last_check"];
      var csvSrc = swView && swViewRun ? (swViewRun.rows || []) : swSites;
      var lines = [head.join(",")].concat(csvSrc.map(function (s) {
        return [s.domain, s.group || "", s.status, s.target || "", s.targetBot || "", s.since || "", swDetail(s).join(" | "), s.lastCheck || ""].map(function (v) {
          return '"' + String(v).replace(/"/g, '""') + '"';
        }).join(",");
      }));
      var blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
      var a = document.createElement("a"); a.href = URL.createObjectURL(blob);
      a.download = "raccoon-sitewatch-" + ((swView && swViewRun ? swViewRun.at : new Date().toISOString()).slice(0, 16).replace(/[:T]/g, "-")) + ".csv";
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    });
  }

  if ($("#lang-toggle")) $("#lang-toggle").addEventListener("click", function () { setLang(LANG === "en" ? "vi" : "en"); });
  if ($("#login-lang")) $("#login-lang").addEventListener("click", function () { setLang(LANG === "en" ? "vi" : "en"); });
  applyI18n();

  initAuth();
})();
