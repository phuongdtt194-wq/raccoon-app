/* Raccoon — module "Điều hướng 301" (301 Redirects)
 * Tự chèn mục menu + trang vào giao diện Raccoon; không sửa _app.js.
 * Song ngữ theo nút VI/EN của Raccoon (localStorage "rc_lang").
 */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };

  /* ================= Song ngữ ================= */
  function LANG() { try { return localStorage.getItem("rc_lang") === "en" ? "en" : "vi"; } catch (e) { return "vi"; } }
  var EN = {
    "Điều hướng 301": "301 Redirects", "Điều hướng & Canonical": "Redirects & Canonical",
    "Chuyển hướng 301 và đặt canonical cho tên miền từ mọi tài khoản Cloudflare của bạn, hàng loạt, và theo dõi chúng luôn chạy đúng.": "301-redirect and set canonicals for domains across all your Cloudflare accounts, in bulk, and keep watching that they work.",
    "Tên miền": "Domains", "301 hàng loạt": "Bulk 301", "Đang hoạt động": "Active redirects", "Kết nối Cloudflare": "Cloudflare connections", "Nhật ký": "Activity log",
    "Tên miền đã kết nối": "Connected domains", "Kết nối Cloudflare đang dùng": "Cloudflare connections", "Chuyển hướng đang chạy": "Active redirects", "Chuyển hướng lỗi": "Failing redirects",
    "Lọc tên miền…": "Filter domains…", "Đang đọc chuyển hướng của": "Reading redirects of", "domain… lần đầu có thể mất 1–2 phút, bạn vẫn thao tác được bình thường.": "domains… the first time can take 1–2 minutes; you can keep working.", "Không đọc được danh sách chuyển hướng": "Could not read redirects", "đọc lúc": "read at", "Đang đọc Redirect Rules, Page Rules và Bulk của mọi domain… với hàng trăm domain, lần đầu có thể mất 1–2 phút. Các lần sau mở ngay (lưu 10 phút).": "Reading Redirect Rules, Page Rules and Bulk of every domain… with hundreds of domains the first load can take 1–2 minutes. Later loads are instant (cached 10 minutes).", "Mọi kết nối": "All connections", "Tải lại": "Reload", "Đã chọn": "Selected",
    "301 các domain đã chọn về…": "301 selected domains to…", "Tài khoản CF": "CF account", "Trạng thái": "Status", "Đang chuyển về": "Redirects to", "Kiểm tra": "Check",
    "Chưa có kết nối Cloudflare nào.": "No Cloudflare connection yet.", "Thêm kết nối đầu tiên": "Add your first connection",
    "Danh sách chuyển hướng": "Redirect list", "Nhập file CSV/TXT": "Import CSV/TXT",
    "Mỗi dòng: nguồn  đích. Nguồn chỉ có tên miền = chuyển cả domain (giữ nguyên đường dẫn). Nguồn có đường dẫn = chuyển đúng URL đó. Không cần ghi http/https ở nguồn.": "One per line: source  target. A bare domain as source = redirect the whole domain (path kept). A source with a path = redirect that exact URL. No need for http/https in the source.",
    "Tùy chọn": "Options", "Mã chuyển hướng": "Status code",
    "301 — Vĩnh viễn (chuyển SEO sang đích)": "301 — Permanent (passes SEO to target)", "302 — Tạm thời": "302 — Temporary",
    "308 — Vĩnh viễn, giữ phương thức": "308 — Permanent, keep method", "307 — Tạm thời, giữ phương thức": "307 — Temporary, keep method",
    "Giữ query string (?utm=…)": "Keep query string (?utm=…)", "Với dòng chuyển cả domain": "For whole-domain lines",
    "Giữ nguyên đường dẫn (cu.com/abc → moi.com/abc)": "Keep path (old.com/abc → new.com/abc)", "Áp dụng cho cả www và subdomain": "Include www and subdomains",
    "Với dòng chuyển 1 URL": "For single-URL lines", "Khớp cả các đường dẫn con bên dưới": "Also match sub-paths",
    "Tự tạo bản ghi A proxied cho tên miền nguồn chưa có bản ghi": "Create a proxied A record for source domains with no record",
    "Chuyển hướng chỉ chạy khi tên miền nguồn đi qua proxy Cloudflare (đám mây cam). Bản ghi mới trỏ về 192.0.2.1 — IP giả chuẩn, chỉ dùng cho domain không còn chạy web.": "Redirects only work when the source domain is proxied by Cloudflare (orange cloud). New records point to 192.0.2.1 — a reserved dummy IP, only for domains with no live website.",
    "Xem trước": "Preview", "Xem trước kết quả": "Preview", "sẽ áp dụng": "will apply", "thay thế cái cũ": "replace existing", "đã có, bỏ qua": "already set, skipped", "lỗi, bỏ qua": "errors, skipped",
    "Áp dụng": "Apply", "chuyển hướng": "redirects", "Dòng": "Line", "Nguồn": "Source", "Đích": "Target", "Ghi chú": "Notes", "cả domain": "whole domain",
    "sẽ tạo": "will create", "chưa có": "missing", "Thay đích cũ:": "Replaces old target:", "Đã có y hệt — bỏ qua": "Identical one exists — skipped",
    "Theo kết nối:": "By connection:", "đang có": "existing", "Giới hạn gói Free của Cloudflare: 10.000 chuyển hướng mỗi tài khoản.": "Cloudflare Free plan limit: 10,000 redirects per account.",
    "tên miền nguồn đang DNS only (đám mây xám): chuyển hướng sẽ không chạy cho tới khi bật proxy. Raccoon không tự bật vì có thể ảnh hưởng site đang chạy.": "source domains are DNS only (grey cloud): redirects won't work until proxy is on. Raccoon doesn't switch it automatically because it may affect a live site.",
    "tên miền nguồn chưa có bản ghi DNS nên chuyển hướng sẽ không chạy. Bật “Tự tạo bản ghi A proxied” hoặc tự thêm.": "source domains have no DNS record so redirects won't work. Enable “Create a proxied A record” or add one yourself.",
    "Đang áp dụng…": "Applying…", "Kết quả": "Result", "thêm": "added", "thay thế": "replaced", "gỡ": "remove", "rule cũ bị đè": "overridden old rules", "gỡ rule cũ": "old rules removed", "tạo bản ghi DNS": "DNS records created",
    "Cloudflare thường áp dụng trong vòng 1 phút.": "Cloudflare usually applies within a minute.", "Kiểm tra thực tế": "Live check",
    "URL chuyển hướng đúng.": "URLs redirect correctly.", "Nếu vừa áp dụng, đợi 1–2 phút rồi kiểm tra lại. Domain chưa proxied hoặc zone chưa active sẽ không chạy.": "If you just applied, wait 1–2 minutes and check again. Non-proxied domains or inactive zones won't work.",
    "Lọc nguồn hoặc đích…": "Filter source or target…", "Xuất CSV": "Export CSV", "Kiểm tra mục đang lọc": "Check filtered", "Xóa mục đã chọn": "Delete selected",
    "Mã": "Code", "Kiểu": "Type", "Lần kiểm tra cuối": "Last check", "Đúng URL": "Exact URL", "Cả thư mục": "Folder", "gồm subdomain": "incl. subdomains",
    "Chưa có chuyển hướng nào do Raccoon tạo": "No redirects created by Raccoon yet", "Không có mục khớp": "No matching items",
    "Chạy đúng": "Working", "Lỗi": "Failing", "Chưa kiểm tra": "Not checked",
    "Thêm kết nối": "Add connection", "Tên gợi nhớ": "Label", "Ghi chú (tùy chọn)": "Note (optional)", "Kiểm tra & lưu": "Verify & save",
    "Mỗi tài khoản Cloudflare cần một API Token. Có domain ở nhiều tài khoản Cloudflare thì thêm nhiều kết nối — Raccoon tự biết domain nào ở tài khoản nào.": "Each Cloudflare account needs an API token. Domains spread across several Cloudflare accounts? Add several connections — Raccoon works out which domain lives where.",
    "Cách tạo API Token": "How to create the API token", "Quyền": "Permissions", "Tài khoản": "Accounts", "Số domain": "Domains", "Kiểm tra lần cuối": "Last verified",
    "Bulk dùng được ở": "Bulk usable on", "tài khoản Cloudflare": "Cloudflare accounts", "Thiếu quyền Bulk ở": "Missing Bulk permission on", "tài khoản": "accounts",
    "Các domain ở những tài khoản này vẫn 301 được bằng Redirect Rules hoặc Page Rules.": "Domains in these accounts can still be redirected with Redirect Rules or Page Rules.",
    "Bulk chưa dùng được — không bắt buộc, Redirect Rules / Page Rules vẫn 301 bình thường.": "Bulk is not available — optional; Redirect Rules / Page Rules still redirect normally.",
    "Hướng dẫn": "Guide", "Mục lục": "Contents", "Xem hướng dẫn đầy đủ": "Read the full guide", "Lần đầu dùng? Xem hướng dẫn 3 bước": "First time? Read the 3-step guide",
    "Kiểm tra được nhiều domain một lúc: dán URL hoặc tên domain, mỗi dòng một cái (tối đa 300). Dòng chỉ có đường dẫn /... sẽ kiểm tra trên": "Check many domains at once: paste URLs or domain names, one per line (up to 300). Lines with only a /path are checked on", "Mỗi dòng 1 URL, domain hoặc đường dẫn": "One URL, domain or path per line", "Lấy danh sách từ ô URL cũ": "Copy list from the Old URL box", "Ô URL cũ đang trống": "The Old URL box is empty", "dòng": "lines", "có vấn đề": "with issues",
    "đang chuyển hướng": "redirecting", "Không cần canonical": "No canonical needed", "Domain đang chuyển hướng (301/302): Google đi theo chuyển hướng tới đích, nên không cần — và không áp dụng được — canonical cho các URL này.": "Redirecting domains (301/302): Google follows the redirect to the target, so a canonical is neither needed nor applied for these URLs.", "Bỏ tất cả quy tắc": "Remove all rules", "Bỏ tất cả": "Remove all", "quy tắc canonical của": "canonical rules of", "Trang sẽ quay về thẻ canonical gốc của web.": "Pages go back to the site's own canonical tag.",
    "Có URL của": "Contains URLs of", "domain khác": "other domains", "mỗi domain sẽ được đặt canonical trên chính domain đó": "each domain gets its canonical set on that domain", "Đã đặt canonical cho": "Canonical set for",
    "Đổi token": "Replace token", "Đặt làm chính": "Make main", "Chính": "Main", "Đã đặt làm kết nối chính": "Set as the main connection", "Domain trùng với kết nối khác sẽ dùng token của kết nối này": "Domains shared with other connections use this token", "Gỡ": "Remove", "Thiếu quyền 301": "Missing 301 permission", "Đủ quyền": "OK",
    "Token được mã hóa trên máy chủ và chỉ tài khoản của bạn dùng được. Raccoon chỉ dùng token để đọc danh sách domain, tạo chuyển hướng và bản ghi DNS cho chuyển hướng.": "Tokens are encrypted on the server and usable only by your account. Raccoon uses them only to list domains, create redirects and DNS records for redirects.",
    "Mẹo: nếu một email được mời làm thành viên ở nhiều tài khoản Cloudflare, tạo token bằng email đó và chọn “All accounts” — một token bao luôn mọi tài khoản.": "Tip: if one email is a member of several Cloudflare accounts, create the token from that email and pick “All accounts” — one token covers them all.",
    "Thời gian": "Time", "Thao tác": "Action", "Chi tiết": "Details",
    "Đã lưu": "Saved", "Đã gỡ": "Removed", "Đã xóa": "Deleted", "Token hoạt động": "Token works", "Lỗi mạng": "Network error",
    "Hủy": "Cancel", "Đóng": "Close", "Xóa": "Delete", "Đồng ý": "OK", "Xác nhận": "Confirm",
    "Cần đăng nhập để dùng tính năng này.": "Please log in to use this feature.",
    "Nhập URL đích (vd https://brand.vn)": "Target URL (e.g. https://brand.vn)", "Chọn ít nhất 1 domain": "Select at least one domain",
    "Chuyển hướng vĩnh viễn bị trình duyệt nhớ lâu — đổi lại sau thì người đã truy cập có thể vẫn bị chuyển theo đích cũ.": "Browsers cache permanent redirects for a long time — if you change it later, past visitors may still follow the old target.",
    "Gỡ kết nối này? Domain trên Cloudflare không bị ảnh hưởng, các chuyển hướng đã tạo vẫn chạy — chỉ là Raccoon không quản lý được nữa.": "Remove this connection? Nothing changes on Cloudflare and existing redirects keep working — Raccoon just can't manage them any more.",
    "Xóa các chuyển hướng đã chọn? URL nguồn sẽ không còn được chuyển đi nữa.": "Delete the selected redirects? Source URLs will no longer be redirected.",
    "Lỗi kết nối": "Connection errors", "ngày": "days",
    "Chuyển hướng": "Redirects", "Đã kiểm tra": "Checked",
    "Kiểu chuyển hướng": "Redirect type",
    "Redirect Rules — theo từng domain (khuyên dùng)": "Redirect Rules — per domain (recommended)",
    "Page Rules — Forwarding URL (kiểu cũ)": "Page Rules — Forwarding URL (legacy)",
    "Bulk Redirects — cấp tài khoản (số lượng lớn)": "Bulk Redirects — account level (high volume)",
    "Tạo rule 301 ngay trong từng domain (Rules → Redirect Rules), hiện trong dashboard của domain đó. Đây là bản thay thế Page Rules của Cloudflare. Gói Free: 10 rule mỗi domain.": "Creates a 301 rule inside each domain (Rules → Redirect Rules), visible in that domain's dashboard. Cloudflare's replacement for Page Rules. Free plan: 10 rules per domain.",
    "Tạo Page Rule “Forwarding URL” giống cách làm tay trên Cloudflare. Gói Free chỉ 3 Page Rule mỗi domain, và Cloudflare đang dần chuyển Page Rules sang Redirect Rules.": "Creates a “Forwarding URL” Page Rule, the same as doing it by hand on Cloudflare. Free plan allows only 3 Page Rules per domain, and Cloudflare is phasing Page Rules out in favour of Redirect Rules.",
    "Một danh sách chung cho cả tài khoản Cloudflare (Rules → Bulk Redirects), không hiện trong từng domain. Gói Free: 10.000 chuyển hướng mỗi tài khoản.": "One shared list for the whole Cloudflare account (Rules → Bulk Redirects), not shown per domain. Free plan: 10,000 redirects per account.",
    "Canonical": "Canonical", "Chọn domain": "Select domain", "Domain đang dùng canonical": "Domains using canonical",
    "Đặt thẻ canonical cho mọi loại web (WordPress, HTML tĩnh, Laravel, Shopify… miễn chạy qua Cloudflare) bằng Cloudflare Worker: sửa hoặc chèn thẻ <link rel=\"canonical\"> ngay khi trang đi qua Cloudflare. Không cần sửa mã nguồn web.": "Set canonical tags on any website (WordPress, static HTML, Laravel, Shopify… as long as it runs through Cloudflare) with a Cloudflare Worker: it fixes or inserts the <link rel=\"canonical\"> tag as pages pass through Cloudflare. No changes to the site's code.",
    "Chế độ": "Mode", "Tắt": "Off", "Chỉ các URL có quy tắc": "Only URLs with a rule", "Mọi trang (URL không có quy tắc tự trỏ về chính nó)": "All pages (URLs without a rule point to themselves)",
    "Giữ query string khi tự trỏ": "Keep query string on self-canonical", "Lưu chế độ": "Save mode", "Quy tắc": "Rules", "Đường dẫn": "Path", "Cập nhật": "Updated", "Bỏ": "Remove",
    "Chưa có quy tắc nào.": "No rules yet.", "Thêm quy tắc & áp dụng": "Add rules & apply", "Đẩy lại lên Cloudflare": "Re-deploy to Cloudflare",
    "Mỗi dòng: URL (hoặc đường dẫn)  canonical": "One per line: URL (or path)  canonical",
    "Kiểm tra canonical": "Check canonical", "Mỗi dòng 1 URL hoặc đường dẫn (tối đa 200)": "One URL or path per line (max 200)",
    "Loại": "Type", "Canonical hiện tại": "Current canonical", "Canonical mới (để trống = tự trỏ)": "New canonical (empty = self)", "Vấn đề": "Issues",
    "Tự trỏ": "Self", "Trỏ URL khác": "Points elsewhere", "Thiếu": "Missing", "Chuyển hướng": "Redirect",
    "Lưu canonical đã chọn": "Save selected canonicals", "Đang qua Worker": "Via Worker",
    "Cần token có thêm quyền Account → Workers Scripts → Edit và Zone → Workers Routes → Edit.": "The token also needs Account → Workers Scripts → Edit and Zone → Workers Routes → Edit.",
    "Chế độ “Mọi trang” cho Worker chạy trên mọi request của domain (kể cả ảnh, CSS). Gói Workers Free giới hạn 100.000 request/ngày cho cả tài khoản Cloudflare — site nhiều traffic nên dùng “Chỉ các URL có quy tắc”, hoặc đặt Request limit failure mode = Fail open ở Workers Routes để web vẫn chạy khi hết lượt.": "“All pages” runs the Worker on every request of the domain (images and CSS included). Workers Free allows 100,000 requests/day per Cloudflare account — busy sites should use “Only URLs with a rule”, or set Request limit failure mode = Fail open in Workers Routes so the site keeps working when the quota runs out.",
    "Đã đẩy worker": "Worker deployed", "Đã gỡ worker khỏi domain.": "Worker removed from the domain.", "Không gắn được:": "Could not attach:",
    "Đợi ~30 giây rồi kiểm tra lại để xác nhận thẻ canonical mới.": "Wait ~30 seconds, then check again to confirm the new canonical tag.",
    "Mỗi dòng cần 2 cột: URL và canonical": "Each line needs 2 columns: URL and canonical", "Chưa nhập dòng nào": "No lines entered",
    "Bỏ quy tắc này? Trang sẽ quay về thẻ canonical gốc của web.": "Remove this rule? The page goes back to the site's own canonical tag.",
    "Bật canonical cho mọi trang? Trang chưa có quy tắc sẽ được đặt canonical trỏ về chính nó. Worker chạy trên mọi request của domain.": "Enable canonical on all pages? Pages without a rule will get a self-referencing canonical. The Worker runs on every request of the domain.",
    "Bật": "Enable", "Lưu": "Save", "chính nó": "itself",
    "URL cũ": "Old URLs", "Canonical sang": "Canonical to", "Mỗi dòng 1 URL (hoặc đường dẫn /...)": "One URL per line (or a /path)",
    "Dòng tương ứng bên trái": "Matching line on the left", "dòng": "lines", "Số dòng 2 bên chưa khớp": "Line counts don't match",
    "Ô phải chỉ có 1 dòng → áp dụng cho tất cả URL cũ": "Right box has 1 line → applied to all old URLs",
    "Dòng trống bên phải = tự trỏ về chính nó": "Empty line on the right = points to itself", "Xem trước": "Preview",
    "Lỗi ở dòng": "Error on line", "không phải URL đầy đủ (https://…)": "is not a full URL (https://…)", "Xóa 2 ô": "Clear both",
    "Domain / URL cũ": "Old domains / URLs", "301 sang": "301 to", "Thiếu đích ở dòng": "Missing target on line",
    "Ô phải chỉ có 1 dòng → mọi domain bên trái cùng 301 về đích này": "Right box has 1 line → every domain on the left redirects there",
    "Ô phải nhiều dòng hơn ô trái": "Right box has more lines than the left",
    "Ô trái: mỗi dòng 1 domain hoặc URL cũ. Ô phải: đích 301 ở dòng tương ứng — ô phải chỉ 1 dòng = mọi domain bên trái cùng về đích đó. Nguồn chỉ có tên miền = chuyển cả domain; không cần ghi http/https ở nguồn.": "Left: one old domain or URL per line. Right: the 301 target on the matching line — a single line on the right = every domain on the left goes there. A bare domain = redirect the whole domain; no need for http/https on the left.",
    "Raccoon tạo": "By Raccoon", "Tạo trên Cloudflare": "Made on Cloudflare", "Mọi kiểu": "All types", "Đang tắt": "Disabled",
  };
  Object.assign(EN, {"File Excel / Google Sheet": "Excel file / Google Sheet", "Mỗi sheet (trang tính) đặt tên theo brand. Trong sheet, mỗi hàng một domain kèm số thứ tự — Raccoon xoay theo đúng số thứ tự đó. Hàng tiêu đề tự bỏ qua.": "Name each sheet (tab) after a brand. In the sheet, one domain per row with a sequence number — Raccoon rotates in that order. Header rows are skipped.", "Ví dụ sheet tên “GA888” → lệnh #301GA888.": "E.g. a sheet named “GA888” → command #301GA888.", "Cách 1 — Google Sheet (tự cập nhật)": "Option 1 — Google Sheet (auto-updating)", "Mở file Excel bằng Google Sheets, Chia sẻ ở chế độ “Bất kỳ ai có đường liên kết — Người xem”, dán link vào đây. Raccoon đọc lại trước mỗi lần xoay, nên thêm domain vào Sheet là xong.": "Open the Excel file in Google Sheets, share it as “Anyone with the link — Viewer” and paste the link here. Raccoon re-reads it before every rotation, so just add domains to the Sheet.", "Cách 2 — Tải file Excel lên (.xlsx)": "Option 2 — Upload an Excel file (.xlsx)", "Nhập một lần; sửa file thì tải lại. Domain đang chạy của mỗi brand được giữ nguyên.": "One-off import; upload again after editing. Each brand keeps its live domain.", "Nhập file": "Import", "Chọn file Excel trước": "Choose an Excel file first", "Chỉ nhận file .xlsx — trong Excel chọn Lưu thành › Excel Workbook (.xlsx)": "Only .xlsx files — in Excel use Save As › Excel Workbook (.xlsx)", "File quá lớn (tối đa 180 KB) — chỉ giữ các sheet danh sách domain": "File too large (max 180 KB) — keep only the domain-list sheets", "Đã nhập": "Imported", "bỏ qua sheet:": "skipped sheets:"});
  Object.assign(EN, {"301 tự động": "Auto 301", "301 tự động: mỗi brand là một danh sách domain theo thứ tự. Mỗi lần xoay, domain đang chạy được 301 sang domain kế tiếp (cu.com/* → https://moi.com/$1), và domain mới được đặt canonical tự trỏ về chính nó.": "Auto 301: each brand is an ordered list of domains. Each rotation 301s the live domain to the next one (old.com/* → https://new.com/$1), and sets a self-canonical on the new domain.", "Trên Telegram: liên kết chat ở tab Kết nối Cloudflare › Telegram, rồi nhắn": "On Telegram: link a chat under Cloudflare connections › Telegram, then send", "(vd #301GA888). Nhắn /xoay để xem tình trạng.": "(e.g. #301GA888). Send /xoay to see the status.", "Brand": "Brands", "+ Thêm brand": "+ Add brand", "Đồng bộ Sheet": "Sync Sheet", "Lệnh": "Command", "Đang chạy": "Live", "Kế tiếp": "Next", "Dự phòng": "Spare", "Lần xoay gần nhất": "Last rotation", "Hết dự phòng": "No spare left", "Xoay ngay": "Rotate now", "Sửa": "Edit", "Xoá": "Delete", "Chưa có brand nào — nhập file Excel / Google Sheet hoặc thêm tay bên dưới.": "No brands yet — import an Excel file / Google Sheet or add one below.", "Thêm brand": "Add brand", "Sửa brand": "Edit brand", "Tên brand (dùng trong lệnh #301TÊN)": "Brand name (used in the #301NAME command)", "Danh sách domain theo thứ tự xoay — mỗi dòng 1 domain": "Domains in rotation order — one per line", "Domain đang chạy": "Live domain", "Lưu": "Save", "Mỗi cột một brand: ô đầu là tên brand, bên dưới là domain theo thứ tự. Chia sẻ Sheet ở chế độ “Bất kỳ ai có đường liên kết — Người xem”. Raccoon đọc lại Sheet trước mỗi lần xoay.": "One column per brand: the first cell is the brand name, domains below in order. Share the Sheet as “Anyone with the link — Viewer”. Raccoon re-reads the Sheet before every rotation.", "Lưu & đồng bộ": "Save & sync", "Bỏ liên kết Sheet": "Unlink Sheet", "Đồng bộ lần cuối:": "Last synced:", "Khi xoay": "When rotating", "Mỗi lần xoay chỉ tạo 301 giữa 2 domain liền nhau (đang chạy → kế tiếp); các domain cũ hơn giữ nguyên.": "Each rotation only creates a 301 between two adjacent domains (live → next); older domains are left as they are.", "Canonical cho domain mới": "Canonical on the new domain", "Mọi trang tự trỏ về chính nó": "Every page self-canonical", "Không đổi canonical": "Leave canonical unchanged", "Canonical “mọi trang” chạy bằng Cloudflare Worker trên mọi request — gói Workers Free giới hạn 100.000 request/ngày cho cả tài khoản.": "“Every page” canonical runs a Cloudflare Worker on every request — the Workers Free plan allows 100,000 requests/day per account.", "Lưu tuỳ chọn": "Save options", "Đã lưu": "Saved", "Xoá danh sách brand": "Delete the brand list", "Chuyển hướng đã tạo trên Cloudflare vẫn giữ nguyên.": "Redirects already on Cloudflare stay as they are.", "Xoay": "Rotate", "Domain cũ cũng trỏ sang": "Older domains also point to", "Canonical:": "Canonical:", "tự trỏ về chính nó": "self-canonical", "chưa tạo được 301": "301 not created", "Đã tạo": "Created", "chuyển hướng": "redirects", "bỏ qua": "skipped", "Hết lượt Page Rule, đã dùng Redirect Rule:": "Out of Page Rules, used Redirect Rules:", "Đã đồng bộ": "Synced", "thay đổi": "changes", "Dán link Google Sheet trước": "Paste the Google Sheet link first"});
  Object.assign(EN, {"Telegram — tạo 301 bằng lệnh chat": "Telegram — create 301s from chat", "Liên kết một chat Telegram với tài khoản này để gõ /301 cu.com moi.com ngay trong Telegram. Bot luôn gửi bản xem trước, chỉ khi bấm Áp dụng mới đổi trên Cloudflare.": "Link a Telegram chat to this account to type /301 old.com new.com right in Telegram. The bot always sends a preview first; nothing changes on Cloudflare until you tap Apply.", "Máy chủ chưa cấu hình bot Telegram (TELEGRAM_BOT_TOKEN hoặc SITEWATCH_BOT_TOKEN). Nhờ quản trị viên thêm token bot và PUBLIC_URL rồi deploy lại.": "No Telegram bot is configured on the server (TELEGRAM_BOT_TOKEN or SITEWATCH_BOT_TOKEN). Ask the admin to add a bot token and PUBLIC_URL, then redeploy.", "Thiếu PUBLIC_URL nên bot chưa nhận được lệnh.": "PUBLIC_URL is missing, so the bot cannot receive commands yet.", "Mở bot": "Open the bot", "hoặc": "or", "(hoặc thêm bot vào nhóm của bạn).": "(or add the bot to your group).", "Bấm “Tạo mã liên kết” bên dưới rồi gửi cho bot:": "Click “Create link code” below and send it to the bot:", "Gõ": "Type", "→ xem trước → bấm Áp dụng. Mặc định tạo Page Rule cu.com/* → https://moi.com/$1. Gõ /301 để xem thêm tuỳ chọn.": "→ preview → tap Apply. By default it creates a Page Rule old.com/* → https://new.com/$1. Type /301 for more options.", "Tạo mã liên kết": "Create link code", "Chat đã liên kết": "Linked chats", "Chat": "Chat", "Người ra lệnh": "Allowed user", "Liên kết lúc": "Linked at", "Ngắt liên kết": "Unlink", "Chưa có chat nào.": "No chats yet.", "Trong nhóm, chỉ cần một người gửi /lienket — sau đó mọi thành viên đều ra lệnh 301 được. Nhớ tắt privacy mode của bot (BotFather › /setprivacy › Disable) hoặc cho bot làm admin nhóm. Mỗi lệnh đều ghi vào Nhật ký.": "In a group, one person sends /lienket — then every member can issue 301 commands. Turn off the bot's privacy mode (BotFather › /setprivacy › Disable) or make the bot a group admin. Every command is logged.", "Chép": "Copy", "dùng trong": "valid for", "phút": "minutes", "Đã chép": "Copied", "Ngắt liên kết chat": "Unlink chat", "Lệnh 301 từ chat này sẽ không còn chạy.": "301 commands from this chat will stop working."});
  Object.assign(EN, {"Page Rules — Forwarding URL kiểu /$1 (mặc định)": "Page Rules — Forwarding URL with /$1 (default)", "Redirect Rules — theo từng domain": "Redirect Rules — per domain", "Tạo Page Rule “Forwarding URL” giống cách làm tay trên Cloudflare: cu.com/* → https://moi.com/$1. Gói Free chỉ 3 Page Rule mỗi domain — domain nào hết lượt, Raccoon tự tạo Redirect Rule thay (vẫn giữ đường dẫn).": "Creates a “Forwarding URL” Page Rule just like doing it by hand in Cloudflare: old.com/* → https://new.com/$1. The Free plan allows 3 Page Rules per domain — when a domain runs out, Raccoon creates a Redirect Rule instead (path still kept).", "Không tạo được Page Rule (domain hết lượt hoặc token thiếu quyền Page Rules) — đã tạo Redirect Rule thay, vẫn giữ đường dẫn:": "Couldn't create a Page Rule (domain out of quota or token lacks Page Rules permission) — created a Redirect Rule instead, path kept:"});
  Object.assign(EN, {"(bấm để mở)": "(click to open)", "+ Thêm domain khác…": "+ Add another domain…", "Chưa có lệnh canonical nào.": "No canonical commands yet.", "Chưa đặt canonical cho domain nào — dán URL vào ô “Đặt canonical” phía trên để bắt đầu.": "No domain has canonical yet — paste URLs into “Set canonical” above to start.", "Cập nhật gần nhất": "Last updated", "Domain đã đặt canonical": "Domains with canonical", "Dán URL của domain này vào ô “Đặt canonical” phía trên, hoặc chọn chế độ “Mọi trang” rồi Lưu chế độ.": "Paste this domain's URLs into “Set canonical” above, or pick “All pages” mode and Save mode.", "Dán URL hoặc tên domain, mỗi dòng một cái (tối đa 300) — kiểm tra được nhiều domain một lúc.": "Paste URLs or domain names, one per line (max 300) — checks many domains at once.", "Dán URL đầy đủ của bất kỳ domain nào trong Cloudflare đã kết nối — Raccoon tự chia về đúng domain. Ô phải để trống dòng = tự trỏ về chính nó; ô phải chỉ 1 dòng = áp dụng cho tất cả.": "Paste full URLs from any domain in your connected Cloudflare — Raccoon sorts each one to its own domain. Empty right-hand line = self-canonical; a single right-hand line = applies to all.", "Không có domain khớp.": "No matching domains.", "Kiểm tra domain này": "Check this domain", "Kết nối": "Connection", "Lệnh gần đây của domain này": "Recent commands for this domain", "Lịch sử lệnh canonical": "Canonical command history", "Lọc quy tắc…": "Filter rules…", "Lọc theo domain hoặc đường dẫn…": "Filter by domain or path…", "Mỗi dòng 1 URL hoặc domain": "One URL or domain per line", "Mỗi dòng 1 URL đầy đủ": "One full URL per line", "Sửa trong ô Đặt canonical": "Edit in Set canonical", "Thu gọn": "Collapse", "Tìm domain…": "Search domain…", "Xem quy tắc": "View rules", "Xem tất cả": "View all", "cần URL đầy đủ có tên domain, vd": "needs a full URL with the domain, e.g.", "quy tắc": "rules", "Đã chép quy tắc lên ô Đặt canonical — sửa rồi bấm Thêm quy tắc & áp dụng": "Rules copied into Set canonical — edit them, then click Add rules & apply", "Đặt canonical": "Set canonical", "Theo quy tắc": "Rules only", "Mọi trang": "All pages", "Tắt": "Off", "Đổi chế độ": "Changed mode", "Bỏ tất cả quy tắc": "Remove all rules", "Dòng": "Line"});
  function T(vi) { return LANG() === "en" && EN[vi] ? EN[vi] : vi; }
  function M(o) { return o && typeof o === "object" ? (LANG() === "en" ? o.en : o.vi) : o; }
  var ACTIONS = {
    "cf.add": ["Thêm kết nối Cloudflare", "Added Cloudflare connection"], "cf.update": ["Sửa kết nối Cloudflare", "Updated Cloudflare connection"],
    "cf.remove": ["Gỡ kết nối Cloudflare", "Removed Cloudflare connection"], "redirect.apply": ["Áp dụng chuyển hướng", "Applied redirects"],
    "redirect.remove": ["Xóa chuyển hướng", "Deleted redirects"],
    "canonical.set": ["Đặt canonical", "Set canonical"], "canonical.mode": ["Đổi chế độ canonical", "Changed canonical mode"], "canonical.clear": ["Bỏ tất cả quy tắc canonical", "Removed all canonical rules"], "telegram.301": ["301 qua Telegram", "301 via Telegram"], "rotation.rotate": ["301 tự động", "Auto 301"], "rotation.save": ["Lưu danh sách xoay", "Saved rotation list"], "rotation.delete": ["Xoá danh sách xoay", "Deleted rotation list"], "telegram.link": ["Liên kết Telegram", "Linked Telegram"], "telegram.unlink": ["Ngắt liên kết Telegram", "Unlinked Telegram"], "monitor.alert": ["Cảnh báo giám sát", "Monitoring alert"],
  };

  /* ================= API ================= */
  async function api(method, path, body) {
    var res;
    try {
      res = await fetch("/api/defense" + path, {
        method: method,
        headers: Object.assign({ "x-rc-lang": LANG(), accept: "application/json" }, body ? { "content-type": "application/json" } : {}),
        body: body ? JSON.stringify(body) : undefined,
        credentials: "same-origin",
      });
    } catch (e) { throw new Error(T("Lỗi mạng")); }
    var data = await res.json().catch(function () { return {}; });
    if (res.status === 401) throw new Error(T("Cần đăng nhập để dùng tính năng này."));
    if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
    return data;
  }

  var toastT;
  function toast(m) {
    var el = $("#toast");
    if (!el) { alert(m); return; }
    el.textContent = m; el.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove("show"); }, 2600);
  }
  async function busy(btn, fn) {
    var old = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="df-spin"></span> ' + old;
    try { return await fn(); } catch (e) { toast(e.message); } finally { btn.disabled = false; btn.innerHTML = old; }
  }
  function confirmBox(html, okLabel, danger) {
    return new Promise(function (resolve) {
      var back = document.createElement("div");
      back.className = "df-modal-back";
      back.innerHTML = '<div class="panel df-modal"><div class="phead"><h2>' + T("Xác nhận") + '</h2></div><div class="pbody">' + html +
        '<div style="display:flex;gap:9px;justify-content:flex-end;margin-top:16px"><button class="btn ghost" data-x="0">' + T("Hủy") + '</button><button class="btn ' + (danger ? "df-danger" : "primary") + '" data-x="1">' + esc(okLabel || T("Đồng ý")) + '</button></div></div></div>';
      document.body.appendChild(back);
      back.addEventListener("click", function (e) {
        var b = e.target.closest("[data-x]");
        if (b || e.target === back) { back.remove(); resolve(!!(b && b.getAttribute("data-x") === "1")); }
      });
    });
  }
  function fmtTime(s) {
    if (!s) return "—";
    var d = new Date(String(s).indexOf("T") > 0 || /Z$/.test(s) ? s : String(s).replace(" ", "T") + "Z");
    if (isNaN(d)) return esc(s);
    return d.toLocaleString(LANG() === "en" ? "en-GB" : "vi-VN", { dateStyle: "short", timeStyle: "short" });
  }
  function downloadCsv(name, rows) {
    var csv = "﻿" + rows.map(function (r) { return r.map(function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; }).join(","); }).join("\n");
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = name; a.click();
  }
  var ICON_INFO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>';
  function errBox(e) { return '<div class="note df-bad">' + ICON_INFO + "<div>" + esc(e.message || e) + "</div></div>"; }
  var LOADING = '<div class="df-loading"><span class="df-spin"></span></div>';

  /* ================= Khung trang ================= */
  var TABS = [["domains", "Tên miền"], ["bulk", "301 hàng loạt"], ["rotate", "301 tự động"], ["active", "Đang hoạt động"], ["canon", "Canonical"], ["conn", "Kết nối Cloudflare"], ["log", "Nhật ký"], ["guide", "Hướng dẫn"]];
  var state = { tab: "domains", draft: null };
  var section;

  function mount() {
    var nav = $("#nav"), scroll = $(".scroll");
    if (!nav || !scroll || $("#view-defense")) return;
    // CSS riêng (dùng biến màu của Raccoon)
    var st = document.createElement("style");
    st.textContent =
      ".df-tabs{display:flex;gap:4px;border-bottom:1px solid var(--line);margin:0 0 18px;overflow-x:auto}" +
      ".df-tabs button{background:none;border:0;border-bottom:2px solid transparent;color:var(--muted);padding:10px 14px;font:600 .82rem 'Sora',sans-serif;cursor:pointer;white-space:nowrap;margin-bottom:-1px}" +
      ".df-tabs button:hover{color:var(--fg)}.df-tabs button.on{color:var(--accent);border-bottom-color:var(--accent)}" +
      ".df-row{display:flex;gap:9px;flex-wrap:wrap;align-items:center}.df-sp{flex:1 1 auto}" +
      ".df-chk{display:flex;gap:9px;align-items:flex-start;font-size:.8rem;color:var(--fg);cursor:pointer;margin:8px 0}.df-chk input{margin-top:3px;accent-color:var(--accent)}" +
      ".df-sub{font-size:.66rem;text-transform:uppercase;letter-spacing:.07em;color:var(--faint);font-weight:700;margin:14px 0 2px}" +
      ".df-muted{color:var(--muted);font-size:.76rem}.df-mono{font-family:'IBM Plex Mono',monospace;font-size:.74rem;word-break:break-all}" +
      ".df-bad{background:var(--crit-soft)!important;border-color:#5a2328!important;color:var(--crit)!important}.df-bad svg{color:var(--crit)!important}" +
      ".df-warn{background:var(--warn-soft)!important;border-color:#5a4512!important;color:var(--warn)!important}.df-warn svg{color:var(--warn)!important}" +
      ".df-good{background:var(--ok-soft)!important;border-color:#16503c!important;color:var(--ok)!important}.df-good svg{color:var(--ok)!important}" +
      ".df-danger{color:var(--crit)!important}.df-danger:hover{border-color:var(--crit)!important}" +
      ".df-spin{width:13px;height:13px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;display:inline-block;animation:dfspin .7s linear infinite;vertical-align:-2px}" +
      "@keyframes dfspin{to{transform:rotate(360deg)}}.df-loading{padding:36px;text-align:center;color:var(--muted)}" +
      ".df-modal-back{position:fixed;inset:0;background:rgba(3,6,14,.65);display:grid;place-items:center;z-index:70;padding:16px}.df-modal{width:min(520px,100%)}" +
      ".df-bar{height:6px;background:var(--line);border-radius:99px;overflow:hidden;margin:10px 0}.df-bar i{display:block;height:100%;background:var(--accent);transition:width .4s}" +
      ".df-iss{font-size:.74rem;line-height:1.45}.df-iss .x{color:var(--crit)}.df-iss .w{color:var(--warn)}" +
      ".df-tbl{max-height:560px;overflow:auto}.df-tbl thead th{position:sticky;top:0;z-index:1}" +
      "td.df-num,th.df-num{text-align:right;font-variant-numeric:tabular-nums}" +
      ".cn-pair{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:start}.cn-arrow{align-self:center;color:var(--accent);font-size:1.3rem;font-weight:700;padding-top:22px}" +
      ".cn-box{display:flex;border:1px solid var(--line);border-radius:9px;overflow:hidden;background:var(--bg)}.cn-box:focus-within{border-color:var(--accent-2)}" +
      ".cn-box textarea{border:0!important;border-radius:0!important;flex:1 1 auto;min-width:0;font-size:.8rem!important;line-height:22px!important;padding:10px 12px!important;resize:vertical;white-space:pre;overflow-x:auto}" +
      ".cn-nums{flex:0 0 auto;width:34px;padding:10px 6px 10px 0;text-align:right;color:var(--faint);font:.72rem/22px 'IBM Plex Mono',monospace;white-space:pre;overflow:hidden;background:var(--panel);border-right:1px solid var(--line-soft);user-select:none}" +
      ".fld em{font-style:normal;font-weight:500}" +
      ".dg-wrap{display:grid;grid-template-columns:220px minmax(0,1fr);gap:16px;align-items:start}@media (max-width:1100px){.dg-wrap{grid-template-columns:minmax(0,1fr)}.dg-toc{position:static!important}}.dg-toc{position:sticky;top:12px}.dg-toc a{display:block;color:var(--muted);font-size:.8rem;padding:6px 0;text-decoration:none;border-bottom:1px solid var(--line-soft)}.dg-toc a:hover{color:var(--accent)}" +
      ".dg-sec{margin:0 0 12px;scroll-margin-top:12px}.dg-sec>summary{cursor:pointer;list-style:none;padding:14px 18px;font:600 .95rem 'Sora',sans-serif;display:flex;justify-content:space-between;align-items:center}.dg-sec>summary::-webkit-details-marker{display:none}" +
      ".dg-sec>summary::after{content:'+';color:var(--accent);font-size:1.2rem}.dg-sec[open]>summary::after{content:'−'}.dg-sec[open]>summary{border-bottom:1px solid var(--line)}" +
      ".dg-body{font-size:.84rem;line-height:1.6}.dg-body p{margin:0 0 10px}.dg-body a{color:var(--accent)}.dg-body td,.dg-body th{font-size:.78rem;vertical-align:top}" +
      ".dg-step{display:flex;gap:12px;margin:0 0 14px}.dg-n{flex:0 0 26px;height:26px;border-radius:50%;background:var(--accent-soft);color:var(--accent);display:grid;place-items:center;font:700 .78rem 'Sora',sans-serif}.dg-t{color:var(--muted);margin-top:2px}" +
      "@media (max-width:820px){.dg-wrap{grid-template-columns:1fr}.dg-toc{position:static}.df-grid4{grid-template-columns:1fr 1fr!important}.cn-pair{grid-template-columns:1fr}.cn-arrow{transform:rotate(90deg);justify-self:center;padding:0}}";
    document.head.appendChild(st);

    // Mục menu: đặt ở cuối nhóm "Xử lý" (trước nhóm "Hệ thống")
    var btn = document.createElement("button");
    btn.className = "nav-item";
    btn.setAttribute("data-view", "defense");
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 4 5v6c0 5 3.5 8.5 8 11 4.5-2.5 8-6 8-11V5l-8-3Z"/><path d="M8 12h8M13 9l3 3-3 3"/></svg><span id="df-navlbl"></span>';
    var seps = $$(".nav-sep", nav);
    var before = seps.length ? seps[seps.length - 1] : null;
    if (before) nav.insertBefore(btn, before); else nav.appendChild(btn);

    section = document.createElement("section");
    section.id = "view-defense";
    section.className = "page wide";
    section.hidden = true;
    scroll.appendChild(section);

    // Raccoon tự ẩn các trang của nó khi bấm menu; ta chỉ cần ẩn/hiện trang của mình
    nav.addEventListener("click", function (e) {
      var b = e.target.closest(".nav-item");
      if (!b) return;
      if (b.getAttribute("data-view") === "defense") {
        $$("section.page", scroll).forEach(function (s) { if (s !== section) s.hidden = true; });
        section.hidden = false;
        render();
      } else {
        section.hidden = true;
      }
    });
    // Đổi ngôn ngữ → vẽ lại
    ["#lang-toggle", "#login-lang"].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener("click", function () { setTimeout(function () { label(); if (!section.hidden) render(); }, 0); });
    });
    label();
  }
  function label() { var l = $("#df-navlbl"); if (l) l.textContent = T("Điều hướng & Canonical"); }

  function render() {
    section.innerHTML =
      '<div style="margin-bottom:16px"><h2 style="font-size:1.25rem">' + T("Điều hướng & Canonical") + '</h2><p class="df-muted" style="margin:6px 0 0;max-width:80ch">' +
      T("Chuyển hướng 301 và đặt canonical cho tên miền từ mọi tài khoản Cloudflare của bạn, hàng loạt, và theo dõi chúng luôn chạy đúng.") + "</p></div>" +
      '<div class="df-tabs">' + TABS.map(function (t) { return '<button data-tab="' + t[0] + '" class="' + (state.tab === t[0] ? "on" : "") + '">' + T(t[1]) + "</button>"; }).join("") + "</div>" +
      '<div id="df-body">' + LOADING + "</div>";
    $$(".df-tabs button", section).forEach(function (b) { b.onclick = function () { state.tab = b.getAttribute("data-tab"); render(); }; });
    var body = $("#df-body", section);
    var fn = { domains: tabDomains, bulk: tabBulk, rotate: tabRotate, active: tabActive, canon: tabCanon, conn: tabConn, log: tabLog, guide: tabGuide }[state.tab];
    Promise.resolve(fn(body)).catch(function (e) { body.innerHTML = errBox(e); });
  }
  function go(tab) { state.tab = tab; render(); }

  /* ================= Tab: Tên miền ================= */
  async function tabDomains(body) {
    // Danh sách domain hiện ngay; chuyển hướng (phải đọc rule của từng domain, chậm khi có hàng trăm domain) nạp sau
    var r = await Promise.all([api("GET", "/domains"), api("GET", "/connections")]);
    var domains = r[0].domains, conns = r[1].connections, reds = null;
    if (!conns.length) return emptyConn(body);
    var byHost = {};
    var errs = r[0].errors || [];
    body.innerHTML =
      '<div class="grid3 df-grid4" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">' +
        stat(T("Tên miền đã kết nối"), domains.length) + stat(T("Kết nối Cloudflare đang dùng"), conns.length) +
        '<div id="df-st-red" style="display:contents">' + stat(T("Chuyển hướng đang chạy"), '<span class="df-spin"></span>') + '</div><div id="df-st-bad" style="display:contents">' + stat(T("Chuyển hướng lỗi"), '<span class="df-spin"></span>') + "</div></div>" +
      '<div id="df-rednote" class="df-muted" style="margin:-6px 0 12px"><span class="df-spin"></span> ' + T("Đang đọc chuyển hướng của") + " " + domains.length + " " + T("domain… lần đầu có thể mất 1–2 phút, bạn vẫn thao tác được bình thường.") + "</div>" +
      errs.map(function (e) { return '<div class="note df-bad" style="margin-bottom:10px">' + ICON_INFO + "<div><b>" + esc(e.connName) + "</b>: " + esc(e.error) + "</div></div>"; }).join("") +
      '<div class="panel"><div class="phead" style="align-items:center"><div class="df-row">' +
        '<input class="inp" id="df-dq" placeholder="' + T("Lọc tên miền…") + '" style="width:220px">' +
        '<select class="inp" id="df-dc" style="width:auto"><option value="">' + T("Mọi kết nối") + "</option>" + conns.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + "</option>"; }).join("") + "</select>" +
        '<button class="btn ghost" id="df-dr">' + T("Tải lại") + "</button></div>" +
        '<div class="df-row"><span class="df-muted" id="df-dsel"></span><input class="inp" id="df-dt" placeholder="' + T("Nhập URL đích (vd https://brand.vn)") + '" style="width:240px">' +
        '<button class="btn primary" id="df-dgo">' + T("301 các domain đã chọn về…") + "</button></div></div>" +
      '<div class="pbody" style="padding:0"><div class="tbl-wrap df-tbl" style="border:0;border-radius:0"><table><thead><tr>' +
        '<th style="width:34px"><input type="checkbox" id="df-dall"></th><th>' + T("Tên miền") + "</th><th>" + T("Tài khoản CF") + "</th><th>" + T("Trạng thái") + "</th><th>" + T("Đang chuyển về") + "</th><th>" + T("Kiểm tra") + "</th></tr></thead>" +
        '<tbody id="df-drows"></tbody></table></div></div></div>';
    var shown = [];
    function rows() {
      var q = $("#df-dq").value.trim().toLowerCase(), c = $("#df-dc").value;
      shown = domains.filter(function (d) { return (!q || d.name.indexOf(q) >= 0) && (!c || d.connId === c); });
      $("#df-drows").innerHTML = shown.length ? shown.map(function (d, i) {
        var red = byHost[d.name];
        return "<tr><td><input type=\"checkbox\" data-i=\"" + i + "\"></td><td><b class=\"df-mono\" style=\"font-size:.8rem\">" + esc(d.name) + "</b></td>" +
          '<td class="df-muted">' + esc(d.connName) + (d.accountName && d.accountName !== d.connName ? "<br>" + esc(d.accountName) : "") + "</td>" +
          "<td>" + (d.status === "active" ? '<span class="badge b-ok">active</span>' : '<span class="badge b-warn">' + esc(d.status) + "</span>") + "</td>" +
          '<td class="df-mono">' + (red ? esc(red.target) : reds ? '<span class="df-muted">—</span>' : '<span class="df-muted">…</span>') + "</td>" +
          "<td>" + (red ? checkBadge(red.check) : "") + "</td></tr>";
      }).join("") : '<tr><td colspan="6" class="df-muted" style="text-align:center;padding:24px">' + T("Không có mục khớp") + "</td></tr>";
      $$("[data-i]", body).forEach(function (cb) { cb.onchange = sel; });
      $("#df-dall").checked = false; sel();
    }
    function picked() { return $$("[data-i]:checked", body).map(function (cb) { return shown[+cb.getAttribute("data-i")]; }); }
    function sel() { $("#df-dsel").textContent = T("Đã chọn") + ": " + picked().length; }
    $("#df-dq").oninput = rows; $("#df-dc").onchange = rows;
    $("#df-dall").onchange = function (e) { $$("[data-i]", body).forEach(function (cb) { cb.checked = e.target.checked; }); sel(); };
    $("#df-dr").onclick = function (e) { busy(e.currentTarget, async function () { await api("GET", "/domains?refresh=1"); render(); }); };
    // nạp chuyển hướng ở nền rồi điền vào bảng (bỏ qua nếu người dùng đã chuyển tab)
    var drows = $("#df-drows");
    api("GET", "/redirects").then(function (d) {
      if (!document.body.contains(drows)) return;
      reds = d.items || [];
      reds.forEach(function (x) { if (x.wholeDomain && x.enabled !== false && x.host && (!byHost[x.host] || x.managed)) byHost[x.host] = x; });
      var failing = reds.filter(function (x) { return x.check && !x.check.ok; }).length;
      $("#df-st-red").innerHTML = stat(T("Chuyển hướng đang chạy"), reds.length);
      $("#df-st-bad").innerHTML = stat(T("Chuyển hướng lỗi"), failing, failing ? "var(--crit)" : "");
      $("#df-rednote").remove();
      var keep = $$("[data-i]:checked", body).map(function (cb) { return shown[+cb.getAttribute("data-i")].name; });
      rows();
      $$("[data-i]", body).forEach(function (cb) { if (keep.indexOf(shown[+cb.getAttribute("data-i")].name) >= 0) cb.checked = true; });
      sel();
    }).catch(function (e) {
      if (!document.body.contains(drows)) return;
      reds = [];
      $("#df-rednote").textContent = T("Không đọc được danh sách chuyển hướng") + ": " + e.message;
      $("#df-st-red").innerHTML = stat(T("Chuyển hướng đang chạy"), "—"); $("#df-st-bad").innerHTML = stat(T("Chuyển hướng lỗi"), "—");
    });
    $("#df-dgo").onclick = function () {
      var p = picked(), t = $("#df-dt").value.trim();
      if (!p.length) return toast(T("Chọn ít nhất 1 domain"));
      if (!t) { $("#df-dt").focus(); return toast(T("Nhập URL đích (vd https://brand.vn)")); }
      state.draft = p.map(function (d) { return d.name + "\t" + t; }).join("\n");
      state.autoPreview = true;
      go("bulk");
    };
    rows();
  }
  function stat(k, v, color) { return '<div class="stat"><div class="k">' + esc(k) + '</div><div class="v tnum"' + (color ? ' style="color:' + color + '"' : "") + ">" + v + "</div></div>"; }
  function checkBadge(c) {
    if (!c) return '<span class="badge" style="background:var(--raised);color:var(--muted)">' + T("Chưa kiểm tra") + "</span>";
    return c.ok ? '<span class="badge b-ok" title="' + esc(fmtTime(c.checkedAt)) + '">' + T("Chạy đúng") + "</span>"
      : '<span class="badge b-crit" title="' + esc((c.error || ("HTTP " + c.status)) + (c.location ? " → " + c.location : "")) + '">' + T("Lỗi") + (c.status ? " " + c.status : "") + "</span>";
  }
  function emptyConn(body) {
    body.innerHTML = '<div class="panel"><div class="pbody" style="text-align:center;padding:40px 20px"><p class="df-muted" style="margin:0 0 14px">' + T("Chưa có kết nối Cloudflare nào.") + "</p>" +
      '<button class="btn primary" id="df-first">' + T("Thêm kết nối đầu tiên") + "</button>" +
      '<p style="margin:14px 0 0"><a href="#" id="df-firstg" style="color:var(--accent);font-size:.82rem">' + T("Lần đầu dùng? Xem hướng dẫn 3 bước") + " →</a></p></div></div>";
    $("#df-first").onclick = function () { go("conn"); };
    $("#df-firstg").onclick = function (e) { e.preventDefault(); openGuide("quick"); };
  }

  /* ================= Tab: 301 hàng loạt ================= */
  function tabBulk(body) {
    var draft = state.draft;
    if (draft == null) { try { draft = localStorage.getItem("rc_df_draft") || ""; } catch (e) { draft = ""; } }
    state.draft = null;
    body.innerHTML =
      '<div class="grid2" style="grid-template-columns:3fr 2fr;align-items:start">' +
      '<div class="panel"><div class="phead" style="align-items:center"><h2 style="font-size:1rem">' + T("Danh sách chuyển hướng") + "</h2>" +
        '<label class="btn ghost" style="cursor:pointer">' + T("Nhập file CSV/TXT") + '<input type="file" id="df-file" accept=".csv,.txt,.tsv" hidden></label></div>' +
        '<div class="pbody"><textarea id="df-text" hidden></textarea>' +
          '<div class="cn-pair">' +
            '<label class="fld"><span>' + T("Domain / URL cũ") + ' <em class="df-muted" id="df-lc"></em></span>' +
              '<div class="cn-box"><div class="cn-nums" id="df-ln"></div><textarea class="inp mono" id="df-old" rows="14" wrap="off" spellcheck="false" placeholder="old-brand.com\nbrand-sale.net\nbrand.com/old-page/"></textarea></div></label>' +
            '<div class="cn-arrow">→</div>' +
            '<label class="fld"><span>' + T("301 sang") + ' <em class="df-muted" id="df-rc"></em></span>' +
              '<div class="cn-box"><div class="cn-nums" id="df-rn"></div><textarea class="inp mono" id="df-new" rows="14" wrap="off" spellcheck="false" placeholder="https://brand.com\nhttps://brand.com\nhttps://brand.com/new-page/"></textarea></div></label></div>' +
          '<div id="df-pcheck" class="df-muted" style="margin-top:8px;min-height:18px"></div>' +
        '<p class="df-muted" style="margin:6px 0 0">' + T("Ô trái: mỗi dòng 1 domain hoặc URL cũ. Ô phải: đích 301 ở dòng tương ứng — ô phải chỉ 1 dòng = mọi domain bên trái cùng về đích đó. Nguồn chỉ có tên miền = chuyển cả domain; không cần ghi http/https ở nguồn.") + "</p></div></div>" +
      '<div class="panel"><div class="phead"><h2 style="font-size:1rem">' + T("Tùy chọn") + '</h2></div><div class="pbody">' +
        '<label class="fld"><span>' + T("Kiểu chuyển hướng") + '</span><select class="inp" id="df-mode">' +
          '<option value="pagerule">' + T("Page Rules — Forwarding URL kiểu /$1 (mặc định)") + '</option><option value="rule">' + T("Redirect Rules — theo từng domain") + '</option>' +
          '<option value="bulk">' + T("Bulk Redirects — cấp tài khoản (số lượng lớn)") + '</option></select></label><p class="df-muted" id="df-modehint" style="margin:6px 0 12px"></p>' +
        '<label class="fld"><span>' + T("Mã chuyển hướng") + '</span><select class="inp" id="df-code">' +
          '<option value="301">' + T("301 — Vĩnh viễn (chuyển SEO sang đích)") + '</option><option value="302">' + T("302 — Tạm thời") + "</option>" +
          '<option value="308">' + T("308 — Vĩnh viễn, giữ phương thức") + '</option><option value="307">' + T("307 — Tạm thời, giữ phương thức") + "</option></select></label>" +
        chk("df-q", T("Giữ query string (?utm=…)"), true) +
        '<div class="df-sub">' + T("Với dòng chuyển cả domain") + "</div>" + chk("df-path", T("Giữ nguyên đường dẫn (cu.com/abc → moi.com/abc)"), true) + chk("df-subd", T("Áp dụng cho cả www và subdomain"), false) +
        '<div class="df-sub">' + T("Với dòng chuyển 1 URL") + "</div>" + chk("df-subp", T("Khớp cả các đường dẫn con bên dưới"), false) +
        '<div class="df-sub">DNS</div>' + chk("df-dns", T("Tự tạo bản ghi A proxied cho tên miền nguồn chưa có bản ghi"), true) +
        '<p class="df-muted" style="margin:4px 0 14px">' + T("Chuyển hướng chỉ chạy khi tên miền nguồn đi qua proxy Cloudflare (đám mây cam). Bản ghi mới trỏ về 192.0.2.1 — IP giả chuẩn, chỉ dùng cho domain không còn chạy web.") + "</p>" +
        '<button class="btn primary" id="df-prev" style="width:100%;justify-content:center">' + T("Xem trước") + "</button></div></div></div>" +
      '<div id="df-res" style="margin-top:16px"></div>';

    var HINT = { rule: "Tạo rule 301 ngay trong từng domain (Rules → Redirect Rules), hiện trong dashboard của domain đó. Đây là bản thay thế Page Rules của Cloudflare. Gói Free: 10 rule mỗi domain.",
      pagerule: "Tạo Page Rule “Forwarding URL” giống cách làm tay trên Cloudflare: cu.com/* → https://moi.com/$1. Gói Free chỉ 3 Page Rule mỗi domain — domain nào hết lượt, Raccoon tự tạo Redirect Rule thay (vẫn giữ đường dẫn).",
      bulk: "Một danh sách chung cho cả tài khoản Cloudflare (Rules → Bulk Redirects), không hiện trong từng domain. Gói Free: 10.000 chuyển hướng mỗi tài khoản." };
    // Khoá v2: mặc định mới là Page Rules /$1 — lựa chọn cũ (lưu với khoá v1) không còn dùng
    try { var sm = localStorage.getItem("rc_df_mode2"); if (sm) $("#df-mode").value = sm; } catch (e) {}
    function modeHint() {
      var m = $("#df-mode").value;
      $("#df-modehint").textContent = T(HINT[m]);
      // Page Rules chỉ có 301/302
      $$("#df-code option").forEach(function (o) { o.disabled = m === "pagerule" && (o.value === "307" || o.value === "308"); });
      if (m === "pagerule" && +$("#df-code").value > 302) $("#df-code").value = "301";
      try { localStorage.setItem("rc_df_mode2", m); } catch (e) {}
    }
    $("#df-mode").onchange = modeHint; modeHint();
    function opts() {
      return { mode: $("#df-mode").value, statusCode: +$("#df-code").value, keepQuery: $("#df-q").checked, keepPath: $("#df-path").checked, includeSubdomains: $("#df-subd").checked, subpaths: $("#df-subp").checked, createDns: $("#df-dns").checked };
    }
    // ---- 2 ô đối xứng: dòng i bên trái → dòng i bên phải; ghép thành văn bản "nguồn<TAB>đích" cho máy chủ ----
    var oldB = $("#df-old"), newB = $("#df-new"), hid = $("#df-text");
    var lns = function (t) { return t.value.split(/\r?\n/); };
    function loadPairs(text) { // văn bản 2 cột (nháp, CSV, từ tab Tên miền) → 2 ô
      var L = [], R = [];
      String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/).forEach(function (l) {
        var p = l.trim().split(/\s*(?:->|→|=>|\t|;|,)\s*|\s+/).filter(Boolean);
        L.push(p[0] || ""); R.push(p[1] || "");
      });
      while (L.length && !L[L.length - 1] && !R[R.length - 1]) { L.pop(); R.pop(); }
      var tg = R.filter(Boolean);
      // mọi dòng cùng 1 đích → gọn thành 1 dòng bên phải
      if (L.length > 1 && tg.length === L.filter(Boolean).length && tg.every(function (x) { return x === tg[0]; })) R = [tg[0]];
      oldB.value = L.join("\n"); newB.value = R.join("\n");
    }
    function combine() {
      var L = lns(oldB), R = lns(newB);
      while (L.length && !L[L.length - 1].trim()) L.pop();
      while (R.length && !R[R.length - 1].trim()) R.pop();
      var one = R.length === 1 && R[0].trim() && L.length > 1;
      var miss = [], out = L.map(function (l, i) {
        l = l.trim(); if (!l) return "";
        var t = (one ? R[0] : R[i] || "").trim();
        if (!t) miss.push(i + 1);
        return t ? l + "\t" + t : l;
      });
      return { text: out.join("\n"), one: one, miss: miss, nL: L.filter(function (x) { return x.trim(); }).length, nR: R.filter(function (x) { return x.trim(); }).length, rawL: L.length, rawR: R.length };
    }
    function pnums(box, el) { var n = Math.max(lns(box).length, 14), h = ""; for (var i = 1; i <= n; i++) h += i + "\n"; el.textContent = h; el.scrollTop = box.scrollTop; }
    function prefresh() {
      pnums(oldB, $("#df-ln")); pnums(newB, $("#df-rn"));
      var c = combine();
      hid.value = c.text;
      try { localStorage.setItem("rc_df_draft", c.text); } catch (x) {}
      $("#df-lc").textContent = "(" + c.nL + ")"; $("#df-rc").textContent = "(" + c.nR + ")";
      var m = [];
      if (c.one) m.push('<span style="color:var(--accent)">' + T("Ô phải chỉ có 1 dòng → mọi domain bên trái cùng 301 về đích này") + "</span>");
      else if (c.miss.length) m.push('<span style="color:var(--warn)">' + T("Thiếu đích ở dòng") + " " + c.miss.slice(0, 8).join(", ") + (c.miss.length > 8 ? "…" : "") + "</span>");
      if (!c.one && c.rawR > c.rawL && c.nR) m.push('<span style="color:var(--warn)">' + T("Ô phải nhiều dòng hơn ô trái") + " (" + c.rawL + " / " + c.rawR + ")</span>");
      $("#df-pcheck").innerHTML = m.join(" · ");
    }
    var psync = false;
    [[oldB, newB], [newB, oldB]].forEach(function (pr) {
      pr[0].addEventListener("scroll", function () {
        if (psync) return; psync = true;
        pr[1].scrollTop = pr[0].scrollTop; $("#df-ln").scrollTop = oldB.scrollTop; $("#df-rn").scrollTop = newB.scrollTop;
        psync = false;
      });
      pr[0].addEventListener("input", prefresh);
    });
    loadPairs(draft); prefresh();
    $("#df-file").onchange = async function (e) {
      var f = e.target.files[0]; if (!f) return;
      loadPairs(await f.text()); prefresh();
    };
    $("#df-prev").onclick = function (e) { busy(e.currentTarget, preview); };
    if (state.autoPreview) { state.autoPreview = false; busy($("#df-prev"), preview); }

    async function preview() {
      prefresh();
      var text = $("#df-text").value;
      var o = opts();
      var p = await api("POST", "/redirects/preview", { text: text, options: o });
      var bad = p.rows.filter(function (r) { return r.issues.length; }), same = p.rows.filter(function (r) { return r.unchanged; });
      var ready = p.rows.filter(function (r) { return !r.issues.length && !r.unchanged; });
      var repl = ready.filter(function (r) { return r.replaces; });
      var ovr = ready.reduce(function (n, r) { return n + ((r.overrides || []).length); }, 0);
      var dnsOff = ready.filter(function (r) { return r.dns === "not_proxied"; }), dnsMiss = ready.filter(function (r) { return r.dns === "missing"; });
      $("#df-res").innerHTML =
        '<div class="panel"><div class="phead" style="align-items:center"><div class="df-row"><h2 style="font-size:1rem">' + T("Xem trước kết quả") + "</h2>" +
          '<span class="badge b-ok">' + ready.length + " " + T("sẽ áp dụng") + "</span>" + (repl.length ? '<span class="badge b-warn">' + repl.length + " " + T("thay thế cái cũ") + "</span>" : "") +
          (ovr ? '<span class="badge b-warn">' + T("gỡ") + " " + ovr + " " + T("rule cũ bị đè") + "</span>" : "") +
          (same.length ? '<span class="badge b-info">' + same.length + " " + T("đã có, bỏ qua") + "</span>" : "") + (bad.length ? '<span class="badge b-crit">' + bad.length + " " + T("lỗi, bỏ qua") + "</span>" : "") + "</div>" +
          '<button class="btn primary" id="df-apply" ' + (ready.length ? "" : "disabled") + ">" + T("Áp dụng") + " " + ready.length + " " + T("chuyển hướng") + "</button></div>" +
        '<div class="pbody">' +
          (p.connectionErrors || []).map(function (x) { return '<div class="note df-bad" style="margin-bottom:8px">' + ICON_INFO + "<div><b>" + esc(x.connName) + "</b>: " + esc(x.error) + "</div></div>"; }).join("") +
          (p.groups.length ? '<p class="df-muted" style="margin:0 0 10px">' + T("Theo kết nối:") + " " + p.groups.map(function (g) { return "<b>" + esc(g.connName) + "</b>" + (g.accountName && g.accountName !== g.connName ? " / " + esc(g.accountName) : "") + ": " + g.count + (g.existing != null ? " (" + T("đang có") + " " + g.existing + ")" : ""); }).join(" · ") + "." + (o.mode === "bulk" ? " " + T("Giới hạn gói Free của Cloudflare: 10.000 chuyển hướng mỗi tài khoản.") : "") + "</p>" : "") +
          (dnsOff.length ? '<div class="note df-warn" style="margin-bottom:8px">' + ICON_INFO + "<div>" + dnsOff.length + " " + T("tên miền nguồn đang DNS only (đám mây xám): chuyển hướng sẽ không chạy cho tới khi bật proxy. Raccoon không tự bật vì có thể ảnh hưởng site đang chạy.") + "</div></div>" : "") +
          (dnsMiss.length && !o.createDns ? '<div class="note df-warn" style="margin-bottom:8px">' + ICON_INFO + "<div>" + dnsMiss.length + " " + T("tên miền nguồn chưa có bản ghi DNS nên chuyển hướng sẽ không chạy. Bật “Tự tạo bản ghi A proxied” hoặc tự thêm.") + "</div></div>" : "") +
          '<div class="tbl-wrap df-tbl"><table><thead><tr><th class="df-num">' + T("Dòng") + "</th><th>" + T("Nguồn") + "</th><th>" + T("Đích") + "</th><th>" + T("Tài khoản CF") + "</th><th>DNS</th><th>" + T("Ghi chú") + "</th></tr></thead><tbody>" +
          p.rows.map(function (r) {
            var dnsCell = r.dns === "ok" ? '<span class="badge b-ok">proxied</span>' : r.dns === "missing" ? '<span class="badge ' + (o.createDns ? "b-info" : "b-crit") + '">' + T(o.createDns ? "sẽ tạo" : "chưa có") + "</span>" : r.dns === "not_proxied" ? '<span class="badge b-crit">DNS only</span>' : "";
            var notes = r.issues.map(function (x) { return '<div class="x">✕ ' + esc(M(x)) + "</div>"; }).join("") +
              (r.unchanged ? '<div class="df-muted">' + T("Đã có y hệt — bỏ qua") + "</div>" : "") +
              (r.replaces ? '<div class="w">' + T("Thay đích cũ:") + ' <span class="df-mono">' + esc(r.replaces) + "</span></div>" : "") +
              r.warnings.map(function (x) { return '<div class="w">! ' + esc(M(x)) + "</div>"; }).join("");
            return '<tr><td class="df-num df-muted">' + r.line + '</td><td class="df-mono">' + esc(r.source || r.raw) + (r.wholeDomain ? ' <span class="badge b-info">' + T("cả domain") + "</span>" : "") + "</td>" +
              '<td class="df-mono">' + esc(r.target || "") + '</td><td class="df-muted">' + esc(r.connName || "") + "</td><td>" + dnsCell + '</td><td class="df-iss">' + (notes || '<span class="badge b-ok">OK</span>') + "</td></tr>";
          }).join("") + "</tbody></table></div></div></div>";

      if (ready.length) $("#df-apply").onclick = async function () {
        var code = $("#df-code").value;
        var ok = await confirmBox("<p style=\"margin:0\">" + T("Áp dụng") + " <b>" + ready.length + "</b> " + T("chuyển hướng") + " " + code + (repl.length ? " (" + repl.length + " " + T("thay thế cái cũ") + ")" : "") + "?</p>" +
          (code === "301" || code === "308" ? '<p class="df-muted" style="margin:10px 0 0">' + T("Chuyển hướng vĩnh viễn bị trình duyệt nhớ lâu — đổi lại sau thì người đã truy cập có thể vẫn bị chuyển theo đích cũ.") + "</p>" : ""), T("Áp dụng"));
        if (!ok) return;
        var j = await api("POST", "/redirects/apply", { text: text, options: o });
        pollJob(j.id);
      };
    }
  }
  function chk(id, label, on) { return '<label class="df-chk"><input type="checkbox" id="' + id + '"' + (on ? " checked" : "") + "><span>" + esc(label) + "</span></label>"; }

  function pollJob(id) {
    var box = $("#df-res"), first = true;
    async function tick() {
      var j;
      try { j = await api("GET", "/jobs/" + id); } catch (e) { box.innerHTML = errBox(e); return; }
      if (j.status === "running") {
        var pct = j.total ? Math.round((j.done / j.total) * 100) : 5;
        box.innerHTML = '<div class="panel"><div class="pbody"><b>' + T("Đang áp dụng…") + "</b> " + j.done + "/" + (j.total || "…") + '<div class="df-bar"><i style="width:' + pct + '%"></i></div></div></div>';
        if (first) { first = false; box.scrollIntoView({ behavior: "smooth", block: "start" }); }
        if (!section.hidden) setTimeout(tick, 3000);
        return;
      }
      if (j.status === "error") { box.innerHTML = errBox(new Error(M(j.error))); return; }
      var allOk = !j.results.some(function (x) { return x.error; });
      if (allOk) { try { localStorage.removeItem("rc_df_draft"); } catch (e) {} }
      box.innerHTML = '<div class="panel"><div class="phead" style="align-items:center"><h2 style="font-size:1rem">' + T("Kết quả") + "</h2>" +
        (j.applied.length ? '<button class="btn" id="df-verify">' + T("Kiểm tra thực tế") + " (" + Math.min(j.applied.length, 500) + ")</button>" : "") + '</div><div class="pbody">' +
        j.results.map(function (x) {
          return x.error ? '<div class="note df-bad" style="margin-bottom:8px">' + ICON_INFO + "<div><b>" + esc(x.connName) + "</b>: " + esc(M(x.error)) + "</div></div>"
            : '<div class="note df-good" style="margin-bottom:8px">' + ICON_INFO + "<div><b>" + esc(x.connName) + "</b>: " + T("thêm") + " " + x.added + ", " + T("thay thế") + " " + x.replaced + (x.removed ? ", " + T("gỡ rule cũ") + " " + x.removed : "") + (x.dnsCreated ? ", " + T("tạo bản ghi DNS") + " " + x.dnsCreated : "") +
              (x.fallback && x.fallback.length ? "<br>" + T("Không tạo được Page Rule (domain hết lượt hoặc token thiếu quyền Page Rules) — đã tạo Redirect Rule thay, vẫn giữ đường dẫn:") + ' <span class="df-mono">' + x.fallback.slice(0, 8).map(esc).join(", ") + (x.fallback.length > 8 ? " … +" + (x.fallback.length - 8) : "") + "</span>" : "") + "</div></div>";
        }).join("") +
        '<p class="df-muted" style="margin:6px 0 0">' + T("Cloudflare thường áp dụng trong vòng 1 phút.") + "</p><div id=\"df-vres\"></div></div></div>";
      var vb = $("#df-verify");
      if (vb) vb.onclick = function (e) { busy(e.currentTarget, function () { return verify(j.applied, $("#df-vres")); }); };
    }
    tick();
  }

  async function verify(pairs, box) {
    var r = await api("POST", "/redirects/verify", { pairs: pairs.filter(function (p) { return p.checkSource !== null; }).slice(0, 500).map(function (p) { return { source: p.checkSource || p.source, target: p.checkTarget || p.target, statusCode: p.statusCode }; }) });
    var res = r.results, ok = res.filter(function (x) { return x.ok; }).length;
    box.innerHTML = '<div class="note ' + (ok === res.length ? "df-good" : "df-warn") + '" style="margin-top:12px">' + ICON_INFO + "<div>" + ok + "/" + res.length + " " + T("URL chuyển hướng đúng.") +
      (ok < res.length ? " " + T("Nếu vừa áp dụng, đợi 1–2 phút rồi kiểm tra lại. Domain chưa proxied hoặc zone chưa active sẽ không chạy.") : "") + "</div></div>" +
      (ok < res.length ? '<div class="tbl-wrap" style="margin-top:10px"><table><thead><tr><th>' + T("Nguồn") + '</th><th class="df-num">HTTP</th><th>Location</th></tr></thead><tbody>' +
        res.filter(function (x) { return !x.ok; }).map(function (x) { return '<tr><td class="df-mono">' + esc(x.source) + '</td><td class="df-num">' + (x.status == null ? "—" : x.status) + '</td><td class="df-mono">' + esc(x.location || x.error || "") + "</td></tr>"; }).join("") + "</tbody></table></div>" : "");
  }

  /* ================= Tab: Đang hoạt động ================= */
  async function tabActive(body, refresh) {
    body.innerHTML = '<div class="df-loading"><span class="df-spin"></span><div style="margin-top:10px">' + T("Đang đọc Redirect Rules, Page Rules và Bulk của mọi domain… với hàng trăm domain, lần đầu có thể mất 1–2 phút. Các lần sau mở ngay (lưu 10 phút).") + "</div></div>";
    var d = await api("GET", "/redirects" + (refresh ? "?refresh=1" : ""));
    var items = d.items;
    body.innerHTML = (d.errors || []).map(function (x) { return '<div class="note df-bad" style="margin-bottom:8px">' + ICON_INFO + "<div><b>" + esc(x.connName) + "</b>: " + esc(x.error) + "</div></div>"; }).join("") +
      '<div class="panel"><div class="phead" style="align-items:center"><div class="df-row"><input class="inp" id="df-aq" placeholder="' + T("Lọc nguồn hoặc đích…") + '" style="width:240px">' +
        '<select class="inp" id="df-ak" style="width:auto"><option value="">' + T("Mọi kiểu") + '</option><option value="rule">Redirect Rules</option><option value="pagerule">Page Rules</option><option value="bulk">Bulk Redirects</option></select>' +
        '<select class="inp" id="df-as" style="width:auto"><option value="">' + T("Trạng thái") + '</option><option value="ok">' + T("Chạy đúng") + '</option><option value="bad">' + T("Lỗi") + '</option><option value="none">' + T("Chưa kiểm tra") + "</option></select></div>" +
        '<div class="df-row"><span class="df-muted" id="df-acount"></span><span class="df-muted" title="' + esc(fmtTime(d.readAt)) + '">· ' + T("đọc lúc") + " " + esc(fmtTime(d.readAt)) + '</span><button class="btn ghost" id="df-areload">' + T("Tải lại") + '</button><button class="btn ghost" id="df-acsv">' + T("Xuất CSV") + '</button><button class="btn" id="df-aver">' + T("Kiểm tra mục đang lọc") + "</button>" +
        '<button class="btn df-danger" id="df-adel" disabled>' + T("Xóa mục đã chọn") + "</button></div></div>" +
      '<div id="df-avres" style="padding:0 20px"></div><div class="pbody" style="padding:0"><div class="tbl-wrap df-tbl" style="border:0;border-radius:0"><table><thead><tr><th style="width:34px"><input type="checkbox" id="df-aall"></th>' +
        "<th>" + T("Nguồn") + "</th><th>" + T("Đích") + '</th><th class="df-num">' + T("Mã") + "</th><th>" + T("Kiểu") + "</th><th>" + T("Tài khoản CF") + "</th><th>" + T("Lần kiểm tra cuối") + "</th></tr></thead>" +
        '<tbody id="df-arows"></tbody></table></div></div></div>';
    var shown = [];
    function rows() {
      var q = $("#df-aq").value.trim().toLowerCase(), s = $("#df-as").value, kf = $("#df-ak").value;
      shown = items.filter(function (i) {
        if (kf && i.kind !== kf) return false;
        if (q && i.source.toLowerCase().indexOf(q) < 0 && i.target.toLowerCase().indexOf(q) < 0) return false;
        if (s === "ok") return i.check && i.check.ok;
        if (s === "bad") return i.check && !i.check.ok;
        if (s === "none") return !i.check;
        return true;
      });
      $("#df-acount").textContent = shown.length + " / " + items.length;
      $("#df-arows").innerHTML = shown.length ? shown.map(function (i, k) {
        var KN = { rule: "Redirect Rule", pagerule: "Page Rule", bulk: "Bulk" };
        var kind = '<span class="badge b-info">' + KN[i.kind] + "</span> " + (i.managed ? "" : '<span class="badge" style="background:var(--raised);color:var(--muted)">' + T("Tạo trên Cloudflare") + "</span>") +
          (i.enabled === false ? ' <span class="badge b-warn">' + T("Đang tắt") + "</span>" : "") +
          '<div class="df-muted" style="margin-top:3px">' + (i.wholeDomain ? T("cả domain") : i.subpaths ? T("Cả thư mục") : i.kind === "bulk" || i.managed ? T("Đúng URL") : "") + (i.includeSubdomains ? " · " + T("gồm subdomain") : "") + "</div>";
        return '<tr><td><input type="checkbox" data-k="' + k + '"></td><td class="df-mono">' + esc(i.source) + '</td><td class="df-mono">' + esc(i.target) + '</td><td class="df-num">' + i.statusCode + "</td>" +
          "<td>" + kind + '</td><td class="df-muted">' + esc(i.connName) + (i.zone ? "<br>" + esc(i.zone) : "") + "</td>" +
          "<td>" + checkBadge(i.check) + (i.check ? '<div class="df-muted" style="font-size:.68rem">' + fmtTime(i.check.checkedAt) + "</div>" : "") + "</td></tr>";
      }).join("") : '<tr><td colspan="7" class="df-muted" style="text-align:center;padding:24px">' + T(items.length ? "Không có mục khớp" : "Chưa có chuyển hướng nào do Raccoon tạo") + "</td></tr>";
      $("#df-aall").checked = false;
      $$("[data-k]", body).forEach(function (c) { c.onchange = upd; });
      upd();
    }
    function picked() { return $$("[data-k]:checked", body).map(function (c) { return shown[+c.getAttribute("data-k")]; }); }
    function upd() { $("#df-adel").disabled = !picked().length; }
    $("#df-aq").oninput = rows; $("#df-as").onchange = rows; $("#df-ak").onchange = rows;
    $("#df-aall").onchange = function (e) { $$("[data-k]", body).forEach(function (c) { c.checked = e.target.checked; }); upd(); };
    $("#df-acsv").onclick = function () {
      downloadCsv("raccoon-redirects-" + new Date().toISOString().slice(0, 10) + ".csv", [["type", "source", "target", "status_code", "connection", "domain", "check"]].concat(shown.map(function (i) { return [i.kind, i.source, i.target, i.statusCode, i.connName, i.zone || "", i.check ? (i.check.ok ? "ok" : "fail " + (i.check.status || "")) : ""]; })));
    };
    $("#df-areload").onclick = function () { tabActive(body, true).catch(function (e) { body.innerHTML = errBox(e); }); };
    $("#df-aver").onclick = function (e) { busy(e.currentTarget, async function () { await verify(shown, $("#df-avres")); var d2 = await api("GET", "/redirects"); items = d2.items; rows(); }); };
    $("#df-adel").onclick = async function (e) {
      var sel = picked(), btn = e.currentTarget;
      if (!(await confirmBox("<p style=\"margin:0\">" + T("Xóa các chuyển hướng đã chọn? URL nguồn sẽ không còn được chuyển đi nữa.") + " (" + sel.length + ")</p>", T("Xóa"), true))) return;
      busy(btn, async function () {
        var r = await api("POST", "/redirects/delete", { items: sel.map(function (i) { return { key: i.key, id: i.id, kind: i.kind, source: i.source, checkSource: i.checkSource }; }) });
        toast(T("Đã xóa") + ": " + r.removed);
        render();
      });
    };
    rows();
  }

  /* ================= Tab: 301 tự động ================= */
  // Mỗi brand: danh sách domain theo thứ tự. "Xoay" = 301 domain đang chạy → domain kế tiếp (+ domain cũ trỏ thẳng sang) + canonical cho domain mới.
  // Gọi được trên web hoặc nhắn Telegram "#301TÊNBRAND".
  async function tabRotate(body) {
    var d = await api("GET", "/rotation");
    var cfg = d.cfg, brands = d.brands;
    body.innerHTML =
      '<div class="note" style="margin-bottom:14px">' + ICON_INFO + "<div>" +
        T("301 tự động: mỗi brand là một danh sách domain theo thứ tự. Mỗi lần xoay, domain đang chạy được 301 sang domain kế tiếp (cu.com/* → https://moi.com/$1), và domain mới được đặt canonical tự trỏ về chính nó.") +
        "<br>" + T("Trên Telegram: liên kết chat ở tab Kết nối Cloudflare › Telegram, rồi nhắn") + ' <b class="df-mono">#301TÊNBRAND</b> ' + T("(vd #301GA888). Nhắn /xoay để xem tình trạng.") +
      "</div></div>" +
      '<div class="panel"><div class="phead" style="flex-wrap:wrap;gap:10px"><h2 style="font-size:1rem">' + T("Brand") + ' <span class="df-muted">(' + brands.length + ")</span></h2>" +
        '<div class="df-row"><button class="btn" id="rt-new">' + T("+ Thêm brand") + "</button>" + (cfg.sheetUrl ? '<button class="btn ghost" id="rt-sync2">' + T("Đồng bộ Sheet") + "</button>" : "") + "</div></div>" +
        '<div class="pbody" style="padding:0">' + (brands.length ?
          '<div class="tbl-wrap df-tbl" style="border:0;border-radius:0"><table><thead><tr><th>' + T("Lệnh") + "</th><th>" + T("Đang chạy") + "</th><th>" + T("Kế tiếp") + "</th><th>" + T("Dự phòng") + "</th><th>" + T("Lần xoay gần nhất") + "</th><th></th></tr></thead><tbody>" +
          brands.map(function (b, i) {
            return "<tr><td><b class=\"df-mono\">#301" + esc(b.brand) + "</b></td>" +
              '<td><span class="badge b-ok df-mono">' + esc(b.current || "—") + "</span></td>" +
              '<td class="df-mono">' + (b.next ? esc(b.next) : '<span class="badge b-warn">' + T("Hết dự phòng") + "</span>") + "</td>" +
              '<td class="df-num">' + b.remaining + " / " + b.domains.length + "</td>" +
              '<td class="df-muted" style="white-space:nowrap">' + (b.lastAt ? fmtTime(b.lastAt) + '<div style="font-size:.7rem">' + esc(b.lastBy || "") + "</div>" : "—") + "</td>" +
              '<td style="text-align:right;white-space:nowrap">' + (b.next ? '<button class="btn primary" style="padding:5px 12px;font-size:.76rem" data-rot="' + i + '">' + T("Xoay ngay") + "</button> " : "") +
                '<button class="lnk" data-redit="' + i + '">' + T("Sửa") + '</button> · <button class="lnk df-danger" data-rdel="' + i + '">' + T("Xoá") + "</button></td></tr>";
          }).join("") + "</tbody></table></div>"
          : '<p class="df-muted" style="padding:20px;margin:0">' + T("Chưa có brand nào — nhập file Excel / Google Sheet hoặc thêm tay bên dưới.") + "</p>") +
        '<div id="rt-res" style="padding:0 16px"></div></div></div>' +
      '<div class="grid2" style="grid-template-columns:3fr 2fr;align-items:start;margin-top:16px">' +
        '<div class="panel"><div class="phead"><h2 style="font-size:1rem" id="rt-ftitle">' + T("Thêm brand") + '</h2></div><div class="pbody">' +
          '<input type="hidden" id="rt-old"><label class="fld"><span>' + T("Tên brand (dùng trong lệnh #301TÊN)") + '</span><input class="inp mono" id="rt-brand" placeholder="GA888" maxlength="24" style="text-transform:uppercase"></label>' +
          '<label class="fld" style="margin-top:10px"><span>' + T("Danh sách domain theo thứ tự xoay — mỗi dòng 1 domain") + '</span><textarea class="inp mono" id="rt-doms" rows="7" placeholder="ga888-1.com\nga888-2.com\nga888-3.com"></textarea></label>' +
          '<label class="fld" style="margin-top:10px"><span>' + T("Domain đang chạy") + '</span><select class="inp" id="rt-cur"></select></label>' +
          '<div class="df-row" style="margin-top:12px"><button class="btn primary" id="rt-save">' + T("Lưu") + '</button><button class="btn ghost" id="rt-cancel" hidden>' + T("Hủy") + "</button></div></div></div>" +
        '<div>' +
          '<div class="panel"><div class="phead"><h2 style="font-size:1rem">' + T("File Excel / Google Sheet") + '</h2></div><div class="pbody">' +
            '<p class="df-muted" style="margin:0 0 8px">' + T("Mỗi sheet (trang tính) đặt tên theo brand. Trong sheet, mỗi hàng một domain kèm số thứ tự — Raccoon xoay theo đúng số thứ tự đó. Hàng tiêu đề tự bỏ qua.") + "</p>" +
            '<div class="tbl-wrap df-tbl" style="display:inline-block;margin:0 0 6px"><table style="font-size:.78rem"><thead><tr><th>STT</th><th>Domain</th></tr></thead><tbody><tr><td>1</td><td class="df-mono">ga888-1.com</td></tr><tr><td>2</td><td class="df-mono">ga888-2.com</td></tr><tr><td>3</td><td class="df-mono">ga888-3.com</td></tr></tbody></table></div>' +
            '<p class="df-muted" style="margin:0 0 14px;font-size:.76rem">' + T("Ví dụ sheet tên “GA888” → lệnh #301GA888.") + "</p>" +
            '<p style="margin:0 0 6px;font-weight:600;font-size:.84rem">' + T("Cách 1 — Google Sheet (tự cập nhật)") + "</p>" +
            '<p class="df-muted" style="margin:0 0 8px;font-size:.8rem">' + T("Mở file Excel bằng Google Sheets, Chia sẻ ở chế độ “Bất kỳ ai có đường liên kết — Người xem”, dán link vào đây. Raccoon đọc lại trước mỗi lần xoay, nên thêm domain vào Sheet là xong.") + "</p>" +
            '<input class="inp mono" id="rt-sheet" placeholder="https://docs.google.com/spreadsheets/d/…" value="' + esc(cfg.sheetUrl || "") + '">' +
            '<div class="df-row" style="margin-top:10px"><button class="btn" id="rt-sync">' + T("Lưu & đồng bộ") + "</button>" + (cfg.sheetUrl ? '<button class="btn ghost" id="rt-unsheet">' + T("Bỏ liên kết Sheet") + "</button>" : "") + "</div>" +
            (cfg.syncError ? '<div class="note df-warn" style="margin-top:10px">' + ICON_INFO + "<div>" + esc(cfg.syncError) + "</div></div>" : cfg.syncedAt ? '<p class="df-muted" style="margin:8px 0 0;font-size:.78rem">' + T("Đồng bộ lần cuối:") + " " + fmtTime(cfg.syncedAt) + "</p>" : "") +
            '<p style="margin:16px 0 6px;font-weight:600;font-size:.84rem">' + T("Cách 2 — Tải file Excel lên (.xlsx)") + "</p>" +
            '<p class="df-muted" style="margin:0 0 8px;font-size:.8rem">' + T("Nhập một lần; sửa file thì tải lại. Domain đang chạy của mỗi brand được giữ nguyên.") + "</p>" +
            '<div class="df-row"><input type="file" id="rt-file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" class="inp" style="max-width:100%"><button class="btn" id="rt-upload">' + T("Nhập file") + "</button></div>" +
          "</div></div>" +
          '<div class="panel" style="margin-top:16px"><div class="phead"><h2 style="font-size:1rem">' + T("Khi xoay") + '</h2></div><div class="pbody">' +
            '<p class="df-muted" style="margin:0 0 4px;font-size:.8rem">' + T("Mỗi lần xoay chỉ tạo 301 giữa 2 domain liền nhau (đang chạy → kế tiếp); các domain cũ hơn giữ nguyên.") + "</p>" +
            '<label class="fld" style="margin-top:10px"><span>' + T("Canonical cho domain mới") + '</span><select class="inp" id="rt-canon">' +
              '<option value="all"' + (cfg.canonMode === "all" ? " selected" : "") + ">" + T("Mọi trang tự trỏ về chính nó") + "</option>" +
              '<option value="off"' + (cfg.canonMode === "off" ? " selected" : "") + ">" + T("Không đổi canonical") + "</option></select></label>" +
            '<p class="df-muted" style="margin:8px 0 0;font-size:.76rem">' + T("Canonical “mọi trang” chạy bằng Cloudflare Worker trên mọi request — gói Workers Free giới hạn 100.000 request/ngày cho cả tài khoản.") + "</p>" +
            '<div class="df-row" style="margin-top:12px"><button class="btn" id="rt-cfg">' + T("Lưu tuỳ chọn") + "</button></div>" +
          "</div></div></div></div>";

    if (state.rotRes) { $("#rt-res").innerHTML = state.rotRes; state.rotRes = null; }
    var doms = function () { return $("#rt-doms").value.split(/\r?\n/).map(function (x) { return x.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0].replace(/^www\./, ""); }).filter(Boolean); };
    function fillCur(sel) {
      var list = doms(), keep = sel != null ? sel : $("#rt-cur").value;
      $("#rt-cur").innerHTML = list.map(function (x, i) { return '<option value="' + esc(x) + '">' + (i + 1) + ". " + esc(x) + "</option>"; }).join("");
      if (keep && list.indexOf(keep) >= 0) $("#rt-cur").value = keep;
    }
    $("#rt-doms").addEventListener("input", function () { fillCur(); });
    function editBrand(b) {
      $("#rt-old").value = b ? b.brand : ""; $("#rt-brand").value = b ? b.brand : ""; $("#rt-doms").value = b ? b.domains.join("\n") : "";
      fillCur(b ? b.current : null);
      $("#rt-ftitle").textContent = b ? T("Sửa brand") + " " + b.brand : T("Thêm brand"); $("#rt-cancel").hidden = !b;
      $("#rt-brand").scrollIntoView({ behavior: "smooth", block: "center" }); $("#rt-brand").focus();
    }
    $("#rt-new").onclick = function () { editBrand(null); };
    $("#rt-cancel").onclick = function () { editBrand(null); };
    $("#rt-save").onclick = function (e) {
      busy(e.currentTarget, async function () {
        await api("POST", "/rotation", { brand: $("#rt-brand").value, oldBrand: $("#rt-old").value || undefined, domains: doms(), current: $("#rt-cur").value });
        toast(T("Đã lưu")); render();
      });
    };
    $$("[data-redit]", body).forEach(function (b) { b.onclick = function () { editBrand(brands[+b.getAttribute("data-redit")]); }; });
    $$("[data-rdel]", body).forEach(function (b) {
      b.onclick = async function () {
        var x = brands[+b.getAttribute("data-rdel")];
        if (!(await confirmBox("<p style=\"margin:0\">" + T("Xoá danh sách brand") + " <b>" + esc(x.brand) + "</b>? " + T("Chuyển hướng đã tạo trên Cloudflare vẫn giữ nguyên.") + "</p>", T("Xoá"), true))) return;
        busy(b, async function () { await api("POST", "/rotation/" + encodeURIComponent(x.brand) + "/delete"); render(); });
      };
    });
    $$("[data-rot]", body).forEach(function (b) {
      b.onclick = async function () {
        var x = brands[+b.getAttribute("data-rot")];
        var older = [];
        if (!(await confirmBox("<p style=\"margin:0 0 8px\">" + T("Xoay") + " <b>#301" + esc(x.brand) + "</b>:</p>" +
          '<p class="df-mono" style="margin:0">' + esc(x.current) + "/* → https://" + esc(x.next) + "/$1</p>" +
          (older.length ? '<p class="df-muted" style="margin:8px 0 0">' + T("Domain cũ cũng trỏ sang") + " " + esc(x.next) + ": " + older.map(esc).join(", ") + "</p>" : "") +
          (cfg.canonMode === "all" ? '<p class="df-muted" style="margin:8px 0 0">' + T("Canonical:") + " " + esc(x.next) + " " + T("tự trỏ về chính nó") + "</p>" : ""), T("Xoay ngay")))) return;
        busy(b, async function () {
          var r = await api("POST", "/rotation/" + encodeURIComponent(x.brand) + "/rotate");
          var fb = []; (r.job.results || []).forEach(function (q) { if (q.fallback) fb = fb.concat(q.fallback); });
          var errs = (r.job.results || []).filter(function (q) { return q.error; });
          state.rotRes = '<div class="note ' + (r.ok && !errs.length ? "df-good" : "df-warn") + '" style="margin:14px 0">' + ICON_INFO + "<div><b>#301" + esc(r.brand) + ":</b> " + esc(r.from) + " → " + esc(r.to) + (r.ok ? " ✓" : " — " + T("chưa tạo được 301")) +
            (r.job.applied.length ? "<br>" + T("Đã tạo") + " " + r.job.applied.length + " " + T("chuyển hướng") : "") + (r.job.skipped ? " · " + T("bỏ qua") + " " + r.job.skipped : "") +
            (fb.length ? "<br>" + T("Hết lượt Page Rule, đã dùng Redirect Rule:") + " " + fb.map(esc).join(", ") : "") +
            errs.map(function (q) { return "<br>✕ " + esc(q.connName) + ": " + esc(M(q.error)); }).join("") +
            (r.canonical ? "<br>Canonical: " + (r.canonical.ok ? "✓" : esc(r.canonical.error)) : "") +
            (r.syncWarn ? "<br>⚠ " + esc(r.syncWarn) : "") + "</div></div>";
          render();
        });
      };
    });
    var syncBtn = function (e, url) {
      busy(e.currentTarget, async function () {
        var r = await api("POST", "/rotation/sync", { url: url });
        toast(T("Đã đồng bộ") + " " + r.brands + " brand" + (r.changes.length ? " · " + r.changes.length + " " + T("thay đổi") : ""));
        render();
      });
    };
    $("#rt-sync").onclick = function (e) { var u = $("#rt-sheet").value.trim(); if (!u) return toast(T("Dán link Google Sheet trước")); syncBtn(e, u); };
    if ($("#rt-sync2")) $("#rt-sync2").onclick = function (e) { syncBtn(e); };
    $("#rt-upload").onclick = function (e) {
      var f = $("#rt-file").files[0];
      if (!f) return toast(T("Chọn file Excel trước"));
      if (!/\.xlsx$/i.test(f.name)) return toast(T("Chỉ nhận file .xlsx — trong Excel chọn Lưu thành › Excel Workbook (.xlsx)"));
      if (f.size > 180 * 1024) return toast(T("File quá lớn (tối đa 180 KB) — chỉ giữ các sheet danh sách domain"));
      busy(e.currentTarget, async function () {
        var b64 = await new Promise(function (ok, no) { var rd = new FileReader(); rd.onload = function () { ok(String(rd.result).split(",")[1] || ""); }; rd.onerror = no; rd.readAsDataURL(f); });
        var r = await api("POST", "/rotation/import", { data: b64 });
        toast(T("Đã nhập") + " " + r.brands + " brand" + (r.changes.length ? " · " + r.changes.length + " " + T("thay đổi") : "") + (r.skipped && r.skipped.length ? " · " + T("bỏ qua sheet:") + " " + r.skipped.join(", ") : ""));
        render();
      });
    };
    if ($("#rt-unsheet")) $("#rt-unsheet").onclick = function (e) { busy(e.currentTarget, async function () { await api("POST", "/rotation/cfg", { sheetUrl: "" }); render(); }); };
    $("#rt-cfg").onclick = function (e) { busy(e.currentTarget, async function () { await api("POST", "/rotation/cfg", { canonMode: $("#rt-canon").value }); toast(T("Đã lưu")); }); };
    fillCur();
  }

  /* ================= Tab: Canonical ================= */
  // Bố cục: (1) đặt canonical hàng loạt cho mọi domain — không cần chọn domain; (2) danh sách domain đã đặt, bấm để xem/sửa quy tắc;
  // (3) kiểm tra nhiều domain; (4) lịch sử các lệnh canonical đã chạy.
  async function tabCanon(body) {
    var r = await Promise.all([api("GET", "/domains"), api("GET", "/canonical")]);
    var domains = r[0].domains, used = r[1].domains;
    if (!domains.length) return emptyConn(body);
    var MODE = { off: "Tắt", mapped: "Chỉ các URL có quy tắc", all: "Mọi trang (URL không có quy tắc tự trỏ về chính nó)" };
    var MODE_SHORT = { off: "Tắt", mapped: "Theo quy tắc", all: "Mọi trang" };
    var ex = (used[0] && used[0].domain) || domains[0].name;
    var openSet = state.canonOpen || (state.canonOpen = {});
    var history = null;
    var pendingDep = {}; // kết quả đẩy worker, hiện lại sau khi danh sách tải lại
    var extra = []; // domain chưa có canonical mà khách mở từ ô "Thêm domain"

    body.innerHTML =
      '<div class="note" style="margin-bottom:14px">' + ICON_INFO + "<div>" + esc(T("Đặt thẻ canonical cho mọi loại web (WordPress, HTML tĩnh, Laravel, Shopify… miễn chạy qua Cloudflare) bằng Cloudflare Worker: sửa hoặc chèn thẻ <link rel=\"canonical\"> ngay khi trang đi qua Cloudflare. Không cần sửa mã nguồn web.")) + " " + T("Cần token có thêm quyền Account → Workers Scripts → Edit và Zone → Workers Routes → Edit.") + "</div></div>" +
      // (1) Đặt hàng loạt
      '<div class="panel"><div class="phead"><div><h2 style="font-size:1rem">' + T("Đặt canonical") + '</h2><p class="df-muted" style="margin:4px 0 0">' +
        T("Dán URL đầy đủ của bất kỳ domain nào trong Cloudflare đã kết nối — Raccoon tự chia về đúng domain. Ô phải để trống dòng = tự trỏ về chính nó; ô phải chỉ 1 dòng = áp dụng cho tất cả.") + "</p></div></div>" +
        '<div class="pbody"><div class="cn-pair">' +
          '<label class="fld"><span>' + T("URL cũ") + ' <em class="df-muted" id="cn-lc">0</em></span>' +
            '<div class="cn-box"><div class="cn-nums" id="cn-ln"></div><textarea class="inp mono" id="cn-old" rows="8" wrap="off" spellcheck="false" placeholder="' + esc(T("Mỗi dòng 1 URL đầy đủ")) + "\nhttps://" + esc(ex) + "/san-pham/ao?mau=do\nhttps://" + esc(ex) + "/tin-tuc/bai-trung/" + '"></textarea></div></label>' +
          '<div class="cn-arrow">→</div>' +
          '<label class="fld"><span>' + T("Canonical sang") + ' <em class="df-muted" id="cn-rc">0</em></span>' +
            '<div class="cn-box"><div class="cn-nums" id="cn-rn"></div><textarea class="inp mono" id="cn-new" rows="8" wrap="off" spellcheck="false" placeholder="' + esc(T("Dòng tương ứng bên trái")) + "\nhttps://" + esc(ex) + "/san-pham/ao\nhttps://" + esc(ex) + "/tin-tuc/bai-goc/" + '"></textarea></div></label></div>' +
        '<div id="cn-check" class="df-muted" style="margin-top:8px;min-height:18px"></div>' +
        '<div class="df-row" style="margin-top:10px"><button class="btn primary" id="cn-add-save" disabled>' + T("Thêm quy tắc & áp dụng") + '</button><button class="btn ghost" id="cn-clear">' + T("Xóa 2 ô") + "</button></div>" +
        '<div id="cn-dep"></div></div></div>' +
      // (2) Danh sách domain đã đặt
      '<div class="panel" style="margin-top:16px"><div class="phead" style="align-items:center;flex-wrap:wrap;gap:10px"><h2 style="font-size:1rem">' + T("Domain đã đặt canonical") + ' <span class="df-muted" id="cn-count"></span></h2>' +
        '<div class="df-row"><input class="inp" id="cn-q-dom" placeholder="' + esc(T("Tìm domain…")) + '" style="width:200px">' +
        '<select class="inp" id="cn-addd" style="width:auto"><option value="">' + T("+ Thêm domain khác…") + "</option></select></div></div>" +
        '<div class="pbody" style="padding:0"><div class="tbl-wrap df-tbl" style="border:0;border-radius:0"><table><thead><tr><th>Domain</th><th>' + T("Chế độ") + "</th><th>" + T("Quy tắc") + "</th><th>" + T("Cập nhật gần nhất") + "</th><th>" + T("Kết nối") + '</th><th></th></tr></thead><tbody id="cn-tb"></tbody></table></div></div></div>' +
      // (3) Kiểm tra
      '<div class="panel" style="margin-top:16px"><div class="phead"><div><h2 style="font-size:1rem">' + T("Kiểm tra canonical") + '</h2><p class="df-muted" style="margin:4px 0 0">' + T("Dán URL hoặc tên domain, mỗi dòng một cái (tối đa 300) — kiểm tra được nhiều domain một lúc.") + "</p></div></div>" + '<div class="pbody">' +
        '<textarea class="inp mono" id="cn-list" rows="5" placeholder="' + esc(T("Mỗi dòng 1 URL hoặc domain")) + "\nhttps://" + esc(ex) + "/\n" + esc(ex) + '"></textarea>' +
        '<div class="df-row" style="margin-top:10px"><button class="btn" id="cn-run">' + T("Kiểm tra") + '</button><button class="btn ghost" id="cn-fromold">' + T("Lấy danh sách từ ô URL cũ") + '</button><span class="df-muted" id="cn-lcount"></span></div><div id="cn-audit"></div></div></div>' +
      // (4) Lịch sử
      '<details class="panel" id="cn-hist" style="margin-top:16px"><summary class="phead" style="cursor:pointer"><h2 style="font-size:1rem;display:inline">' + T("Lịch sử lệnh canonical") + '</h2> <span class="df-muted">' + T("(bấm để mở)") + "</span></summary>" +
        '<div class="pbody"><div class="df-row" style="margin-bottom:10px"><input class="inp" id="cn-hq" placeholder="' + esc(T("Lọc theo domain hoặc đường dẫn…")) + '" style="max-width:320px"></div><div id="cn-hbody">' + LOADING + "</div></div></details>";

    function depHtml(d) {
      if (!d) return "";
      return '<div class="note ' + (d.conflicts && d.conflicts.length ? "df-warn" : "df-good") + '" style="margin-top:10px">' + ICON_INFO + "<div>" +
        (d.script ? T("Đã đẩy worker") + ' <span class="df-mono">' + esc(d.script) + "</span> · " + d.routes + " route." : T("Đã gỡ worker khỏi domain.")) +
        (d.conflicts && d.conflicts.length ? "<br>" + T("Không gắn được:") + " " + d.conflicts.map(esc).join("; ") : "") + "<br>" + T("Đợi ~30 giây rồi kiểm tra lại để xác nhận thẻ canonical mới.") + "</div></div>";
    }
    function multiHtml(r) {
      var ok = r.results.filter(function (x) { return !x.error; });
      return '<div class="note ' + (ok.length < r.results.length ? "df-warn" : "df-good") + '" style="margin-top:12px">' + ICON_INFO + "<div><b>" + T("Đã đặt canonical cho") + " " + ok.length + "/" + r.results.length + " domain.</b><br>" +
        r.results.map(function (x) { return (x.error ? "✕ " : "✓ ") + '<span class="df-mono">' + esc(x.domain) + "</span> · " + x.saved + " URL" + (x.error ? " — " + esc(M(x.error)) : x.deploy && x.deploy.conflicts && x.deploy.conflicts.length ? " — " + T("Không gắn được:") + " " + esc(x.deploy.conflicts.join("; ")) : ""); }).join("<br>") +
        "<br>" + T("Đợi ~30 giây rồi kiểm tra lại để xác nhận thẻ canonical mới.") + "</div></div>";
    }
    async function applyMulti(items, depEl) {
      var r = await api("POST", "/canonical-multi", { items: items });
      history = null;
      r.results.forEach(function (x) { if (!x.error) openSet[x.domain] = openSet[x.domain] || false; });
      await reloadList();
      if (depEl) depEl.innerHTML = multiHtml(r);
      return r;
    }

    /* ---------- (2) Danh sách domain ---------- */
    async function reloadList() {
      try { used = (await api("GET", "/canonical")).domains; } catch (e) { toast(M(e.message) || String(e)); }
      renderList();
    }
    function rowsData() {
      var names = {}; used.forEach(function (u) { names[u.domain] = 1; });
      return used.concat(extra.filter(function (d) { return !names[d]; }).map(function (d) {
        var z = domains.filter(function (x) { return x.name === d; })[0] || {};
        return { domain: d, mode: "off", rules: 0, last: null, connName: z.connName || "", fresh: true };
      }));
    }
    function renderList() {
      var q = ($("#cn-q-dom").value || "").trim().toLowerCase();
      var all = rowsData(), list = all.filter(function (u) { return !q || u.domain.indexOf(q) >= 0; });
      $("#cn-count").textContent = "(" + used.length + ")";
      var inList = {}; all.forEach(function (u) { inList[u.domain] = 1; });
      $("#cn-addd").innerHTML = '<option value="">' + T("+ Thêm domain khác…") + "</option>" +
        domains.filter(function (d) { return !inList[d.name]; }).map(function (d) { return '<option value="' + esc(d.name) + '">' + esc(d.name) + "</option>"; }).join("");
      $("#cn-tb").innerHTML = list.length ? list.map(function (u) {
        var open = !!openSet[u.domain];
        return '<tr class="cn-row' + (open ? " on" : "") + '" data-d="' + esc(u.domain) + '"><td><button class="lnk cn-tog" style="font-weight:600">' + (open ? "▾ " : "▸ ") + esc(u.domain) + "</button></td>" +
          '<td><span class="badge ' + (u.mode === "off" ? "b-warn" : u.mode === "all" ? "b-info" : "b-ok") + '">' + T(MODE_SHORT[u.mode] || u.mode) + "</span></td>" +
          "<td>" + u.rules + '</td><td class="df-muted" style="white-space:nowrap">' + (u.last ? fmtTime(u.last) : "—") + '</td><td class="df-muted">' + esc(u.connName || "") + "</td>" +
          '<td style="text-align:right"><button class="btn ghost cn-tog" style="padding:4px 10px;font-size:.74rem">' + (open ? T("Thu gọn") : T("Xem quy tắc")) + "</button></td></tr>" +
          (open ? '<tr class="cn-det"><td colspan="6" style="background:var(--bg);padding:14px 16px"><div class="cn-detbody" data-d="' + esc(u.domain) + '">' + LOADING + "</div></td></tr>" : "");
      }).join("") : '<tr><td colspan="6" class="df-muted" style="text-align:center;padding:22px">' + (used.length ? T("Không có domain khớp.") : T("Chưa đặt canonical cho domain nào — dán URL vào ô “Đặt canonical” phía trên để bắt đầu.")) + "</td></tr>";
      $$(".cn-row", body).forEach(function (tr) {
        $$(".cn-tog", tr).forEach(function (b) { b.onclick = function () { var d = tr.getAttribute("data-d"); openSet[d] = !openSet[d]; renderList(); }; });
      });
      $$(".cn-detbody", body).forEach(function (el) { loadDetail(el.getAttribute("data-d"), el); });
    }
    $("#cn-q-dom").addEventListener("input", renderList);
    $("#cn-addd").onchange = function (e) { var d = e.target.value; if (!d) return; if (extra.indexOf(d) < 0) extra.push(d); openSet[d] = true; $("#cn-q-dom").value = ""; renderList(); };

    async function loadDetail(dom, el) {
      var enc = encodeURIComponent(dom), st;
      try { st = await api("GET", "/canonical/" + enc); } catch (e) { el.innerHTML = errBox(e); return; }
      var big = st.rules.length > 8;
      el.innerHTML = (st.error ? errBox(new Error(M(st.error))) : "") +
        '<div class="df-row" style="flex-wrap:wrap;gap:8px;margin-bottom:10px"><select class="inp cd-mode" style="width:auto">' + Object.keys(MODE).map(function (k) { return '<option value="' + k + '"' + (st.mode === k ? " selected" : "") + ">" + T(MODE[k]) + "</option>"; }).join("") + "</select>" +
          '<label class="df-chk" style="margin:0"><input type="checkbox" class="cd-q"' + (st.keepQuery ? " checked" : "") + "><span>" + T("Giữ query string khi tự trỏ") + "</span></label>" +
          '<button class="btn primary cd-mode-save" style="padding:6px 12px">' + T("Lưu chế độ") + "</button>" +
          (st.routes ? '<span class="badge b-info">' + st.routes.length + " route</span>" : "") + '<span class="df-sp"></span>' +
          (st.rules.length ? '<button class="btn ghost cd-edit" style="padding:6px 12px">' + T("Sửa trong ô Đặt canonical") + '</button><button class="btn ghost cd-check" style="padding:6px 12px">' + T("Kiểm tra domain này") + "</button>" : "") +
          '<button class="btn ghost cd-redeploy" style="padding:6px 12px">' + T("Đẩy lại lên Cloudflare") + "</button>" +
          (st.rules.length ? '<button class="btn ghost df-danger cd-clearall" style="padding:6px 12px">' + T("Bỏ tất cả quy tắc") + "</button>" : "") + "</div>" +
        (st.mode === "all" ? '<div class="note df-warn" style="margin-bottom:10px">' + ICON_INFO + "<div>" + T("Chế độ “Mọi trang” cho Worker chạy trên mọi request của domain (kể cả ảnh, CSS). Gói Workers Free giới hạn 100.000 request/ngày cho cả tài khoản Cloudflare — site nhiều traffic nên dùng “Chỉ các URL có quy tắc”, hoặc đặt Request limit failure mode = Fail open ở Workers Routes để web vẫn chạy khi hết lượt.") + "</div></div>" : "") +
        (big ? '<input class="inp cd-filter" placeholder="' + esc(T("Lọc quy tắc…")) + '" style="max-width:280px;margin-bottom:8px">' : "") +
        '<div class="tbl-wrap df-tbl" style="max-height:360px"><table><thead><tr><th>' + T("Đường dẫn") + "</th><th>Canonical</th><th>" + T("Cập nhật") + '</th><th></th></tr></thead><tbody class="cd-rules">' +
          (st.rules.length ? st.rules.map(function (x) { return '<tr data-p="' + esc(x.path.toLowerCase() + " " + x.canonical.toLowerCase()) + '"><td class="df-mono">' + esc(x.path) + '</td><td class="df-mono">' + esc(x.canonical) + '</td><td class="df-muted" style="white-space:nowrap">' + fmtTime(x.updated_at) + '</td><td style="text-align:right"><button class="lnk df-danger" data-cdel="' + esc(x.path) + '">' + T("Bỏ") + "</button></td></tr>"; }).join("")
            : '<tr><td colspan="4" class="df-muted" style="text-align:center;padding:16px">' + T("Chưa có quy tắc nào.") + (st.mode === "all" ? "" : " " + T("Dán URL của domain này vào ô “Đặt canonical” phía trên, hoặc chọn chế độ “Mọi trang” rồi Lưu chế độ.")) + "</td></tr>") + "</tbody></table></div>" +
        '<div class="cd-hist" style="margin-top:10px"></div><div class="cd-dep"></div>';
      var dep = $(".cd-dep", el);
      if (pendingDep[dom]) { dep.innerHTML = depHtml(pendingDep[dom]); delete pendingDep[dom]; }
      var after = async function (d) { history = null; if (d) pendingDep[dom] = d; await reloadList(); };
      $(".cd-mode-save", el).onclick = function (e) {
        var btn = e.currentTarget, mode = $(".cd-mode", el).value;
        (async function () {
          if (mode === "all" && !(await confirmBox("<p style=\"margin:0\">" + T("Bật canonical cho mọi trang? Trang chưa có quy tắc sẽ được đặt canonical trỏ về chính nó. Worker chạy trên mọi request của domain.") + "</p>", T("Bật")))) return;
          busy(btn, async function () { var d = await api("POST", "/canonical/" + enc + "/mode", { mode: mode, keepQuery: $(".cd-q", el).checked }); await after(d.deploy); });
        })();
      };
      $(".cd-redeploy", el).onclick = function (e) { busy(e.currentTarget, async function () { dep.innerHTML = depHtml(await api("POST", "/canonical/" + enc + "/deploy")); }); };
      if ($(".cd-edit", el)) $(".cd-edit", el).onclick = function () {
        $("#cn-old").value = st.rules.map(function (x) { return "https://" + dom + x.path; }).join("\n");
        $("#cn-new").value = st.rules.map(function (x) { return x.canonical; }).join("\n");
        refresh(); $("#cn-old").scrollIntoView({ behavior: "smooth", block: "center" }); toast(T("Đã chép quy tắc lên ô Đặt canonical — sửa rồi bấm Thêm quy tắc & áp dụng"));
      };
      if ($(".cd-check", el)) $(".cd-check", el).onclick = function () {
        $("#cn-list").value = st.rules.map(function (x) { return "https://" + dom + x.path; }).join("\n"); lcount();
        $("#cn-list").scrollIntoView({ behavior: "smooth", block: "center" }); $("#cn-run").click();
      };
      if ($(".cd-clearall", el)) $(".cd-clearall", el).onclick = async function (e) {
        var b = e.currentTarget;
        if (!(await confirmBox("<p style=\"margin:0\">" + T("Bỏ tất cả") + " " + st.rules.length + " " + T("quy tắc canonical của") + ' <b class="df-mono">' + esc(dom) + "</b>? " + T("Trang sẽ quay về thẻ canonical gốc của web.") + "</p>", T("Bỏ tất cả"), true))) return;
        busy(b, async function () { var d = await api("POST", "/canonical/" + enc + "/clear"); await after(d.deploy); });
      };
      $$("[data-cdel]", el).forEach(function (b) {
        b.onclick = async function () {
          if (!(await confirmBox("<p style=\"margin:0\">" + T("Bỏ quy tắc này? Trang sẽ quay về thẻ canonical gốc của web.") + ' <span class="df-mono">' + esc(b.getAttribute("data-cdel")) + "</span></p>", T("Bỏ"), true))) return;
          busy(b, async function () { var d = await api("POST", "/canonical/" + enc + "/rules", { items: [{ path: b.getAttribute("data-cdel"), canonical: "" }] }); await after(d.deploy); });
        };
      });
      if ($(".cd-filter", el)) $(".cd-filter", el).oninput = function (e) { var q = e.target.value.trim().toLowerCase(); $$(".cd-rules tr", el).forEach(function (tr) { tr.style.display = !q || (tr.getAttribute("data-p") || "").indexOf(q) >= 0 ? "" : "none"; }); };
      // lịch sử riêng domain này (3 lệnh gần nhất)
      getHistory().then(function (log) {
        var mine = log.filter(function (l) { return String(l.detail || "").indexOf(dom + ":") === 0; });
        var h = $(".cd-hist", el); if (!h || !mine.length) return;
        h.innerHTML = '<div class="df-sub" style="margin:0 0 6px">' + T("Lệnh gần đây của domain này") + "</div>" + histTable(mine.slice(0, 3), true) +
          (mine.length > 3 ? '<button class="lnk cd-more" style="margin-top:6px">' + T("Xem tất cả") + " (" + mine.length + ")</button>" : "");
        if ($(".cd-more", h)) $(".cd-more", h).onclick = function () { $("#cn-hist").open = true; $("#cn-hq").value = dom; renderHist(); $("#cn-hist").scrollIntoView({ behavior: "smooth" }); };
      }).catch(function () {});
    }

    /* ---------- (4) Lịch sử ---------- */
    function getHistory() { if (!history) history = api("GET", "/canonical-history").then(function (d) { return d.log; }); return history; }
    var HACT = { "canonical.set": "Đặt canonical", "canonical.mode": "Đổi chế độ", "canonical.clear": "Bỏ tất cả quy tắc" };
    function histTable(log, compact) {
      return '<div class="tbl-wrap df-tbl"' + (compact ? "" : ' style="max-height:460px"') + '><table><thead><tr><th>' + T("Thời gian") + "</th><th>" + T("Thao tác") + "</th><th>Domain</th><th>" + T("Chi tiết") + "</th></tr></thead><tbody>" +
        log.map(function (l) {
          var d = String(l.detail || ""), i = d.indexOf(": "), dm = i > 0 ? d.slice(0, i) : "", rest = i > 0 ? d.slice(i + 2) : d;
          var det = l.action === "canonical.set" ? rest.split("; ").map(function (x) { return '<div class="df-mono" style="white-space:nowrap">' + esc(x) + "</div>"; }).join("")
            : l.action === "canonical.clear" ? esc(rest) + " " + T("quy tắc") : '<span class="df-mono">' + esc(rest) + "</span>";
          return '<tr><td class="df-muted" style="white-space:nowrap;vertical-align:top">' + fmtTime(l.created_at) + '</td><td style="white-space:nowrap;vertical-align:top">' + T(HACT[l.action] || l.action) + '</td><td class="df-mono" style="vertical-align:top">' + esc(dm) + '</td><td style="font-size:.76rem">' + det + "</td></tr>";
        }).join("") + "</tbody></table></div>";
    }
    function renderHist() {
      var hb = $("#cn-hbody"); hb.innerHTML = LOADING;
      getHistory().then(function (log) {
        var q = ($("#cn-hq").value || "").trim().toLowerCase();
        var list = log.filter(function (l) { return !q || String(l.detail || "").toLowerCase().indexOf(q) >= 0; });
        hb.innerHTML = list.length ? histTable(list) : '<div class="df-muted" style="text-align:center;padding:16px">' + T("Chưa có lệnh canonical nào.") + "</div>";
      }).catch(function (e) { hb.innerHTML = errBox(e); });
    }
    $("#cn-hist").addEventListener("toggle", function () { if ($("#cn-hist").open) renderHist(); });
    $("#cn-hq").addEventListener("input", function () { renderHist(); });

    /* ---------- (1) Đặt hàng loạt: 2 ô đối xứng, dòng i trái ↔ dòng i phải ---------- */
    var oldBox = $("#cn-old"), newBox = $("#cn-new");
    var lines = function (t) { return t.value.split(/\r?\n/); };
    function pairs() {
      var L = lines(oldBox), R = lines(newBox);
      while (L.length && !L[L.length - 1].trim()) L.pop();
      while (R.length && !R[R.length - 1].trim()) R.pop();
      var one = R.filter(function (x) { return x.trim(); }).length === 1 && R.length === 1 && L.length > 1;
      var out = [], errs = [], doms = {};
      L.forEach(function (u, i) {
        u = u.trim(); if (!u) return;
        var h = null, m;
        if (/^https?:\/\//i.test(u)) { try { h = new URL(u).hostname.toLowerCase(); } catch (e) { errs.push(T("Lỗi ở dòng") + " " + (i + 1) + ": " + u); return; } }
        else if ((m = u.match(/^([a-z0-9.-]+\.[a-z]{2,})(\/|$)/i))) { h = m[1].toLowerCase(); u = "https://" + u; }
        else { errs.push(T("Dòng") + " " + (i + 1) + ": " + T("cần URL đầy đủ có tên domain, vd") + " https://" + ex + (u[0] === "/" ? u : "/" + u)); return; }
        doms[h.replace(/^www\./, "")] = 1;
        var c = (one ? R[0] : R[i] || "").trim();
        var self = !c;
        if (self) c = u.split("#")[0].split("?")[0];
        if (!/^https?:\/\/[^\s]+\.[^\s]+/i.test(c)) errs.push(T("Lỗi ở dòng") + " " + (i + 1) + ": " + c + " " + T("không phải URL đầy đủ (https://…)"));
        out.push({ line: i + 1, url: u, canonical: c, self: self });
      });
      return { items: out, errs: errs, doms: Object.keys(doms), one: one, nL: L.filter(function (x) { return x.trim(); }).length, nR: R.filter(function (x) { return x.trim(); }).length, rawL: L.length, rawR: R.length };
    }
    function nums(box, el) { var n = Math.max(lines(box).length, 8); var h = ""; for (var i = 1; i <= n; i++) h += i + "\n"; el.textContent = h; el.scrollTop = box.scrollTop; }
    function refresh() {
      nums(oldBox, $("#cn-ln")); nums(newBox, $("#cn-rn"));
      var p = pairs();
      $("#cn-lc").textContent = "(" + p.nL + ")"; $("#cn-rc").textContent = "(" + p.nR + ")";
      var msgs = [];
      if (p.doms.length) msgs.push('<span style="color:var(--accent)">' + p.doms.length + " domain: " + esc(p.doms.slice(0, 4).join(", ")) + (p.doms.length > 4 ? "…" : "") + "</span>");
      if (p.one) msgs.push('<span style="color:var(--accent)">' + T("Ô phải chỉ có 1 dòng → áp dụng cho tất cả URL cũ") + "</span>");
      else if (p.rawR > p.rawL && p.nR) msgs.push('<span style="color:var(--warn)">' + T("Số dòng 2 bên chưa khớp") + " (" + p.rawL + " / " + p.rawR + ")</span>");
      if (p.items.some(function (x) { return x.self; }) && !p.one) msgs.push(T("Dòng trống bên phải = tự trỏ về chính nó"));
      p.errs.slice(0, 3).forEach(function (m) { msgs.push('<span style="color:var(--crit)">' + esc(m) + "</span>"); });
      $("#cn-check").innerHTML = msgs.join(" · ");
      $("#cn-add-save").disabled = !p.items.length || p.errs.length > 0;
      $("#cn-add-save").textContent = T("Thêm quy tắc & áp dụng") + (p.items.length ? " (" + p.items.length + ")" : "");
    }
    var syncing = false;
    [[oldBox, newBox], [newBox, oldBox]].forEach(function (pr) {
      pr[0].addEventListener("scroll", function () {
        if (syncing) return; syncing = true;
        pr[1].scrollTop = pr[0].scrollTop; $("#cn-ln").scrollTop = oldBox.scrollTop; $("#cn-rn").scrollTop = newBox.scrollTop;
        syncing = false;
      });
      pr[0].addEventListener("input", refresh);
    });
    $("#cn-clear").onclick = function () { oldBox.value = ""; newBox.value = ""; refresh(); oldBox.focus(); };
    $("#cn-add-save").onclick = function (e) {
      busy(e.currentTarget, async function () {
        var p = pairs();
        if (!p.items.length) throw new Error(T("Chưa nhập dòng nào"));
        if (p.errs.length) throw new Error(p.errs[0]);
        await applyMulti(p.items.map(function (x) { return { url: x.url, canonical: x.canonical }; }), $("#cn-dep"));
      });
    };
    refresh();
    renderList();

    /* ---------- (3) Kiểm tra ---------- */
    var lcount = function () { var n = ($("#cn-list").value.match(/\S+/g) || []).length; $("#cn-lcount").textContent = n ? n + " " + T("dòng") : ""; };
    $("#cn-list").addEventListener("input", lcount);
    $("#cn-fromold").onclick = function () { var v = ($("#cn-old").value || "").trim(); if (!v) return toast(T("Ô URL cũ đang trống")); $("#cn-list").value = v; lcount(); };
    $("#cn-run").onclick = function (e) {
      busy(e.currentTarget, async function () {
        var res = (await api("POST", "/canonical-audit", { list: $("#cn-list").value })).results;
        var nRed = res.filter(function (x) { return x.kind === "redirect" && !x.issues.length; }).length;
        var nOk = res.filter(function (x) { return x.kind && x.kind !== "redirect" && !x.issues.length; }).length, nBad = res.length - nOk - nRed;
        var doms = {}; res.forEach(function (x) { if (x.domain) doms[x.domain] = 1; });
        var isEd = function (x) { return x.kind && x.kind !== "redirect" && x.kind !== "error"; };
        var anyEd = res.some(isEd);
        var KIND = { self: ["Tự trỏ", "b-ok"], other: ["Trỏ URL khác", "b-info"], missing: ["Thiếu", "b-crit"], redirect: ["Chuyển hướng", "b-warn"], error: ["Lỗi", "b-crit"] };
        $("#cn-audit").innerHTML = '<div class="df-row" style="margin-top:12px"><span class="badge b-info">' + res.length + " URL · " + Object.keys(doms).length + " domain</span>" +
            '<span class="badge b-ok">' + nOk + " OK</span>" + (nRed ? '<span class="badge b-warn">' + nRed + " " + T("đang chuyển hướng") + "</span>" : "") + (nBad ? '<span class="badge b-crit">' + nBad + " " + T("có vấn đề") + "</span>" : "") + "</div>" +
          (nRed ? '<div class="df-muted" style="margin-top:8px">ℹ ' + T("Domain đang chuyển hướng (301/302): Google đi theo chuyển hướng tới đích, nên không cần — và không áp dụng được — canonical cho các URL này.") + "</div>" : "") +
          '<div class="tbl-wrap df-tbl" style="margin-top:8px"><table><thead><tr>' + (anyEd ? '<th style="width:34px"></th>' : "") + "<th>URL</th><th>" + T("Loại") + "</th><th>" + T("Canonical hiện tại") + "</th><th>" + T("Vấn đề") + "</th>" + (anyEd ? '<th style="min-width:240px">' + T("Canonical mới (để trống = tự trỏ)") + "</th>" : "") + "</tr></thead><tbody>" +
          res.map(function (x, i) {
            var editable = isEd(x), k = KIND[x.kind];
            return "<tr>" + (anyEd ? "<td>" + (editable ? '<input type="checkbox" data-ci="' + i + '">' : "") + "</td>" : "") + '<td class="df-mono">' + esc(x.url) + "</td>" +
              "<td>" + (k ? '<span class="badge ' + k[1] + '">' + T(k[0]) + "</span>" : "") + (x.viaWorker ? ' <span class="badge b-info">' + T("Đang qua Worker") + "</span>" : "") + "</td>" +
              '<td class="df-mono">' + (x.kind === "self" ? '<span class="df-muted">(' + T("chính nó") + ")</span>" : x.kind === "redirect" ? '<span class="df-muted">↪ ' + (x.status || "") + (x.location ? " → </span>" + esc(x.location) : "</span>") : esc(x.canonical || "—")) + "</td>" +
              '<td class="df-iss">' + (x.issues.length ? x.issues.map(function (m) { return '<div class="x">✕ ' + esc(M(m)) + "</div>"; }).join("") : x.kind === "redirect" ? '<span class="df-muted">' + T("Không cần canonical") + "</span>" : '<span class="badge b-ok">OK</span>') + "</td>" +
              (anyEd ? "<td>" + (editable ? '<input class="inp mono" style="padding:6px 9px;font-size:.74rem" data-cv="' + i + '" value="' + esc(x.rule || (x.kind === "other" ? x.canonical : "")) + '" placeholder="(' + T("chính nó") + ')">' : "") + "</td>" : "") + "</tr>";
          }).join("") + "</tbody></table></div>" +
          (anyEd ? '<div class="df-row" style="margin-top:10px"><button class="btn primary" id="cn-save" disabled>' + T("Lưu canonical đã chọn") + '</button></div><div id="cn-dep2"></div>' : "");
        if (!anyEd) return;
        var upd = function () { $("#cn-save").disabled = !$$("[data-ci]:checked").length; };
        $$("[data-ci]").forEach(function (c) { c.onchange = upd; });
        $$("[data-cv]").forEach(function (inp) { inp.oninput = function () { var c = $('[data-ci="' + inp.getAttribute("data-cv") + '"]'); if (c) c.checked = true; upd(); }; });
        $("#cn-save").onclick = function (ev) {
          busy(ev.currentTarget, async function () {
            var items = $$("[data-ci]:checked").map(function (c) {
              var i = +c.getAttribute("data-ci"), v = ($('[data-cv="' + i + '"]').value || "").trim();
              return { url: res[i].url, canonical: v || res[i].url.split("#")[0].split("?")[0] };
            });
            await applyMulti(items, $("#cn-dep2"));
          });
        };
      });
    };
  }

  /* ================= Tab: Hướng dẫn ================= */
  // Nội dung hướng dẫn đầy đủ cho khách — 2 bản VI / EN viết riêng cho tự nhiên
  function gStep(n, title, html) { return '<div class="dg-step"><div class="dg-n">' + n + '</div><div><b>' + title + "</b>" + (html ? '<div class="dg-t">' + html + "</div>" : "") + "</div></div>"; }
  function gSec(id, title, html, open) { return '<details class="panel dg-sec" id="dg-' + id + '"' + (open ? " open" : "") + '><summary>' + title + '</summary><div class="pbody dg-body">' + html + "</div></details>"; }
  function gTable(head, rows) {
    return '<div class="tbl-wrap" style="margin:10px 0"><table><thead><tr>' + head.map(function (h) { return "<th>" + h + "</th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + c + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>";
  }
  var gOk = '<span class="badge b-ok">✓</span>', gWarn = '<span class="badge b-warn">5/8</span>', gNo = '<span class="badge b-warn">✕</span>';
  function gNote(kind, html) { return '<div class="note ' + (kind || "") + '" style="margin:10px 0">' + ICON_INFO + "<div>" + html + "</div></div>"; }

  var GUIDE = {
    vi: function () {
      var code = function (s) { return '<span class="df-mono">' + s + "</span>"; };
      return [
        ["quick", "Bắt đầu nhanh trong 3 bước",
          gStep(1, "Tạo API Token trên Cloudflare", "Làm theo mục <a href=\"#\" data-gj=\"token\">Tạo API Token</a> bên dưới (khoảng 3 phút). Có domain ở nhiều tài khoản Cloudflare cũng thường chỉ cần 1 token.") +
          gStep(2, "Dán token vào Raccoon", "Tab <a href=\"#\" data-go=\"conn\">Kết nối Cloudflare</a> → ô <b>API Token</b> → bấm <b>Kiểm tra &amp; lưu</b>. Raccoon tự lấy toàn bộ domain trong các tài khoản Cloudflare mà token truy cập được.") +
          gStep(3, "301 domain", "Tab <a href=\"#\" data-go=\"bulk\">301 hàng loạt</a>: ô trái dán domain cũ, ô phải dán domain mới → <b>Xem trước</b> → <b>Áp dụng</b>. Xong. Raccoon tự kiểm tra 301 có chạy đúng không.") +
          gNote("df-good", "Bạn <b>không cần</b> đủ mọi dấu ✓. Chỉ cần <b>Redirect Rules</b> hoặc <b>Page Rules</b> có ✓ là đã 301 được toàn bộ domain."), true],

        ["token", "Tạo API Token Cloudflare (chi tiết từng bước)",
          gStep(1, "Mở trang tạo token", "Đăng nhập " + code("dash.cloudflare.com") + " → bấm ảnh đại diện góc phải → <b>My Profile</b> → <b>API Tokens</b> → <b>Create Token</b> → kéo xuống cuối, mục <b>Custom token</b> → <b>Get started</b>.") +
          gStep(2, "Đặt tên token", "Ví dụ " + code("Raccoon") + ".") +
          gStep(3, "Thêm quyền (Permissions)", "Bấm <b>+ Add more</b> để thêm từng dòng. Cột cuối cho biết dòng đó dùng cho tính năng nào — không dùng tính năng nào thì bỏ qua dòng đó." +
            gTable(["Cột 1", "Cột 2", "Cột 3", "Dùng cho"], [
              ["Zone", "Zone", "Read", "<b>Bắt buộc</b> — đọc danh sách domain"],
              ["Zone", "DNS", "Edit", "Nên có — tạo bản ghi cho domain không còn hosting"],
              ["Zone", "Single Redirect <span class=\"df-muted\">(có nơi ghi Dynamic Redirect)</span>", "Edit", "Kiểu <b>Redirect Rules</b> (khuyên dùng)"],
              ["Zone", "Page Rules", "Edit", "Kiểu <b>Page Rules</b>"],
              ["Account", "Account Filter Lists", "Edit", "Kiểu <b>Bulk</b>"],
              ["Account", "Bulk URL Redirects", "Edit", "Kiểu <b>Bulk</b>"],
              ["Account", "Workers Scripts", "Edit", "Tab <b>Canonical</b>"],
              ["Zone", "Workers Routes", "Edit", "Tab <b>Canonical</b>"],
            ])) +
          gStep(4, "Chọn phạm vi", "<b>Account Resources</b>: " + code("Include → All accounts") + ".<br><b>Zone Resources</b>: " + code("Include → All zones") + ".<br>Chọn “All” để token bao luôn mọi tài khoản và domain — kể cả domain bạn thêm sau này, khỏi phải sửa token.") +
          gStep(5, "Bỏ trống phần còn lại", "<b>Client IP Address Filtering</b> và <b>TTL</b> để trống (token không hết hạn). Nếu đặt TTL, khi hết hạn bạn phải vào Raccoon bấm <b>Đổi token</b>.") +
          gStep(6, "Tạo và sao chép", "<b>Continue to summary</b> → <b>Create Token</b> → bấm <b>Copy</b>. Cloudflare <b>chỉ hiện token 1 lần</b> — dán ngay vào Raccoon.") +
          gNote("df-warn", "<b>Sửa quyền token đã có?</b> Vào API Tokens → ⋯ → <b>Edit</b>, thêm quyền → <b>Update token</b>. Chuỗi token <b>giữ nguyên</b>, nên trong Raccoon chỉ cần bấm <b>Kiểm tra</b>, không cần “Đổi token”.")],

        ["multi", "Domain nằm ở nhiều tài khoản Cloudflare",
          "<p>Có 2 trường hợp:</p>" +
          gStep("A", "Một email được mời vào nhiều tài khoản", "Ví dụ email của bạn là thành viên của 8 tài khoản Cloudflare. Tạo <b>1 token</b> bằng email đó, chọn " + code("All accounts") + " → Raccoon thấy domain của cả 8 tài khoản trong <b>1 kết nối</b>. Cột “Tài khoản” liệt kê đủ các tài khoản.") +
          gStep("B", "Mỗi tài khoản một email riêng", "Đăng nhập từng tài khoản, tạo token cho từng cái, rồi <b>thêm nhiều kết nối</b> trong Raccoon. Raccoon tự gộp domain và tự biết domain nào thuộc tài khoản nào khi tạo 301.") +
          gNote("", "<b>Thành viên bị giới hạn quyền:</b> nếu bạn chỉ được mời với vai trò hạn chế (ví dụ chỉ quản lý DNS hoặc vài domain), Cloudflare <b>không cho</b> token có quyền cấp tài khoản (Bulk, Workers) ở tài khoản đó — dù token chọn All accounts. Redirect Rules / Page Rules vẫn chạy nếu bạn có quyền trên domain. Muốn dùng Bulk/Canonical ở tài khoản đó, nhờ chủ tài khoản nâng bạn lên <b>Administrator</b>.") +
          gNote("", "Hai kết nối cùng thấy một domain: Raccoon dùng kết nối có nhãn <b>Chính</b>, chưa đặt thì dùng kết nối thêm trước.")],

        ["status", "Đọc trạng thái kết nối (✓ ✕)",
          "<p>Ở tab Kết nối Cloudflare, bấm <b>Kiểm tra</b> để Raccoon thử từng quyền:</p>" +
          gTable(["Hiển thị", "Ý nghĩa", "Cần làm gì"], [
            ['<span class="badge b-ok">OK</span>', "Token còn hoạt động, đọc được domain", "—"],
            ['<span class="badge b-crit">Lỗi</span>', "Token sai, bị xóa, hết hạn hoặc mất quyền đọc domain", "Rê chuột lên chữ Lỗi xem lý do → tạo token mới → <b>Đổi token</b>"],
            [gOk + " Redirect Rules / Page Rules", "Dùng được kiểu 301 đó cho mọi domain", "—"],
            [gNo + " Redirect Rules / Page Rules", "Token thiếu quyền Edit tương ứng", "Thêm quyền ở bước 3 mục Tạo API Token"],
            [gOk + " Bulk 8/8", "Bulk dùng được ở cả 8 tài khoản Cloudflare", "—"],
            [gWarn + " Bulk", "Bulk chỉ dùng được ở 5/8 tài khoản. Bấm dòng “Thiếu quyền Bulk ở…” để xem tài khoản nào", "Không bắt buộc. Domain ở tài khoản thiếu quyền vẫn 301 bằng Redirect Rules / Page Rules"],
            [gNo + " Bulk 0/8", "Chưa có quyền Bulk", "Không bắt buộc — chỉ cần khi chuyển hàng nghìn URL lẻ"],
          ]) +
          gNote("df-good", "Dấu ✕ ở Bulk <b>không phải lỗi</b> và không ảnh hưởng việc 301 bằng Redirect Rules / Page Rules.")],

        ["types", "Chọn kiểu 301 nào?",
          gTable(["", "Page Rules (mặc định)", "Redirect Rules", "Bulk Redirects"], [
            ["Nên dùng khi", "<b>Mặc định</b> — 301 cả domain kiểu " + code("cu.com/*") + " → " + code("moi.com/$1"), "Cần mã 307/308, hoặc domain đã hết lượt Page Rule", "Hàng nghìn URL lẻ, vượt hạn mức 2 kiểu kia"],
            ["Nằm ở đâu trên Cloudflare", "Từng domain → Rules → Page Rules", "Từng domain → Rules → Redirect Rules", "Tài khoản → Rules → Bulk Redirects"],
            ["Hạn mức gói Free", "3 rule / domain (hết lượt → Raccoon tự dùng Redirect Rules)", "10 rule / domain", "10.000 / tài khoản"],
            ["Mã hỗ trợ", "301 302", "301 302 307 308", "301 302 307 308"],
            ["Quyền cần", "Page Rules · Edit", "Single Redirect · Edit", "Account Filter Lists + Bulk URL Redirects · Edit"],
          ]) +
          "<p>Mỗi dòng 301 dùng <b>1 rule</b> trên domain nguồn. 301 cả domain chỉ tốn 1 rule, nên gói Free thoải mái. Lệnh 301 trên Raccoon luôn <b>đè lên mọi chuyển hướng cũ</b> của cùng domain/URL — kể cả Page Rule, Redirect Rule hay Bulk tạo tay trên Cloudflare, dù khác kiểu: rule cũ bị gỡ, chỉ còn rule mới. Bước Xem trước liệt kê trước các rule sẽ bị gỡ.</p>" +
          "<p><b>Mặc định Raccoon tạo đúng kiểu Forwarding URL có đuôi /$1</b> (" + code("cu.com/*") + " → " + code("https://moi.com/$1") + "): kiểu <b>Page Rules</b>, tick <b>Giữ nguyên đường dẫn</b>, bỏ tick “Áp dụng cho cả www và subdomain”. Tick ô đó sẽ thành " + code("*cu.com/*") + " → " + code(".../$2") + " (bắt thêm www và subdomain). Domain nào hết lượt Page Rule hoặc token thiếu quyền Page Rules, Raccoon tự tạo Redirect Rule thay và báo trong kết quả.</p>"],

        ["bulk", "301 hàng loạt bằng 2 ô",
          gStep(1, "Ô trái — domain / URL cũ", "Mỗi dòng 1 nguồn. Không cần " + code("https://") + ".<br>• Chỉ tên miền (" + code("cu.com") + ") = chuyển <b>cả domain</b>.<br>• Có đường dẫn (" + code("cu.com/trang-a/") + ") = chỉ chuyển <b>đúng URL đó</b>.") +
          gStep(2, "Ô phải — đích 301", "Dòng nào ghép với dòng đó (dòng 1 trái → dòng 1 phải). Ô phải <b>chỉ có 1 dòng</b> = mọi nguồn bên trái cùng về đích đó. Đích nên ghi đủ " + code("https://") + ".") +
          gStep(3, "Chọn tùy chọn", "• <b>Giữ nguyên đường dẫn</b>: " + code("cu.com/abc") + " → " + code("moi.com/abc") + ". Bỏ tick = mọi trang về trang chủ đích.<br>• <b>Áp dụng cho cả www và subdomain</b>: chuyển luôn " + code("www.cu.com") + ".<br>• <b>Giữ query string</b>: giữ " + code("?utm=…") + ".<br>• <b>Tự tạo bản ghi A proxied</b>: cho domain không còn bản ghi DNS nào (đã hết hosting) — 301 chỉ chạy khi domain đi qua Cloudflare (đám mây cam).") +
          gStep(4, "Xem trước", "Raccoon kiểm tra từng dòng trước khi làm thật và báo: vòng lặp (A→B→A), chuyển hướng nối chuỗi, dòng trùng, domain không có trong Cloudflare của bạn, zone chưa active, DNS chưa bật proxy, token thiếu quyền, vượt hạn mức gói, dòng sẽ thay thế rule cũ.") +
          gStep(5, "Áp dụng", "Chạy nền, có thanh tiến độ, tối đa 3.000 dòng/lần. Bạn có thể đóng trang — kết quả vẫn được lưu.") +
          gStep(6, "Kiểm tra thực tế", "Raccoon truy cập từng nguồn và xác nhận trả về đúng 301 tới đúng đích.") +
          gNote("", "Có file Excel/CSV? Bấm <b>Nhập file CSV/TXT</b> — mỗi dòng " + code("nguồn, đích") + " (dấu phẩy, chấm phẩy, tab hoặc " + code("->") + " đều được).") +
          gNote("", "Cách nhanh khác: tab <a href=\"#\" data-go=\"domains\">Tên miền</a> → tick nhiều domain → <b>301 các domain đã chọn về…</b> → nhập đích.")],

        ["active", "Xem, xuất và gỡ chuyển hướng",
          "<p>Tab <a href=\"#\" data-go=\"active\">Đang hoạt động</a> liệt kê mọi chuyển hướng của cả 3 kiểu trên mọi domain — kể cả rule bạn tạo tay trên Cloudflare (nhãn <b>Tạo trên Cloudflare</b>).</p>" +
          "<p>• Lọc theo trạng thái <b>Chạy đúng / Lỗi / Chưa kiểm tra</b>.<br>• <b>Xuất CSV</b> để lưu trữ hoặc gửi khách.<br>• Tick chọn → <b>Xóa</b> để gỡ chuyển hướng trên Cloudflare. Rule khác của bạn không bị ảnh hưởng.</p>" +
          "<p>Raccoon tự kiểm tra lại mọi chuyển hướng định kỳ (mặc định 6 giờ/lần). Chuyển hướng hỏng hiện đỏ ở tab Tên miền và Đang hoạt động.</p>"],

        ["canon", "Canonical cho web không phải WordPress",
          "<p>Tab <a href=\"#\" data-go=\"canon\">Canonical</a> đặt thẻ " + code("&lt;link rel=\"canonical\"&gt;") + " cho mọi loại web (HTML tĩnh, Laravel, Shopify…) miễn domain chạy qua Cloudflare. Raccoon cài một Cloudflare Worker sửa thẻ khi trang đi qua Cloudflare — không cần sửa code web.</p>" +
          gStep(1, "Nhập 2 ô ở khung Đặt canonical", "Ô trái: URL cũ <b>đầy đủ</b> (có tên domain) — dán được nhiều domain cùng lúc, Raccoon tự chia về đúng domain. Ô phải: URL canonical tương ứng. Ô phải để trống dòng nào = dòng đó trỏ về chính nó. Ô phải chỉ 1 dòng = áp dụng cho mọi URL bên trái.") +
          gStep(2, "Xem lại ở danh sách Domain đã đặt canonical", "Bấm vào domain để xem các quy tắc đang chạy, bỏ từng quy tắc, <b>Sửa trong ô Đặt canonical</b> (chép quy tắc cũ lên 2 ô để sửa) hoặc <b>Kiểm tra domain này</b>. Domain chưa có canonical: chọn ở ô <b>+ Thêm domain khác…</b>. Mọi lệnh đã chạy nằm ở <b>Lịch sử lệnh canonical</b> cuối trang.") +
          gStep(3, "Chọn chế độ (trong từng domain)", "<b>Chỉ các URL có quy tắc</b> (mặc định, gần như không tốn lượt Worker) hoặc <b>Mọi trang</b> (trang không có quy tắc tự trỏ về chính nó, bỏ " + code("?utm=") + ", " + code("?page=") + "…).") +
          gNote("", "Cần quyền <b>Workers Scripts · Edit</b> và <b>Workers Routes · Edit</b>. Gói Workers Free: 100.000 request/ngày cho cả tài khoản Cloudflare.")],

        ["faq", "Lỗi thường gặp",
          gTable(["Hiện tượng", "Nguyên nhân & cách xử lý"], [
            ["Đã áp dụng nhưng mở domain cũ không chuyển", "• DNS của domain đang <b>đám mây xám</b> (DNS only) → bật đám mây cam (Proxied).<br>• Zone còn <b>Pending</b> → đổi nameserver tại nhà đăng ký sang nameserver Cloudflare.<br>• Trình duyệt nhớ kết quả cũ → thử tab ẩn danh."],
            ["Chuyển sai đích hoặc không đúng như mong muốn", "Domain còn rule khác ưu tiên cao hơn (Page Rule, Redirect Rule, Worker cũ). Xem tab Đang hoạt động, gỡ rule thừa."],
            ["“Vượt hạn mức gói”", "Domain đã đủ 10 Redirect Rules / 3 Page Rules (gói Free). Gỡ rule không dùng, chuyển sang kiểu khác, hoặc dùng Bulk."],
            ["“Token thiếu quyền”", "Thêm quyền tương ứng cho token (mục Tạo API Token, bước 3) → bấm Kiểm tra."],
            ["“Domain không có trong Cloudflare của bạn”", "Domain chưa được thêm vào Cloudflare, hoặc nằm ở tài khoản mà token chưa truy cập được → thêm kết nối hoặc sửa token sang All accounts."],
            ["Kết nối báo Lỗi", "Token bị xóa / hết hạn / bị đổi quyền. Tạo token mới → Đổi token."],
            ["Thiếu domain mới thêm", "Bấm <b>Tải lại</b> ở tab Tên miền (Raccoon lưu danh sách 10 phút)."],
          ])],

        ["safe", "Bảo mật & dữ liệu",
          "<p>• Token được <b>mã hóa</b> trên máy chủ, không bao giờ gửi lại trình duyệt và chỉ tài khoản Raccoon của bạn dùng được.<br>" +
          "• Mỗi tài khoản Raccoon chỉ thấy kết nối, chuyển hướng và nhật ký của chính mình.<br>" +
          "• Raccoon chỉ gỡ chuyển hướng cũ của đúng các domain/URL bạn đang 301 (để rule mới không bị che); rule của domain khác và các loại rule khác (cache, bảo mật…) giữ nguyên.<br>" +
          "• Raccoon không tự bật proxy cho bản ghi DNS đang chạy web.<br>" +
          "• Muốn thu hồi quyền: xóa token trên Cloudflare hoặc bấm <b>Gỡ</b> trong Raccoon.</p>"],
      ];
    },
    en: function () {
      var code = function (s) { return '<span class="df-mono">' + s + "</span>"; };
      return [
        ["quick", "Get started in 3 steps",
          gStep(1, "Create a Cloudflare API token", "Follow <a href=\"#\" data-gj=\"token\">Create an API token</a> below (about 3 minutes). Even with domains across several Cloudflare accounts, one token is usually enough.") +
          gStep(2, "Paste the token into Raccoon", "<a href=\"#\" data-go=\"conn\">Cloudflare connections</a> tab → <b>API Token</b> → <b>Verify &amp; save</b>. Raccoon loads every domain in the Cloudflare accounts the token can access.") +
          gStep(3, "Redirect your domains", "<a href=\"#\" data-go=\"bulk\">Bulk 301</a> tab: old domains on the left, new domains on the right → <b>Preview</b> → <b>Apply</b>. Done — Raccoon then checks the redirects actually work.") +
          gNote("df-good", "You <b>don't need</b> every ✓. Either <b>Redirect Rules</b> or <b>Page Rules</b> with ✓ is enough to redirect all your domains."), true],

        ["token", "Create a Cloudflare API token (step by step)",
          gStep(1, "Open the token page", "Log in to " + code("dash.cloudflare.com") + " → profile icon (top right) → <b>My Profile</b> → <b>API Tokens</b> → <b>Create Token</b> → scroll to <b>Custom token</b> → <b>Get started</b>.") +
          gStep(2, "Name the token", "e.g. " + code("Raccoon") + ".") +
          gStep(3, "Add permissions", "Click <b>+ Add more</b> for each row. The last column tells which feature needs it — skip rows for features you won't use." +
            gTable(["Column 1", "Column 2", "Column 3", "Used for"], [
              ["Zone", "Zone", "Read", "<b>Required</b> — list domains"],
              ["Zone", "DNS", "Edit", "Recommended — create records for domains with no hosting"],
              ["Zone", "Single Redirect <span class=\"df-muted\">(sometimes Dynamic Redirect)</span>", "Edit", "<b>Redirect Rules</b> (recommended)"],
              ["Zone", "Page Rules", "Edit", "<b>Page Rules</b>"],
              ["Account", "Account Filter Lists", "Edit", "<b>Bulk</b>"],
              ["Account", "Bulk URL Redirects", "Edit", "<b>Bulk</b>"],
              ["Account", "Workers Scripts", "Edit", "<b>Canonical</b> tab"],
              ["Zone", "Workers Routes", "Edit", "<b>Canonical</b> tab"],
            ])) +
          gStep(4, "Set the scope", "<b>Account Resources</b>: " + code("Include → All accounts") + ".<br><b>Zone Resources</b>: " + code("Include → All zones") + ".<br>“All” covers every account and domain — including ones you add later, so you never need to edit the token.") +
          gStep(5, "Leave the rest empty", "Leave <b>Client IP Address Filtering</b> and <b>TTL</b> empty (no expiry). If you set a TTL, use <b>Replace token</b> in Raccoon when it expires.") +
          gStep(6, "Create and copy", "<b>Continue to summary</b> → <b>Create Token</b> → <b>Copy</b>. Cloudflare <b>shows the token only once</b> — paste it into Raccoon right away.") +
          gNote("df-warn", "<b>Editing an existing token?</b> API Tokens → ⋯ → <b>Edit</b>, add permissions → <b>Update token</b>. The token string <b>stays the same</b>, so just click <b>Check</b> in Raccoon — no need to replace it.")],

        ["multi", "Domains across several Cloudflare accounts",
          gStep("A", "One email invited to several accounts", "E.g. your email is a member of 8 Cloudflare accounts. Create <b>one token</b> with that email and choose " + code("All accounts") + " → Raccoon sees all 8 accounts in <b>one connection</b>.") +
          gStep("B", "Each account has its own email", "Log in to each account, create a token in each, and <b>add several connections</b>. Raccoon merges the domains and knows which account each belongs to.") +
          gNote("", "<b>Restricted members:</b> if you were invited with a limited role (e.g. DNS only or a few domains), Cloudflare will <b>not</b> grant account-level permissions (Bulk, Workers) on that account — even with All accounts. Redirect Rules / Page Rules still work if you have access to the domain. To use Bulk/Canonical there, ask the owner to make you an <b>Administrator</b>.") +
          gNote("", "If two connections see the same domain, Raccoon uses the one marked <b>Main</b>, otherwise the one added first.")],

        ["status", "Reading connection status (✓ ✕)",
          "<p>On the Cloudflare connections tab, click <b>Check</b> to test each permission:</p>" +
          gTable(["Shown", "Meaning", "What to do"], [
            ['<span class="badge b-ok">OK</span>', "Token works and can read domains", "—"],
            ['<span class="badge b-crit">Failing</span>', "Token wrong, deleted, expired or can't read domains", "Hover to see why → create a new token → <b>Replace token</b>"],
            [gOk + " Redirect Rules / Page Rules", "That redirect type works for all domains", "—"],
            [gNo + " Redirect Rules / Page Rules", "Token lacks the matching Edit permission", "Add it (step 3 of Create an API token)"],
            [gOk + " Bulk 8/8", "Bulk works on all 8 Cloudflare accounts", "—"],
            [gWarn + " Bulk", "Bulk works on 5 of 8 accounts. Open “Missing Bulk permission on…” to see which", "Optional. Domains in those accounts still redirect with Redirect Rules / Page Rules"],
            [gNo + " Bulk 0/8", "No Bulk permission", "Optional — only needed for thousands of single URLs"],
          ]) +
          gNote("df-good", "✕ on Bulk is <b>not an error</b> and doesn't affect Redirect Rules / Page Rules.")],

        ["types", "Which redirect type?",
          gTable(["", "Page Rules (default)", "Redirect Rules", "Bulk Redirects"], [
            ["Use when", "<b>Default</b> — whole-domain redirect like " + code("old.com/*") + " → " + code("new.com/$1"), "You need 307/308, or the domain is out of Page Rules", "Thousands of single URLs, beyond the other limits"],
            ["Where on Cloudflare", "Each domain → Rules → Page Rules", "Each domain → Rules → Redirect Rules", "Account → Rules → Bulk Redirects"],
            ["Free plan limit", "3 per domain (when out, Raccoon uses Redirect Rules)", "10 per domain", "10,000 per account"],
            ["Status codes", "301 302", "301 302 307 308", "301 302 307 308"],
            ["Permission", "Page Rules · Edit", "Single Redirect · Edit", "Account Filter Lists + Bulk URL Redirects · Edit"],
          ]) +
          "<p>Each line uses <b>one rule</b> on the source domain; a whole-domain redirect uses just one. A Raccoon redirect always <b>overrides every older redirect</b> for the same domain/URL — including Page Rules, Redirect Rules or Bulk entries made by hand on Cloudflare, of any type: the old ones are removed and only the new one remains. Preview lists what will be removed.</p>" +
          "<p><b>By default Raccoon creates the classic Forwarding URL with /$1</b> (" + code("old.com/*") + " → " + code("https://new.com/$1") + "): <b>Page Rules</b>, <b>Keep path</b> ticked, “Include www and subdomains” unticked. Ticking that box gives " + code("*old.com/*") + " → " + code(".../$2") + " (also catches www and subdomains). If a domain is out of Page Rules or the token lacks Page Rules permission, Raccoon creates a Redirect Rule instead and says so in the result.</p>"],

        ["bulk", "Bulk 301 with the two boxes",
          gStep(1, "Left box — old domains / URLs", "One source per line, no " + code("https://") + " needed.<br>• Domain only (" + code("old.com") + ") = redirect the <b>whole domain</b>.<br>• With a path (" + code("old.com/page-a/") + ") = redirect <b>that URL only</b>.") +
          gStep(2, "Right box — targets", "Line 1 left → line 1 right, and so on. <b>Only one line</b> on the right = every source goes to that target. Write targets with " + code("https://") + ".") +
          gStep(3, "Options", "• <b>Keep path</b>: " + code("old.com/abc") + " → " + code("new.com/abc") + ". Unticked = everything goes to the target home page.<br>• <b>Include www and subdomains</b>.<br>• <b>Keep query string</b> (" + code("?utm=…") + ").<br>• <b>Create a proxied A record</b>: for domains with no DNS record left (no hosting) — redirects only work through Cloudflare's proxy (orange cloud).") +
          gStep(4, "Preview", "Raccoon checks every line first and flags loops (A→B→A), chains, duplicates, domains not in your Cloudflare, inactive zones, unproxied DNS, missing permissions, plan limits, and lines that replace an existing rule.") +
          gStep(5, "Apply", "Runs in the background with a progress bar, up to 3,000 lines per run. You can close the page.") +
          gStep(6, "Live check", "Raccoon requests each source and confirms it returns the right redirect to the right target.") +
          gNote("", "Have a spreadsheet? <b>Import CSV/TXT</b> — one " + code("source, target") + " per line (comma, semicolon, tab or " + code("->") + ").") +
          gNote("", "Quicker: <a href=\"#\" data-go=\"domains\">Domains</a> tab → tick domains → <b>301 selected domains to…</b>.")],

        ["active", "View, export and remove redirects",
          "<p>The <a href=\"#\" data-go=\"active\">Active redirects</a> tab lists every redirect of all 3 types — including rules made by hand on Cloudflare (labelled <b>Made on Cloudflare</b>).</p>" +
          "<p>• Filter by <b>Working / Failing / Not checked</b>.<br>• <b>Export CSV</b>.<br>• Tick → <b>Delete</b> to remove from Cloudflare. Your other rules are untouched.</p>" +
          "<p>Raccoon re-checks every redirect periodically (every 6 hours by default); broken ones show in red.</p>"],

        ["canon", "Canonical for non-WordPress sites",
          "<p>The <a href=\"#\" data-go=\"canon\">Canonical</a> tab sets " + code("&lt;link rel=\"canonical\"&gt;") + " on any site (static HTML, Laravel, Shopify…) running through Cloudflare, using a Cloudflare Worker — no site code changes.</p>" +
          gStep(1, "Fill the two Set canonical boxes", "Left: <b>full</b> old URLs (with the domain) — mix many domains, Raccoon sorts each line to its own domain. Right: matching canonical URLs. Empty right line = self-canonical. One right line = applies to every left URL.") +
          gStep(2, "Review in Domains with canonical", "Click a domain to see its live rules, remove single rules, <b>Edit in Set canonical</b> (copies the rules back into the boxes) or <b>Check this domain</b>. For a domain without canonical yet, use <b>+ Add another domain…</b>. Every command run is in <b>Canonical command history</b> at the bottom.") +
          gStep(3, "Pick a mode (per domain)", "<b>Only URLs with rules</b> (default, uses almost no Worker requests) or <b>Every page</b> (pages without a rule become self-canonical, stripping " + code("?utm=") + ", " + code("?page=") + "…).") +
          gNote("", "Needs <b>Workers Scripts · Edit</b> and <b>Workers Routes · Edit</b>. Workers Free: 100,000 requests/day per Cloudflare account.")],

        ["faq", "Troubleshooting",
          gTable(["Problem", "Cause & fix"], [
            ["Applied, but the old domain doesn't redirect", "• DNS is <b>grey cloud</b> (DNS only) → switch to orange (Proxied).<br>• Zone is <b>Pending</b> → point the registrar's nameservers to Cloudflare.<br>• Browser cached the old result → try a private window."],
            ["Redirects to the wrong place", "Another higher-priority rule exists (Page Rule, Redirect Rule, old Worker). Check Active redirects and remove extras."],
            ["“Plan limit reached”", "The domain already has 10 Redirect Rules / 3 Page Rules (Free). Remove unused rules, switch type, or use Bulk."],
            ["“Missing permission”", "Add the permission to the token (Create an API token, step 3) → Check."],
            ["“Domain not in your Cloudflare”", "Not added to Cloudflare, or in an account the token can't reach → add a connection or set the token to All accounts."],
            ["Connection shows Failing", "Token deleted / expired / permissions changed. Create a new token → Replace token."],
            ["Newly added domain missing", "Click <b>Reload</b> on the Domains tab (the list is cached for 10 minutes)."],
          ])],

        ["safe", "Security & data",
          "<p>• Tokens are <b>encrypted</b> on the server, never sent back to the browser, and usable only by your Raccoon account.<br>" +
          "• Each Raccoon account sees only its own connections, redirects and log.<br>" +
          "• Raccoon only removes old redirects of the exact domains/URLs you are redirecting (so the new rule isn't hidden); other domains and other rule types (cache, security…) are kept.<br>" +
          "• Raccoon never turns on the proxy for DNS records serving a live site.<br>" +
          "• To revoke access, delete the token on Cloudflare or click <b>Remove</b> in Raccoon.</p>"],
      ];
    },
  };

  function tabGuide(body) {
    var secs = GUIDE[LANG()]();
    body.innerHTML =
      '<div class="dg-wrap"><nav class="panel dg-toc"><div class="pbody"><div class="df-sub" style="margin-top:0">' + T("Mục lục") + "</div>" +
        secs.map(function (s) { return '<a href="#" data-gj="' + s[0] + '">' + s[1] + "</a>"; }).join("") + "</div></nav>" +
      '<div class="dg-main">' + secs.map(function (s) { return gSec(s[0], s[1], s[2], s[3]); }).join("") + "</div></div>";
    $$("[data-gj]", body).forEach(function (a) {
      a.onclick = function (e) {
        e.preventDefault();
        var d = $("#dg-" + a.getAttribute("data-gj"), body);
        if (d) { d.open = true; d.scrollIntoView({ behavior: "smooth", block: "start" }); }
      };
    });
    $$("[data-go]", body).forEach(function (a) { a.onclick = function (e) { e.preventDefault(); go(a.getAttribute("data-go")); }; });
  }
  function openGuide(sec) {
    go("guide");
    if (sec) setTimeout(function () { var d = $("#dg-" + sec); if (d) { d.open = true; d.scrollIntoView({ behavior: "smooth", block: "start" }); } }, 50);
  }

  /* ================= Tab: Kết nối Cloudflare ================= */
  var PERMS = [
    ["Zone → Zone → Read", ""], ["Zone → DNS → Edit", ""],
    ["Zone → Single Redirect → Edit", "Redirect Rules"], ["Zone → Page Rules → Edit", "Page Rules"],
    ["Account → Workers Scripts → Edit", "Canonical"], ["Zone → Workers Routes → Edit", "Canonical"],
    ["Account → Account Filter Lists → Edit", "Bulk"], ["Account → Bulk URL Redirects → Edit", "Bulk"],
  ];
  async function tabConn(body) {
    var list = (await api("GET", "/connections")).connections;
    body.innerHTML =
      '<div class="grid2" style="grid-template-columns:3fr 2fr;align-items:start">' +
      '<div class="panel"><div class="phead"><div><h2 style="font-size:1rem">' + T("Kết nối Cloudflare") + '</h2><p class="df-muted" style="margin:6px 0 0">' + T("Mỗi tài khoản Cloudflare cần một API Token. Có domain ở nhiều tài khoản Cloudflare thì thêm nhiều kết nối — Raccoon tự biết domain nào ở tài khoản nào.") + "</p></div></div>" +
        '<div class="pbody" style="padding:0">' + (list.length ? '<div class="tbl-wrap" style="border:0;border-radius:0"><table><thead><tr><th>' + T("Tên gợi nhớ") + "</th><th>" + T("Tài khoản") + '</th><th class="df-num">' + T("Số domain") + "</th><th>" + T("Trạng thái") + '</th><th style="text-align:right"></th></tr></thead><tbody>' +
          list.map(function (c) {
            return "<tr><td><b>" + esc(c.name) + "</b>" + (c.main ? ' <span class="badge b-ok" title="' + esc(T("Domain trùng với kết nối khác sẽ dùng token của kết nối này")) + '">' + T("Chính") + "</span>" : "") + (c.note ? '<div class="df-muted">' + esc(c.note) + "</div>" : "") + '</td><td class="df-muted">' + (c.accounts || []).map(function (a) { return esc(a.name); }).join("<br>") + "</td>" +
              '<td class="df-num">' + (c.zoneCount == null ? "—" : c.zoneCount) + "</td>" +
              "<td>" + (c.lastError ? '<span class="badge b-crit" title="' + esc(c.lastError) + '">' + T("Lỗi") + "</span>" : '<span class="badge b-ok">OK</span>') + '<div class="df-muted" style="font-size:.68rem">' + fmtTime(c.lastOkAt) + '</div><div id="df-perm-' + esc(c.id) + '"></div></td>' +
              '<td style="text-align:right;white-space:nowrap">' + (c.main || list.length < 2 ? "" : '<button class="lnk" data-main="' + esc(c.id) + '" title="' + esc(T("Domain trùng với kết nối khác sẽ dùng token của kết nối này")) + '">' + T("Đặt làm chính") + "</button><br>") + '<button class="lnk" data-test="' + esc(c.id) + '">' + T("Kiểm tra") + '</button> · <button class="lnk" data-edit="' + esc(c.id) + '">' + T("Đổi token") + '</button> · <button class="lnk df-danger" data-del="' + esc(c.id) + '">' + T("Gỡ") + "</button></td></tr>";
          }).join("") + "</tbody></table></div>" : '<p class="df-muted" style="padding:20px;margin:0">' + T("Chưa có kết nối Cloudflare nào.") + "</p>") + "</div></div>" +
      '<div class="panel"><div class="phead"><h2 style="font-size:1rem" id="df-ftitle">' + T("Thêm kết nối") + '</h2></div><div class="pbody">' +
        '<input type="hidden" id="df-cid"><label class="fld"><span>' + T("Tên gợi nhớ") + '</span><input class="inp" id="df-cname" placeholder="CF Brand A"></label>' +
        '<label class="fld" style="margin-top:10px"><span>API Token</span><input class="inp mono" id="df-ctok" type="password" autocomplete="off"></label>' +
        '<label class="fld" style="margin-top:10px"><span>' + T("Ghi chú (tùy chọn)") + '</span><input class="inp" id="df-cnote"></label>' +
        '<div class="df-row" style="margin-top:12px"><button class="btn primary" id="df-csave">' + T("Kiểm tra & lưu") + '</button><button class="btn ghost" id="df-ccancel" hidden>' + T("Hủy") + "</button></div>" +
        '<div class="df-sub" style="margin-top:18px">' + T("Cách tạo API Token") + ' · <a href="#" class="df-gl" data-gs="token" style="color:var(--accent);text-transform:none;letter-spacing:0">' + T("Xem hướng dẫn đầy đủ") + " →</a></div>" +
        '<ol class="df-muted" style="padding-left:18px;margin:6px 0">' +
          "<li>dash.cloudflare.com → My Profile → API Tokens → Create Token → Create Custom Token</li>" +
          "<li>" + T("Quyền") + ":<br>" + PERMS.map(function (p) { return '<span class="df-mono">' + p[0] + "</span>" + (p[1] ? ' <span class="badge b-info">' + p[1] + "</span>" : ""); }).join("<br>") + "</li>" +
          "<li>Account Resources: Include → (your account) · Zone Resources: Include → All zones from an account</li></ol>" +
        '<p class="df-muted" style="margin:10px 0 0">' + T("Mẹo: nếu một email được mời làm thành viên ở nhiều tài khoản Cloudflare, tạo token bằng email đó và chọn “All accounts” — một token bao luôn mọi tài khoản.") + "</p>" +
        '<div class="note" style="margin-top:12px">' + ICON_INFO + "<div>" + T("Token được mã hóa trên máy chủ và chỉ tài khoản của bạn dùng được. Raccoon chỉ dùng token để đọc danh sách domain, tạo chuyển hướng và bản ghi DNS cho chuyển hướng.") + "</div></div>" +
      "</div></div></div>" +
      '<div class="panel" id="df-tg" style="margin-top:16px"><div class="phead"><div><h2 style="font-size:1rem">' + T("Telegram — tạo 301 bằng lệnh chat") + '</h2><p class="df-muted" style="margin:6px 0 0">' +
        T("Liên kết một chat Telegram với tài khoản này để gõ /301 cu.com moi.com ngay trong Telegram. Bot luôn gửi bản xem trước, chỉ khi bấm Áp dụng mới đổi trên Cloudflare.") + '</p></div></div>' +
        '<div class="pbody" id="df-tg-body">' + LOADING + "</div></div>";
    loadTg();

    function loadTg() {
      var box = $("#df-tg-body"); if (!box) return;
      api("GET", "/telegram").then(function (d) {
        var bots = d.bots || [];
        if (!bots.length) { box.innerHTML = '<div class="note df-warn">' + ICON_INFO + "<div>" + T("Máy chủ chưa cấu hình bot Telegram (TELEGRAM_BOT_TOKEN hoặc SITEWATCH_BOT_TOKEN). Nhờ quản trị viên thêm token bot và PUBLIC_URL rồi deploy lại.") + "</div></div>"; return; }
        box.innerHTML =
          (d.webhook ? "" : '<div class="note df-warn" style="margin-bottom:12px">' + ICON_INFO + "<div>" + T("Thiếu PUBLIC_URL nên bot chưa nhận được lệnh.") + "</div></div>") +
          '<ol class="df-muted" style="padding-left:18px;margin:0 0 12px;line-height:1.7">' +
            "<li>" + T("Mở bot") + " " + bots.map(function (b) { return '<a href="https://t.me/' + esc(b.username) + '" target="_blank" rel="noopener" style="color:var(--accent)">@' + esc(b.username) + "</a>"; }).join(" " + T("hoặc") + " ") + " " + T("(hoặc thêm bot vào nhóm của bạn).") + "</li>" +
            "<li>" + T("Bấm “Tạo mã liên kết” bên dưới rồi gửi cho bot:") + ' <span class="df-mono">/lienket MÃ</span></li>' +
            "<li>" + T("Gõ") + ' <span class="df-mono">/301 cu.com moi.com</span> ' + T("→ xem trước → bấm Áp dụng. Mặc định tạo Page Rule cu.com/* → https://moi.com/$1. Gõ /301 để xem thêm tuỳ chọn.") + "</li></ol>" +
          '<div class="df-row"><button class="btn primary" id="df-tg-code">' + T("Tạo mã liên kết") + '</button><span id="df-tg-out"></span></div>' +
          '<div class="df-sub" style="margin-top:16px">' + T("Chat đã liên kết") + " (" + d.links.length + ")</div>" +
          (d.links.length ? '<div class="tbl-wrap df-tbl" style="margin-top:6px"><table><thead><tr><th>' + T("Chat") + "</th><th>" + T("Người ra lệnh") + "</th><th>" + T("Liên kết lúc") + "</th><th></th></tr></thead><tbody>" +
            d.links.map(function (l, i) {
              return "<tr><td><b>" + esc(l.title || l.chatId) + '</b><div class="df-muted df-mono" style="font-size:.7rem">' + esc(l.chatId) + '</div></td><td>' + esc(l.tgUser || l.userId) + '</td><td class="df-muted">' + fmtTime(l.createdAt) +
                '</td><td style="text-align:right"><button class="lnk df-danger" data-tgun="' + i + '">' + T("Ngắt liên kết") + "</button></td></tr>";
            }).join("") + "</tbody></table></div>" : '<p class="df-muted" style="margin:6px 0 0">' + T("Chưa có chat nào.") + "</p>") +
          '<p class="df-muted" style="margin:12px 0 0;font-size:.78rem">' + T("Trong nhóm, chỉ cần một người gửi /lienket — sau đó mọi thành viên đều ra lệnh 301 được. Nhớ tắt privacy mode của bot (BotFather › /setprivacy › Disable) hoặc cho bot làm admin nhóm. Mỗi lệnh đều ghi vào Nhật ký.") + "</p>";
        $("#df-tg-code").onclick = function (e) {
          busy(e.currentTarget, async function () {
            var r = await api("POST", "/telegram/code");
            $("#df-tg-out").innerHTML = '<span class="df-mono" style="font-size:1.05rem;font-weight:700;letter-spacing:.08em;color:var(--fg)">/lienket ' + esc(r.code) + '</span> <button class="lnk" id="df-tg-copy">' + T("Chép") + '</button> <span class="df-muted">· ' + T("dùng trong") + " " + r.ttlMin + " " + T("phút") + "</span>";
            $("#df-tg-copy").onclick = function () { try { navigator.clipboard.writeText("/lienket " + r.code); toast(T("Đã chép")); } catch (x) {} };
          });
        };
        $$("[data-tgun]", box).forEach(function (b) {
          b.onclick = async function () {
            var l = d.links[+b.getAttribute("data-tgun")];
            if (!(await confirmBox("<p style=\"margin:0\">" + T("Ngắt liên kết chat") + " <b>" + esc(l.title || l.chatId) + "</b>? " + T("Lệnh 301 từ chat này sẽ không còn chạy.") + "</p>", T("Ngắt liên kết"), true))) return;
            busy(b, async function () { await api("POST", "/telegram/unlink", { chatId: l.chatId, userId: l.userId, title: l.title }); loadTg(); });
          };
        });
      }).catch(function (e) { box.innerHTML = errBox(e); });
    }

    function resetForm() { $("#df-cid").value = ""; $("#df-cname").value = ""; $("#df-ctok").value = ""; $("#df-cnote").value = ""; $("#df-ftitle").textContent = T("Thêm kết nối"); $("#df-ccancel").hidden = true; }
    function showPerm(c) {
      var box = $("#df-perm-" + c.id); if (!box || !c.permissions) return;
      var P = c.permissions, accs = c.accounts || [];
      var okAccs = accs.filter(function (a) { return P.bulk && P.bulk[a.id]; }), badAccs = accs.filter(function (a) { return !(P.bulk && P.bulk[a.id]); });
      var b = function (ok, label) { return '<span class="badge ' + (ok ? "b-ok" : "b-warn") + '" style="margin:2px 2px 0 0">' + (ok ? "✓ " : "✕ ") + label + "</span>"; };
      var bulk;
      if (!accs.length || !okAccs.length) bulk = b(false, "Bulk" + (accs.length > 1 ? " 0/" + accs.length : ""));
      else if (!badAccs.length) bulk = b(true, "Bulk" + (accs.length > 1 ? " " + accs.length + "/" + accs.length : ""));
      else bulk = '<span class="badge b-warn" style="margin:2px 2px 0 0" title="' + esc(T("Bulk dùng được ở") + " " + okAccs.length + "/" + accs.length + " " + T("tài khoản Cloudflare")) + '">Bulk ' + okAccs.length + "/" + accs.length + "</span>";
      var detail = "";
      if (accs.length > 1 && badAccs.length && okAccs.length) {
        detail = '<details style="margin-top:4px;font-size:.78rem"><summary class="df-muted" style="cursor:pointer">' + T("Thiếu quyền Bulk ở") + " " + badAccs.length + " " + T("tài khoản") + "</summary>" +
          '<div class="df-muted" style="margin-top:4px;line-height:1.5">' + badAccs.map(function (a) { return "✕&nbsp;" + esc(a.name); }).join("<br>") + "</div>" +
          '<div class="df-muted" style="margin-top:4px">' + T("Các domain ở những tài khoản này vẫn 301 được bằng Redirect Rules hoặc Page Rules.") + "</div></details>";
      } else if (accs.length && !okAccs.length) {
        detail = '<div class="df-muted" style="margin-top:4px;font-size:.78rem">' + T("Bulk chưa dùng được — không bắt buộc, Redirect Rules / Page Rules vẫn 301 bình thường.") + "</div>";
      }
      box.innerHTML = '<div style="margin-top:4px">' + b(P.rules, "Redirect Rules") + b(P.pageRules, "Page Rules") + bulk + "</div>" + detail;
    }
    $("#df-csave").onclick = function (e) {
      busy(e.currentTarget, async function () {
        var id = $("#df-cid").value, b = { name: $("#df-cname").value, token: $("#df-ctok").value, note: $("#df-cnote").value };
        var r = id ? await api("PUT", "/connections/" + encodeURIComponent(id), b) : await api("POST", "/connections", b);
        toast(T("Đã lưu") + " · " + (r.connection.zoneCount || 0) + " " + T("Tên miền").toLowerCase());
        await tabConn(body);
        if (r.connection.permissions) showPerm(r.connection);
      });
    };
    $("#df-ccancel").onclick = resetForm;
    $$(".df-gl", body).forEach(function (a) { a.onclick = function (e) { e.preventDefault(); openGuide(a.getAttribute("data-gs")); }; });
    $$("[data-test]", body).forEach(function (b) {
      b.onclick = function () {
        busy(b, async function () {
          try { var r = await api("POST", "/connections/" + encodeURIComponent(b.getAttribute("data-test")) + "/test"); toast(T("Token hoạt động")); showPerm(r.connection); }
          catch (e) { toast(e.message); await tabConn(body); }
        });
      };
    });
    $$("[data-main]", body).forEach(function (b) {
      b.onclick = function () { busy(b, async function () { try { await api("POST", "/connections/" + encodeURIComponent(b.getAttribute("data-main")) + "/main"); toast(T("Đã đặt làm kết nối chính")); } catch (e) { toast(e.message); } await tabConn(body); }); };
    });
    $$("[data-edit]", body).forEach(function (b) {
      b.onclick = function () {
        var c = list.find(function (x) { return x.id === b.getAttribute("data-edit"); });
        $("#df-cid").value = c.id; $("#df-cname").value = c.name; $("#df-cnote").value = c.note || ""; $("#df-ctok").value = "";
        $("#df-ftitle").textContent = T("Đổi token") + ": " + c.name; $("#df-ccancel").hidden = false; $("#df-ctok").focus();
      };
    });
    $$("[data-del]", body).forEach(function (b) {
      b.onclick = async function () {
        if (!(await confirmBox("<p style=\"margin:0\">" + T("Gỡ kết nối này? Domain trên Cloudflare không bị ảnh hưởng, các chuyển hướng đã tạo vẫn chạy — chỉ là Raccoon không quản lý được nữa.") + "</p>", T("Gỡ"), true))) return;
        busy(b, async function () { await api("DELETE", "/connections/" + encodeURIComponent(b.getAttribute("data-del"))); toast(T("Đã gỡ")); await tabConn(body); });
      };
    });
  }

  /* ================= Tab: Nhật ký ================= */
  async function tabLog(body) {
    var log = (await api("GET", "/log")).log;
    body.innerHTML = '<div class="panel"><div class="pbody" style="padding:0"><div class="tbl-wrap df-tbl" style="border:0;border-radius:0"><table><thead><tr><th>' + T("Thời gian") + "</th><th>" + T("Thao tác") + "</th><th>" + T("Chi tiết") + "</th></tr></thead><tbody>" +
      (log.length ? log.map(function (l) {
        var a = ACTIONS[l.action];
        return '<tr><td class="df-muted" style="white-space:nowrap">' + fmtTime(l.created_at) + "</td><td>" + esc(a ? (LANG() === "en" ? a[1] : a[0]) : l.action) + '</td><td class="df-mono" style="max-width:560px">' + esc(l.detail || "") + "</td></tr>";
      }).join("") : '<tr><td colspan="3" class="df-muted" style="text-align:center;padding:24px">—</td></tr>') + "</tbody></table></div></div></div>";
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();
