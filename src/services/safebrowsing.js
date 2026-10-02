const config = require("../config");
const { fetchWithTimeout } = require("../util");

// Google Safe Browsing v4 — threatMatches.find
// Docs: https://developers.google.com/safe-browsing/v4/lookup-api
async function sbLookup(url) {
  if (!config.has.sb) return { enabled: false, reason: "Chưa cấu hình SAFEBROWSING_API_KEY" };
  try {
    const body = {
      client: { clientId: "raccoon-brandguard", clientVersion: "1.0.0" },
      threatInfo: {
        threatTypes: ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE", "POTENTIALLY_HARMFUL_APPLICATION"],
        platformTypes: ["ANY_PLATFORM"],
        threatEntryTypes: ["URL"],
        threatEntries: [{ url }],
      },
    };
    const res = await fetchWithTimeout(
      "https://safebrowsing.googleapis.com/v4/threatMatches:find?key=" + encodeURIComponent(config.sbKey),
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }
    );
    if (!res.ok) return { enabled: true, error: "sb_http_" + res.status };
    const j = await res.json();
    const matches = j.matches || [];
    return {
      enabled: true,
      flagged: matches.length > 0,
      threats: matches.map((m) => m.threatType),
    };
  } catch (e) {
    return { enabled: true, error: String(e && e.message || e) };
  }
}

module.exports = { sbLookup };
