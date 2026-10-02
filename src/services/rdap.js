const { fetchWithTimeout } = require("../util");

// Tra RDAP (WHOIS hiện đại) qua rdap.org — tự điều hướng tới RDAP có thẩm quyền.
// Trả: registrar, ngày tạo, tuổi (ngày), email abuse, trạng thái.
async function lookupRdap(domain) {
  const out = {
    registrar: null, createdAt: null, ageDays: null,
    abuseEmail: null, status: [], source: "rdap.org", ok: false,
  };
  try {
    const res = await fetchWithTimeout(
      "https://rdap.org/domain/" + encodeURIComponent(domain),
      { headers: { accept: "application/rdap+json" }, redirect: "follow" }
    );
    if (!res.ok) { out.error = "rdap_http_" + res.status; return out; }
    const j = await res.json();
    out.ok = true;
    out.status = Array.isArray(j.status) ? j.status : [];

    // Ngày đăng ký
    if (Array.isArray(j.events)) {
      const reg = j.events.find((e) => e.eventAction === "registration");
      if (reg && reg.eventDate) {
        out.createdAt = reg.eventDate;
        out.ageDays = Math.max(0, Math.floor((Date.now() - new Date(reg.eventDate).getTime()) / 86400000));
      }
    }

    // Duyệt entities tìm registrar + email abuse
    const walk = (entities) => {
      if (!Array.isArray(entities)) return;
      for (const ent of entities) {
        const roles = ent.roles || [];
        const name = vcardValue(ent.vcardArray, "fn");
        if (roles.includes("registrar") && name && !out.registrar) out.registrar = name;
        if (roles.includes("abuse")) {
          const email = vcardValue(ent.vcardArray, "email");
          if (email && !out.abuseEmail) out.abuseEmail = email;
        }
        if (ent.entities) walk(ent.entities);
      }
    };
    walk(j.entities);
    return out;
  } catch (e) {
    out.error = String(e && e.message || e);
    return out;
  }
}

// Lấy giá trị từ vcardArray của RDAP (jCard)
function vcardValue(vcardArray, key) {
  try {
    const props = vcardArray && vcardArray[1];
    if (!Array.isArray(props)) return null;
    const row = props.find((p) => p[0] === key);
    return row ? row[3] : null;
  } catch (e) { return null; }
}

module.exports = { lookupRdap };
