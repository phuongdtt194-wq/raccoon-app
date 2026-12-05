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
const sitewatch = require("./src/services/sitewatch");

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1); // chạy sau proxy của DigitalOcean -> cookie secure hoạt động
// Riêng tải ảnh bằng chứng cho phép body lớn (ảnh base64); còn lại giữ 256kb.
const jsonSmall = express.json({ limit: "256kb" });
const jsonBig = express.json({ limit: "9mb" });
const jsonHuge = express.json({ limit: "60mb" }); // nhập file chuyển dữ liệu (có thể kèm ảnh bằng chứng)
app.use((req, res, next) => (req.path === "/api/migrate/import" ? jsonHuge : req.path === "/api/evidence/upload" ? jsonBig : jsonSmall)(req, res, next));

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

app.use("/api/recover", require("./src/routes/recover"));
app.use("/api/defense", require("./src/services/auth").middleware, require("./src/routes/defense"));
// Gói & Thanh toán — nạp trong try/catch: nếu module này lỗi thì chỉ tắt riêng nó, đăng nhập và mọi tính năng cũ vẫn chạy.
try {
  const billingRoutes = require("./src/routes/billing");
  app.use("/api/billing-hook", billingRoutes.hooks);
  app.use("/api/billing", require("./src/services/auth").middleware, billingRoutes);
} catch (e) { console.error("  Module thanh toán lỗi, tạm tắt:", e.message); }
// Chuyển dữ liệu tài khoản sang máy chủ khác — chỉ admin (route tự kiểm tra quyền).
try { app.use("/api/migrate", require("./src/routes/migrate")); } catch (e) { console.error("  Module chuyển dữ liệu lỗi, tạm tắt:", e.message); }
app.use("/api", api);

// Ảnh bằng chứng công khai (link gắn vào đơn để bên nhận báo cáo mở xem, không cần đăng nhập).
// id ngẫu nhiên 96-bit nên không đoán được.
const { getImage } = require("./src/services/evidence");
app.get("/e/:id", async (req, res) => {
  try {
    const f = await getImage(req.params.id);
    if (!f) return res.status(404).send("Not found");
    res.set("Content-Type", f.mime);
    res.set("Cache-Control", "public, max-age=31536000, immutable");
    res.set("X-Content-Type-Options", "nosniff");
    res.send(f.data);
  } catch (e) { res.status(500).send("Error"); }
});

// Phục vụ frontend tĩnh (public/index.html gọi vào /api).
// HIDE_INFO_PAGES=1 (bản cài cho khách): ẩn các trang giới thiệu / chính sách (E-E-A-T) của raccoonshield.com
// — trả 404 cho các trang đó và giấu các link dưới menu.
const HIDE_INFO = /^(1|true|yes|on)$/i.test(String(process.env.HIDE_INFO_PAGES || ""));
const INFO_RE = /^\/(?:en\/[a-z-]+\.html|(?:gioi-thieu|phuong-phap|bao-mat|quyen-rieng-tu|dieu-khoan|lien-he)\.html|trang\.css|sitemap\.xml|robots\.txt)$/i;
let indexHidden = null;
function sendIndex(res) {
  if (!HIDE_INFO) return res.sendFile(path.join(__dirname, "public", "index.html"));
  if (!indexHidden) {
    indexHidden = require("fs").readFileSync(path.join(__dirname, "public", "index.html"), "utf8")
      .replace("</head>", "<style>.info-links{display:none!important}</style></head>");
  }
  res.type("html").send(indexHidden);
}
if (HIDE_INFO) {
  app.use((req, res, next) => {
    if (req.path === "/robots.txt") return res.type("text/plain").send("User-agent: *\nDisallow: /\n");
    if (INFO_RE.test(req.path)) return res.status(404).send("Not found");
    if (req.path === "/" || req.path === "/index.html") return sendIndex(res);
    next();
  });
}
app.use(express.static(path.join(__dirname, "public")));
app.get("*", (req, res) => sendIndex(res));

(async function boot() {
  try { await store.load(); } catch (e) { console.error("store.load lỗi:", e.message); }
  try { await authSvc.load(); } catch (e) { console.error("auth.load lỗi:", e.message); }
  try { await sitewatch.load(); } catch (e) { console.error("sitewatch.load lỗi:", e.message); }
  try {
    const pool = require("./src/services/mailpool");
    const boxes = await pool.load();
    if (boxes.length) console.log("  Hộp thư gửi báo cáo: " + boxes.length + " hộp (" + boxes.filter((b) => b.enabled).length + " đang bật).");
  } catch (e) { console.error("mailpool.load lỗi:", e.message); }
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
  // Giám sát website của công ty: luôn chạy (Safe Browsing cần SAFEBROWSING_API_KEY).
  const swMs = sitewatch.startScheduler(config.sitewatchIntervalMin);
  console.log("  Giám sát website: kiểm tra mỗi " + Math.round(swMs / 60000) + " phút" + (config.has.sb ? "." : " (chưa có SAFEBROWSING_API_KEY — chỉ kiểm tra mã độc/truy cập)."));
  require("./src/services/sitewatchbot").setup().then((r) => {
    if (r.reason === "no_token") console.log("  (đặt SITEWATCH_BOT_TOKEN để có bot Telegram riêng cho giám sát website)");
    else console.log(r.ok ? "  Bot giám sát website: webhook " + r.url : "  Bot giám sát website lỗi: " + r.reason);
  }).catch(() => {});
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
