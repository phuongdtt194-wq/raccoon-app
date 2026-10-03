// Lấy kết quả tìm kiếm TRANG 1 cho một từ khoá.
// Hỗ trợ 2 nguồn hợp lệ (cắm key của bạn), KHÔNG scrape thẳng Google (vi phạm ToS):
//   1) Google Programmable Search / Custom Search JSON API (GOOGLE_CSE_KEY + GOOGLE_CSE_CX)
//   2) SerpAPI (SERPAPI_KEY)
// Trả về: [{ position, title, url, domain }]  (tối đa 10 = trang 1)

const config = require("../config");
const { cleanDomain, fetchWithTimeout } = require("../util");

// Để kết quả SerpAPI GIỐNG như tra trên Google tại nước đó.
const GOOGLE_DOMAIN = {
  vn: "google.com.vn", us: "google.com", th: "google.co.th", sg: "google.com.sg",
  my: "google.com.my", id: "google.co.id", ph: "google.com.ph", kh: "google.com.kh",
  la: "google.la", jp: "google.co.jp", kr: "google.co.kr", tw: "google.com.tw",
  cn: "google.com", in: "google.co.in", au: "google.com.au", gb: "google.co.uk",
  de: "google.de", fr: "google.fr", ru: "google.ru",
};
const LOCATION = {
  vn: "Vietnam", us: "United States", th: "Thailand", sg: "Singapore", my: "Malaysia",
  id: "Indonesia", ph: "Philippines", kh: "Cambodia", la: "Laos", jp: "Japan",
  kr: "South Korea", tw: "Taiwan", in: "India", au: "Australia", gb: "United Kingdom",
  de: "Germany", fr: "France", ru: "Russia",
};

function hostToDomain(url) {
  try { return cleanDomain(new URL(url).hostname); } catch (e) { return ""; }
}

async function viaGoogleCse(keyword, gl, hl) {
  const u = new URL("https://www.googleapis.com/customsearch/v1");
  u.searchParams.set("key", config.googleCseKey);
  u.searchParams.set("cx", config.googleCseCx);
  u.searchParams.set("q", keyword);
  u.searchParams.set("num", "10");
  if (gl) u.searchParams.set("gl", gl); // quốc gia, vd "vn"
  if (hl) u.searchParams.set("hl", hl); // ngôn ngữ, vd "vi"
  const res = await fetchWithTimeout(u.href, { headers: { accept: "application/json" } }, 15000);
  const data = await res.json();
  if (!res.ok) throw new Error((data && data.error && data.error.message) || ("Google CSE HTTP " + res.status));
  const items = data.items || [];
  return items.map((it, i) => ({ position: i + 1, title: it.title || "", url: it.link || "", domain: hostToDomain(it.link || "") }));
}

async function serpApiFetch(keyword, gl, hl, location, device) {
  const u = new URL("https://serpapi.com/search.json");
  u.searchParams.set("engine", "google");
  u.searchParams.set("q", keyword);
  u.searchParams.set("num", "20"); // lấy rộng hơn trang 1 để không sót
  u.searchParams.set("api_key", config.serpapiKey);
  u.searchParams.set("device", device || "mobile"); // VN tra cờ bạc chủ yếu trên MOBILE -> khớp với cái người dùng thấy
  if (gl) {
    u.searchParams.set("gl", gl);
    if (GOOGLE_DOMAIN[gl]) u.searchParams.set("google_domain", GOOGLE_DOMAIN[gl]);
  }
  if (location) u.searchParams.set("location", location); // tra NHƯ ĐANG Ở vị trí này (ưu tiên cấp thành phố)
  if (hl) u.searchParams.set("hl", hl);
  const res = await fetchWithTimeout(u.href, { headers: { accept: "application/json" } }, 20000);
  const data = await res.json();
  return { res, data };
}

async function viaSerpApi(keyword, gl, hl, city, device) {
  // Ưu tiên vị trí cấp THÀNH PHỐ (city) vì Google xếp hạng khác nhau theo thành phố.
  const loc = city || LOCATION[gl] || "";
  let { res, data } = await serpApiFetch(keyword, gl, hl, loc, device);
  // Nếu SerpApi không nhận diện được location (vd tên thành phố lạ), thử lại ở cấp quốc gia.
  if (!res.ok && loc && /location/i.test(String(data && data.error || ""))) {
    ({ res, data } = await serpApiFetch(keyword, gl, hl, LOCATION[gl] || "", device));
  }
  if (!res.ok) throw new Error((data && data.error) || ("SerpAPI HTTP " + res.status));
  // GỘP cả QUẢNG CÁO (ads) + kết quả tự nhiên (organic). Web cờ bạc chủ yếu chạy
  // Google Ads trên đầu trang nên nếu bỏ ads sẽ sót rất nhiều.
  const out = [];
  const seen = new Set();
  const push = (url, title, position, isAd) => {
    const dom = hostToDomain(url || "");
    if (!url) return;
    const k = dom + "|" + (url || "");
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ position: position || 0, title: (isAd ? "[Ads] " : "") + (title || ""), url: url, domain: dom, ad: !!isAd });
  };
  (data.ads || []).forEach((it) => push(it.link, it.title, it.position, true));
  (data.shopping_results || []).forEach((it) => push(it.link, it.title, it.position, true));
  (data.organic_results || []).forEach((it) => push(it.link, it.title, it.position, false));
  return out;
}

function provider() {
  const p = (config.serpProvider || "").toLowerCase();
  if (p === "google" && config.has.googleCse) return "google";
  if (p === "serpapi" && config.serpapiKey) return "serpapi";
  if (config.has.googleCse) return "google";
  if (config.serpapiKey) return "serpapi";
  return null;
}

// gl/hl mặc định hướng Việt Nam
async function searchTop(keyword, opts) {
  opts = opts || {};
  const gl = opts.gl || "vn", hl = opts.hl || "vi", city = opts.city || "", device = opts.device || "mobile";
  const pv = provider();
  if (!pv) throw new Error("Chưa cấu hình nguồn tìm kiếm (GOOGLE_CSE_KEY+GOOGLE_CSE_CX hoặc SERPAPI_KEY)");
  return pv === "google" ? viaGoogleCse(keyword, gl, hl) : viaSerpApi(keyword, gl, hl, city, device);
}

module.exports = { searchTop, provider };
