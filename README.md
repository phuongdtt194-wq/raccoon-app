# Raccoon — Brand Protection Console

Tra cứu tên miền giả mạo, chấm điểm rủi ro, soạn & gửi báo cáo abuse / kháng cáo.
Backend Node + Express (API thật) kèm frontend đã nối sẵn.

> Bản này **không** có AdsPower/đa profile, proxy xoay vòng, tự giải captcha hay auto-submit form bằng bot.
> Automation ở đây đi theo cách hợp lệ: gửi email trực tiếp tới abuse@ của registrar/host, và dùng API chính thức có key.
> Các cổng web (Google/Cloudflare/Spamhaus) được mở sẵn để bạn tự submit — đúng chính sách của họ, tránh bị loại đơn/khoá IP.

## Chạy nhanh (local)

```bash
cp .env.example .env     # điền key (có thể để trống, sẽ tự chạy chế độ dữ liệu mẫu)
npm install
npm start                # mở http://localhost:8080
```

Không có key nào thì app vẫn chạy: các trang hiển thị **dữ liệu mẫu** và thanh trạng thái ghi "Dữ liệu mẫu (API offline)".
Điền key tới đâu, tính năng đó chạy thật tới đó (thanh trạng thái sẽ hiện VT/SB/SMTP ✓).

## Lấy API key ở đâu

| Biến môi trường        | Dịch vụ                     | Lấy tại |
|------------------------|-----------------------------|---------|
| `VT_API_KEY`           | VirusTotal API v3           | virustotal.com → My API key |
| `SAFEBROWSING_API_KEY` | Google Safe Browsing v4     | Google Cloud Console → bật Safe Browsing API → tạo API key |
| `URLHAUS_AUTH_KEY`     | URLhaus / abuse.ch          | Tài khoản abuse.ch → Auth-Key |
| `SMTP_*`, `MAIL_FROM`  | Gửi email báo cáo abuse     | SMTP của bạn (Gmail App Password, SendGrid, Amazon SES, SMTP host...) |

RDAP (WHOIS/DNS, tuổi tên miền, email abuse) và tra Spamhaus bằng DNS **không cần key**.

## API

| Method | Endpoint | Mô tả |
|--------|----------|-------|
| GET  | `/api/health` | trạng thái các tính năng |
| GET  | `/api/recon?domain=` | DNS + RDAP + Spamhaus + điểm rủi ro |
| GET  | `/api/virustotal?domain=` | báo cáo VirusTotal |
| GET  | `/api/safebrowsing?url=` | kiểm tra Google Safe Browsing |
| GET  | `/api/spamhaus?domain=` | tra DBL/ZEN |
| GET  | `/api/urlhaus?domain=` | tra URLhaus theo host |
| POST | `/api/urlhaus/report` | gửi 1 URL độc hại vào URLhaus `{url,threat,tags}` |
| POST | `/api/letter/report` | soạn đơn báo cáo `{domain,brand,evidence,receiver}` |
| POST | `/api/letter/appeal` | soạn thư kháng cáo `{domain,target,evidence}` |
| POST | `/api/report/email` | gửi email abuse `{to,subject,body}` |
| POST | `/api/batch` | quét danh sách `{domains:[...]}` (tối đa 25) |

| POST | `/api/report/blast-bulk` | báo cáo nhiều domain một lượt `{domains:[...],brand}` (tối đa 20, chạy song song 3) |
| GET  | `/api/mailboxes` | danh sách hộp thư gửi báo cáo (mật khẩu/proxy được che) |
| POST | `/api/mailboxes` | thêm/cập nhật hộp thư (SMTP + proxy riêng + kênh + quota) |
| DELETE | `/api/mailboxes/:id` | xoá hộp thư |
| POST | `/api/mailboxes/test` | kiểm tra kết nối SMTP qua proxy của hộp |
| POST | `/api/mailboxes/reset-proxy` | bật lại proxy bị tạm khoá sau 3 lần lỗi |

Có rate limit 60 request/phút/IP để tránh lạm dụng và không spam dịch vụ ngoài.

## Hộp thư & Proxy (mail pool)

Mỗi hộp thư gửi báo cáo qua **một proxy riêng**, có quota/ngày và kênh phụ trách riêng.
Cấu hình ngay trong web: menu **Hệ thống → Hộp thư & Proxy** (chỉ admin).

- **Kênh**: `hosting` (abuse desk của nơi host — gỡ nội dung nhanh nhất), `registrar` (khoá/suspend domain), `blocklist` (APWG).
- **Proxy**: hỗ trợ `socks5://`, `socks5h://`, `socks4://`, `http://`, `https://` (HTTP dùng CONNECT). Để trống = đi ra bằng IP máy chủ.
- **Quota**: mặc định 40 thư/ngày/hộp. Hết quota hộp tự nghỉ, hệ thống xoay sang hộp khác cùng kênh.
- **Tự bảo vệ**: sai đăng nhập → hộp bị bỏ qua trong phiên; proxy lỗi 3 lần → tạm khoá, bật lại bằng nút "Bật proxy".
- **Lưu trữ**: Postgres (bảng `mailboxes`) nếu có `DATABASE_URL`, không thì `data/mailboxes.json`.

Gợi ý chia hộp: 3 hộp `hosting` + 2 hộp `registrar`, quota 30–50/ngày/hộp. Không dồn nhiều hộp vào cùng một abuse desk — bị đánh dấu spam là mất kênh.

Nút **"Gửi email tới registrar/host"** ở trang *Gỡ bỏ hàng loạt* giờ đi qua mail pool và gọi `/api/report/blast-bulk`.

Test: `node --test test/mailpool.test.js` (dùng SMTP server giả, không gửi ra ngoài).

## Deploy lên DigitalOcean

**Cách A — App Platform (dễ nhất):**
1. Đẩy code lên GitHub (nhớ `.gitignore` đã bỏ `.env` và `node_modules`).
2. DigitalOcean → Apps → Create App → chọn repo.
3. Run command: `npm start`; HTTP port: `8080`.
4. Thêm các biến môi trường (VT_API_KEY, SMTP_*, ...) trong phần Settings → Environment.

**Cách B — Droplet + Docker:**
```bash
docker build -t raccoon .
docker run -d --env-file .env -p 80:8080 --name raccoon --restart unless-stopped raccoon
```

**Cách C — Droplet thường:**
```bash
# cài Node 18+ rồi:
npm install --omit=dev
cp .env.example .env && nano .env
npm start    # nên chạy qua pm2 hoặc systemd để tự khởi động lại
```

## Lưu ý vận hành

- Tra Spamhaus bằng resolver công cộng lớn có thể bị giới hạn; production nên dùng resolver riêng hoặc Spamhaus DQS.
- Gửi email từ IP/domain mới dễ vào spam — cấu hình SPF/DKIM/DMARC cho domain gửi.
- Gửi báo cáo/kháng cáo với tốc độ hợp lý, mỗi mục tiêu một lần; không gửi trùng lặp.
