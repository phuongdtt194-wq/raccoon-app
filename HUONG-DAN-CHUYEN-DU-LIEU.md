# Chuyển một tài khoản Raccoon sang DigitalOcean của khách

Giữ nguyên: email + mật khẩu đăng nhập, kết nối Cloudflare kèm token, lệnh điều hướng/canonical đã lưu, kết quả kiểm tra, nhật ký, giám sát website, ảnh bằng chứng, SMTP riêng của tài khoản.

Các rule 301 / canonical **đã nằm sẵn trên Cloudflare của khách** nên vẫn chạy bình thường trong lúc chuyển.

Khách không phải chạy lệnh gì — mọi bước làm trên web.

## Bước 1 — Xuất file (trên raccoonshield.com)

1. Đăng nhập bằng tài khoản quản trị.
2. Mở `https://raccoonshield.com/migrate.html?u=admin@ga888.com`.
3. Đặt **mật khẩu xuất file** (≥ 12 ký tự) → **Tạo file xuất** → tải về file `.json`.

File được mã hoá cả khối bằng mật khẩu đó; máy chủ mới không cần khoá `DEFENSE_ENC_KEY` của raccoonshield.com.

## Bước 2 — Tạo app trên DigitalOcean của khách

1. Khách mời bạn vào team DO của khách (Settings → Team → Invite) — hoặc khách tự đăng nhập trên máy bạn.
2. **Create → Apps → GitHub** → chọn repo `raccoon-app`, nhánh dành cho khách (vd `ga888`), bỏ chọn *Autodeploy* nếu không muốn bản cập nhật tự đẩy sang.
3. **Add Resource → Database** → Dev Database (Postgres). Biến `DATABASE_URL` được gán tự động: `${db.DATABASE_URL}`.
4. Biến môi trường (Environment Variables), đánh dấu *Encrypt*:

| Biến | Giá trị |
|---|---|
| `DATABASE_URL` | `${db.DATABASE_URL}` (tên `db` theo tên database vừa thêm) |
| `SESSION_SECRET` | chuỗi ngẫu nhiên ≥ 32 ký tự (mới, khác raccoonshield.com) |
| `DEFENSE_ENC_KEY` | chuỗi ngẫu nhiên ≥ 32 ký tự (mới, khác raccoonshield.com) |
| `SETUP_CODE` | mã tạm ≥ 8 ký tự, dùng một lần ở bước 3 |
| `PUBLIC_URL` | `https://<domain-của-khách>` |
| `SIGNUP_OPEN` | `false` (máy riêng của khách, không cho người lạ đăng ký) |

Các khoá khác (VirusTotal, Telegram, SMTP chung, cổng thanh toán…) để trống nếu khách không dùng — tính năng tương ứng chỉ báo "chưa cấu hình".

5. **Create App**, đợi deploy xong (~5 phút).
6. Domain riêng: Settings → Domains → Add domain, rồi trỏ CNAME theo DO hướng dẫn.

## Bước 3 — Nhập file (trên app mới)

1. Mở `https://<app-mới>/migrate.html` — trang tự nhận máy mới tinh và hiện ô **Mã cài đặt**.
2. Nhập `SETUP_CODE`, chọn file `.json`, nhập mật khẩu xuất file → **Nhập dữ liệu**.
3. Xong là đăng nhập được ngay bằng **email + mật khẩu cũ** (tài khoản được nhập với quyền admin). Không cần khởi động lại.

Trang nhập chỉ mở không cần đăng nhập khi máy **chưa có tài khoản nào** và đúng `SETUP_CODE`. Sau khi nhập, xoá biến `SETUP_CODE` trong DO cho gọn.

## Bước 4 — Kiểm tra

- Bảo vệ → Kết nối Cloudflare: đủ kết nối, bấm kiểm tra token ✓.
- Điều hướng & Canonical: thấy các rule.
- Giám sát website: đủ domain.

## Bước 5 — Dọn raccoonshield.com (khi khách xác nhận ổn)

Xoá kết nối Cloudflare của khách trên raccoonshield.com. Khuyên khách tạo token Cloudflare mới trên app mới và thu hồi token cũ (Cloudflare → My Profile → API Tokens).

## Cách khác: nhập bằng lệnh

Trên VPS/Docker: `node scripts/import-account.js <file.json>` (cần `DATABASE_URL`, `DEFENSE_ENC_KEY` trong `.env`). Tuỳ chọn `--keep-role`, `--overwrite`.

## Không nằm trong file

Chiến dịch giám sát thương hiệu và nhật ký gửi báo cáo là dữ liệu chung của máy chủ (không tách theo tài khoản).
