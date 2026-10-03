// Lưu trữ chiến dịch giám sát thương hiệu vào file JSON.
// LƯU Ý: trên DigitalOcean App Platform, ổ đĩa là tạm thời (ephemeral) —
// dữ liệu còn trong lúc chạy nhưng sẽ reset mỗi lần deploy lại.
// Muốn giữ vĩnh viễn, gắn Volume hoặc chuyển sang database (xem README).

const fs = require("fs");
const path = require("path");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "..", "data");
const FILE = path.join(DATA_DIR, "campaigns.json");

let state = { campaigns: [] };

function ensureDir() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e) {}
}

function load() {
  try {
    if (fs.existsSync(FILE)) {
      const raw = fs.readFileSync(FILE, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.campaigns)) state = parsed;
    }
  } catch (e) {
    console.error("store.load lỗi:", e.message);
  }
  return state;
}

function save() {
  ensureDir();
  try {
    fs.writeFileSync(FILE, JSON.stringify(state, null, 2));
  } catch (e) {
    console.error("store.save lỗi:", e.message);
  }
}

function getCampaigns() { return state.campaigns; }
function getCampaign(id) { return state.campaigns.find((c) => c.id === id) || null; }

function id() { return "cmp_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function addCampaign(data) {
  const c = {
    id: id(),
    name: data.name || "Chiến dịch",
    keywords: data.keywords || [],
    brandTerms: data.brandTerms || [],
    country: data.country || "vn",
    brandMatchOnly: !!data.brandMatchOnly,
    whitelist: data.whitelist || [],
    excludeDomains: data.excludeDomains || [],
    telegramChatId: data.telegramChatId || "",
    reportTarget: data.reportTarget || "registrar",
    useAI: !!data.useAI,
    active: data.active !== false,
    createdAt: new Date().toISOString(),
    lastRun: null,
    findings: [], // { key, keyword, domain, url, title, position, firstSeen, lastSeen, status, draft }
  };
  state.campaigns.unshift(c);
  save();
  return c;
}

function updateCampaign(id, patch) {
  const c = getCampaign(id);
  if (!c) return null;
  ["name", "keywords", "brandTerms", "whitelist", "excludeDomains", "country", "brandMatchOnly", "telegramChatId", "reportTarget", "useAI", "active"].forEach((k) => {
    if (patch[k] !== undefined) c[k] = patch[k];
  });
  save();
  return c;
}

function removeCampaign(id) {
  const n = state.campaigns.length;
  state.campaigns = state.campaigns.filter((c) => c.id !== id);
  const removed = state.campaigns.length !== n;
  if (removed) save();
  return removed;
}

module.exports = {
  load, save, getCampaigns, getCampaign,
  addCampaign, updateCampaign, removeCampaign,
  FILE,
};
