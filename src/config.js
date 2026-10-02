require("dotenv").config();

const config = {
  port: parseInt(process.env.PORT || "8080", 10),
  vtKey: process.env.VT_API_KEY || "",
  sbKey: process.env.SAFEBROWSING_API_KEY || "",
  urlhausKey: process.env.URLHAUS_AUTH_KEY || "",
  urlscanKey: process.env.URLSCAN_API_KEY || "",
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
};

module.exports = config;
