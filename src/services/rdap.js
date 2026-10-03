const { fetchWithTimeout } = require("../util");

// Tra RDAP (WHOIS hiện đại) qua rdap.org — tự điều hướng tới RDAP có thẩm quyền.
// Trả đầy đủ: registrar, ngày tạo/cập nhật/hết hạn, tuổi, abuse email/phone,
// name servers, trạng thái, chủ thể đăng ký (nếu công khai).
async function lookupRdap(domain) {
  const out = {
    domain: domain,
    handle: null,
    registrar: null,
    registrarIana: null,
    createdAt: null, updatedAt: null, expiresAt: null,
    ageDays: null,
    abuseEmail: null, abusePhone: null,
    registrantOrg: null, registrantCountry: null,
    nameServers: [],
    status: [],
    dnssec: null,
    source: "rdap.org", ok: false,
  };
  try {
    const res = await fetchWithTimeout(
      "https://rdap.org/domain/" + encodeURIComponent(domain),
      { headers: { accept: "application/rdap+json" }, redirect: "follow" }
    );
    if (!res.ok) { out.error = "rdap_http_" + res.status; return out; }
    const j = await res.json();
    out.ok = true;
    out.handle = j.handle || null;
    out.status = Array.isArray(j.status) ? j.status : [];
    if (j.secureDNS) out.dnssec = !!j.secureDNS.delegationSigned;

    // Name servers
    if (Array.isArray(j.nameservers)) {
      out.nameServers = j.nameservers.map((n) => (n.ldhName || n.unicodeName || "")).filter(Boolean);
    }

    // Các mốc thời gian
    if (Array.isArray(j.events)) {
      const pick = (action) => {
        const e = j.events.find((x) => x.eventAction === action);
        return e && e.eventDate ? e.eventDate : null;
      };
      out.createdAt = pick("registration");
      out.updatedAt = pick("last changed") || pick("last update of RDAP database");
      out.expiresAt = pick("expiration");
      if (out.createdAt) {
        out.ageDays = Math.max(0, Math.floor((Date.now() - new Date(out.createdAt).getTime()) / 86400000));
      }
    }

    // Duyệt entities: registrar, abuse, registrant
    const walk = (entities) => {
      if (!Array.isArray(entities)) return;
      for (const ent of entities) {
        const roles = ent.roles || [];
        if (roles.includes("registrar")) {
          if (!out.registrar) out.registrar = vcardValue(ent.vcardArray, "fn") || vcardValue(ent.vcardArray, "org");
          if (!out.registrarIana && Array.isArray(ent.publicIds)) {
            const iana = ent.publicIds.find((p) => /iana/i.test(p.type || ""));
            if (iana) out.registrarIana = iana.identifier;
          }
        }
        if (roles.includes("abuse")) {
          if (!out.abuseEmail) out.abuseEmail = vcardValue(ent.vcardArray, "email");
          if (!out.abusePhone) out.abusePhone = vcardValue(ent.vcardArray, "tel");
        }
        if (roles.includes("registrant")) {
          if (!out.registrantOrg) out.registrantOrg = vcardValue(ent.vcardArray, "org") || vcardValue(ent.vcardArray, "fn");
          if (!out.registrantCountry) {
            const adr = vcardRaw(ent.vcardArray, "adr");
            if (adr && Array.isArray(adr) && adr.length) out.registrantCountry = adr[adr.length - 1] || null;
          }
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

// Lấy giá trị text từ vcardArray (jCard)
function vcardValue(vcardArray, key) {
  try {
    const props = vcardArray && vcardArray[1];
    if (!Array.isArray(props)) return null;
    const row = props.find((p) => p[0] === key);
    if (!row) return null;
    return Array.isArray(row[3]) ? row[3].filter(Boolean).join(", ") : row[3];
  } catch (e) { return null; }
}
function vcardRaw(vcardArray, key) {
  try {
    const props = vcardArray && vcardArray[1];
    if (!Array.isArray(props)) return null;
    const row = props.find((p) => p[0] === key);
    return row ? row[3] : null;
  } catch (e) { return null; }
}

// Tra RDAP cho ĐỊA CHỈ IP -> email abuse của nhà cung cấp hosting/mạng (để gỡ nội dung).
async function lookupIp(ip) {
  const out = { ip: ip, abuseEmail: null, org: null, name: null, ok: false };
  try {
    const res = await fetchWithTimeout(
      "https://rdap.org/ip/" + encodeURIComponent(ip),
      { headers: { accept: "application/rdap+json" }, redirect: "follow" }
    );
    if (!res.ok) { out.error = "rdap_http_" + res.status; return out; }
    const j = await res.json();
    out.ok = true;
    out.name = j.name || null; // tên netblock (vd "CLOUDFLARENET")
    const walk = (entities) => {
      if (!Array.isArray(entities)) return;
      for (const ent of entities) {
        const roles = ent.roles || [];
        if (roles.includes("abuse") && !out.abuseEmail) out.abuseEmail = vcardValue(ent.vcardArray, "email");
        if ((roles.includes("registrant") || roles.includes("administrative")) && !out.org) {
          out.org = vcardValue(ent.vcardArray, "org") || vcardValue(ent.vcardArray, "fn");
        }
        if (ent.entities) walk(ent.entities);
      }
    };
    walk(j.entities);
    if (!out.org) out.org = j.name || null;
    return out;
  } catch (e) {
    out.error = String(e && e.message || e);
    return out;
  }
}

module.exports = { lookupRdap, lookupIp };
