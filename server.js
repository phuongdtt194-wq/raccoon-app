const path = require("path");
const express = require("express");
const cors = require("cors");
const rateLimit = require("express-rate-limit");

const config = require("./src/config");
const api = require("./src/routes/api");
const store = require("./src/services/store");
const authSvc = require("./src/services/auth");
const { startScheduler } = require("./src/services/monitor");
const { setWebhook, setCommands } = require("./src/services/telegram");

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1); // chạy sau proxy của DigitalOcean -> cookie secure hoạt động
app.use(express.json({ limit: "256kb" }));

// CORS: giới hạn theo CORS_ORIGINS nếu có, không thì cho tất cả (tiện khi dev).
app.use(cors(config.corsOrigins.length
  ? { origin: config.corsOrigins }
  : {}));

// Giới hạn tần suất gọi API để tránh lạm dụng (và để chính mình không spam dịch vụ ngoài).
app.use("/api", rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Quá nhiều yêu cầu, thử lại sau một phút." },
}));

app.use("/api", api);

// Phục vụ frontend tĩnh (public/index.html gọi vào /api).
app.use(express.static(path.join(__dirname, "public")));
app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

(async function boot() {
  try { await store.load(); } catch (e) { console.error("store.load lỗi:", e.message); }
  try { await authSvc.load(); } catch (e) { console.error("auth.load lỗi:", e.message); }
  app.listen(config.port, () => {
  console.log(`\n  Raccoon chạy tại  http://localhost:${config.port}`);
  console.log("  Tính năng đã bật:", JSON.stringify(config.has));
  console.log(authSvc.authEnabled() ? "  Đăng nhập: BẬT (" + authSvc.listUsers().length + " user)" : "  Đăng nhập: TẮT (đặt SESSION_SECRET + AUTH_USERS để bật)");
  if (!config.has.vt) console.log("  (chưa có VT_API_KEY — trang VirusTotal sẽ báo chưa cấu hình)");
  if (!config.has.smtp) console.log("  (chưa cấu hình SMTP — chưa gửi được email báo cáo)");
  if (config.has.serp) {
    const ms = startScheduler(config.monitorIntervalMin);
    console.log("  Giám sát thương hiệu: quét mỗi " + Math.round(ms / 60000) + " phút.");
  } else {
    console.log("  (chưa cấu hình nguồn tìm kiếm — giám sát thương hiệu chỉ chạy khi bấm 'Quét ngay')");
  }
  // Đăng ký webhook Telegram để nhận lệnh "Duyệt & gửi" từ nút bấm.
  if (config.telegramBotToken && config.publicUrl) {
    const hook = config.publicUrl + "/api/telegram/webhook";
    setCommands().catch(() => {});
    setWebhook(hook, config.telegramWebhookSecret).then((r) => {
      console.log(r && r.ok ? ("  Telegram webhook đã đăng ký: " + hook) : ("  Telegram webhook lỗi: " + (r && r.reason)));
    }).catch(() => {});
  } else if (config.telegramBotToken) {
    console.log("  (đặt PUBLIC_URL để bật nút Duyệt&gửi trên Telegram)");
  }
  console.log("");
  });
})();
