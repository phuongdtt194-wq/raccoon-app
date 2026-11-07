require("dotenv").config();
// Secret cho webhook Telegram khi chưa đặt biến riêng: sinh cố định từ SESSION_SECRET
// (Telegram gửi kèm header này → server bỏ qua mọi request giả mạo không có nó).
function derivedSecret(label) {
  const s = process.env.SESSION_SECRET || "";
  return s ? require("crypto").createHmac("sha256", s).update(label).digest("hex").slice(0, 48) : "";
}

const config = {
  port: parseInt(process.env.PORT || "8080", 10),
  vtKey: process.env.VT_API_KEY || "",
  sbKey: process.env.SAFEBROWSING_API_KEY || "",
  urlhausKey: process.env.URLHAUS_AUTH_KEY || "",
  urlscanKey: process.env.URLSCAN_API_KEY || "",
  // --- AI soạn đơn (tuỳ chọn) ---
  aiProvider: (process.env.AI_PROVIDER || "").toLowerCase(), // "anthropic" | "openai" | "" (tự chọn theo key có sẵn)
  anthropicKey: process.env.ANTHROPIC_API_KEY || "",
  openaiKey: process.env.OPENAI_API_KEY || "",
  aiModel: process.env.AI_MODEL || "", // để trống = dùng model mặc định rẻ (haiku / gpt-4o-mini)
  // --- Giám sát thương hiệu: nguồn tìm kiếm SERP ---
  serpProvider: (process.env.SERP_PROVIDER || "").toLowerCase(), // "google" | "serpapi" | ""
  googleCseKey: process.env.GOOGLE_CSE_KEY || "",
  googleCseCx: process.env.GOOGLE_CSE_CX || "",
  serpapiKey: process.env.SERPAPI_KEY || "",
  // --- Telegram bot báo động ---
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || "",
  telegramChatId: process.env.TELEGRAM_CHAT_ID || "",
  // URL công khai của app (để đăng ký webhook Telegram), vd https://xxx.ondigitalocean.app
  publicUrl: (process.env.PUBLIC_URL || "").replace(/\/+$/, ""),
  // Chuỗi bí mật để xác thực webhook đến từ Telegram (tự đặt một chuỗi ngẫu nhiên)
  telegramWebhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET || derivedSecret("tg-main"),
  // --- Chu kỳ quét (phút) ---
  monitorIntervalMin: parseInt(process.env.MONITOR_INTERVAL_MIN || "60", 10),
  // --- Giám sát website của công ty (Safe Browsing + mã độc cloaking) ---
  sitewatchIntervalMin: parseInt(process.env.SITEWATCH_INTERVAL_MIN || "60", 10),
  sitewatchChatId: process.env.SITEWATCH_CHAT_ID || "", // trống = dùng TELEGRAM_CHAT_ID; nhiều chat: cách nhau dấu phẩy
  sitewatchBotToken: process.env.SITEWATCH_BOT_TOKEN || "", // bot Telegram riêng cho giám sát website
  sitewatchWebhookSecret: process.env.SITEWATCH_WEBHOOK_SECRET || process.env.TELEGRAM_WEBHOOK_SECRET || derivedSecret("tg-sitewatch"),
  // --- Đăng nhập nhiều người ---
  sessionSecret: process.env.SESSION_SECRET || "",
  authUsers: process.env.AUTH_USERS || "", // user seed (JSON hoặc user|pass|name|email|role)
  databaseUrl: process.env.DATABASE_URL || "", // Postgres (Neon) để lưu tài khoản bền
  // Cho phép tự đăng ký; giới hạn theo tên miền email (phân tách bằng dấu phẩy). Trống = cho mọi email.
  signupOpen: String(process.env.SIGNUP_OPEN || "true") !== "false",
  signupDomains: (process.env.SIGNUP_DOMAINS || "").split(",").map((s) => s.trim().toLowerCase().replace(/^@/, "")).filter(Boolean),
  smtp: {
    host: process.env.SMTP_HOST || "",
    port: parseInt(process.env.SMTP_PORT || "465", 10),
    secure: String(process.env.SMTP_SECURE || "true") === "true",
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.MAIL_FROM || process.env.SMTP_USER || "",
  },
  corsOrigins: (process.env.CORS_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
};

config.has = {
  vt: !!config.vtKey,
  sb: !!config.sbKey,
  urlhaus: !!config.urlhausKey,
  urlscan: !!config.urlscanKey,
  smtp: !!(config.smtp.host && config.smtp.user && config.smtp.pass),
  ai: !!(config.anthropicKey || config.openaiKey),
  googleCse: !!(config.googleCseKey && config.googleCseCx),
  serp: !!((config.googleCseKey && config.googleCseCx) || config.serpapiKey),
  telegram: !!(config.telegramBotToken && config.telegramChatId),
  db: !!config.databaseUrl,
};

module.exports = config;
