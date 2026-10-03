// Lưu trữ chiến dịch giám sát thương hiệu.
// - Nếu có DATABASE_URL (Neon Postgres): lưu BỀN VỮNG trong bảng `campaigns`
//   (không mất khi deploy lại).
// - Nếu không: fallback về file JSON (ephemeral trên DigitalOcean).
// Dữ liệu vẫn được giữ trong bộ nhớ (state) để đọc đồng bộ; mọi thay đổi
// được ghi xuống DB/file qua save() (best-effort, không chặn request).

const fs = require("fs");
const path = require("path");
const config = require("../config");
const db = require("./db");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "..", "data");
const FILE = path.join(DATA_DIR, "campaigns.json");

let state = { campaigns: [] };

function useDb() { return !!config.has.db; }

function ensureDir() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e) {}
}

async function load() {
  if (useDb()) {
    try {
      await db.initCampaigns();
      state.campaigns = await db.allCampaigns();
      console.log("  Chiến dịch: nạp " + state.campaigns.length + " từ Postgres.");
      return state;
    } catch (e) {
      console.error("store.load (Postgres) lỗi:", e.message);
      // rơi xuống đọc file nếu DB lỗi
    }
  }
  try {
    if (fs.existsSync(FILE)) {
      const raw = fs.readFileSync(FILE, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.campaigns)) state = parsed;
    }
  } catch (e) {
    console.error("store.load (file) lỗi:", e.message);
  }
  return state;
}

// Ghi toàn bộ chiến dịch xuống DB (upsert tất cả) hoặc file.
// Không async-await ở nơi gọi: chạy nền, log lỗi nếu có.
function save() {
  if (useDb()) {
    Promise.all(state.campaigns.map((c) => db.upsertCampaign(c)))
      .catch((e) => console.error("store.save (Postgres) lỗi:", e.message));
    return;
  }
  ensureDir();
  try {
    fs.writeFileSync(FILE, JSON.stringify(state, null, 2));
  } catch (e) {
    console.error("store.save (file) lỗi:", e.message);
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
    city: data.city || "",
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
  if (useDb()) db.upsertCampaign(c).catch((e) => console.error("store.add (Postgres) lỗi:", e.message));
  else save();
  return c;
}

function updateCampaign(id, patch) {
  const c = getCampaign(id);
  if (!c) return null;
  ["name", "keywords", "brandTerms", "whitelist", "excludeDomains", "country", "city", "brandMatchOnly", "telegramChatId", "reportTarget", "useAI", "active"].forEach((k) => {
    if (patch[k] !== undefined) c[k] = patch[k];
  });
  if (useDb()) db.upsertCampaign(c).catch((e) => console.error("store.update (Postgres) lỗi:", e.message));
  else save();
  return c;
}

function removeCampaign(id) {
  const n = state.campaigns.length;
  state.campaigns = state.campaigns.filter((c) => c.id !== id);
  const removed = state.campaigns.length !== n;
  if (removed) {
    if (useDb()) db.deleteCampaign(id).catch((e) => console.error("store.remove (Postgres) lỗi:", e.message));
    else save();
  }
  return removed;
}

module.exports = {
  load, save, getCampaigns, getCampaign,
  addCampaign, updateCampaign, removeCampaign,
  FILE,
};
