const config = require("../config");
const { fetchWithTimeout } = require("../util");

// VirusTotal API v3 — báo cáo tên miền.
// Docs: https://docs.virustotal.com/reference/domain-info
async function vtDomain(domain) {
  if (!config.has.vt) return { enabled: false, reason: "Chưa cấu hình VT_API_KEY" };
  try {
    const res = await fetchWithTimeout(
      "https://www.virustotal.com/api/v3/domains/" + encodeURIComponent(domain),
      { headers: { "x-apikey": config.vtKey } }
    );
    if (res.status === 404) return { enabled: true, found: false, stats: null, engines: [] };
    if (!res.ok) return { enabled: true, error: "vt_http_" + res.status };
    const j = await res.json();
    const attr = (j.data && j.data.attributes) || {};
    const stats = attr.last_analysis_stats || {};
    const results = attr.last_analysis_results || {};
    const engines = Object.keys(results).map((name) => ({
      name,
      category: results[name].category,   // harmless | malicious | suspicious | undetected | timeout
      result: results[name].result || "clean",
    }));
    const total = engines.length ||
      ((stats.harmless || 0) + (stats.malicious || 0) + (stats.suspicious || 0) + (stats.undetected || 0));
    return {
      enabled: true, found: true,
      stats: {
        malicious: stats.malicious || 0,
        suspicious: stats.suspicious || 0,
        harmless: stats.harmless || 0,
        undetected: stats.undetected || 0,
        total,
      },
      reputation: attr.reputation,
      engines: engines.sort((a, b) => rank(a.category) - rank(b.category)),
    };
  } catch (e) {
    return { enabled: true, error: String(e && e.message || e) };
  }
}

function rank(cat) { return cat === "malicious" ? 0 : cat === "suspicious" ? 1 : 2; }

module.exports = { vtDomain };
