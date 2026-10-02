// Chuẩn hoá & kiểm tra đầu vào, tránh SSRF / input rác.

function cleanDomain(input) {
  if (!input) return "";
  let d = String(input).trim().toLowerCase();
  d = d.replace(/^https?:\/\//, "").replace(/^www\./, "");
  d = d.split("/")[0].split("?")[0].split("#")[0];
  d = d.split(":")[0]; // bỏ port
  return d;
}

const DOMAIN_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i;

function isValidDomain(d) {
  return DOMAIN_RE.test(d);
}

function cleanUrl(input) {
  if (!input) return "";
  let u = String(input).trim();
  if (!/^https?:\/\//i.test(u)) u = "http://" + u;
  try {
    const parsed = new URL(u);
    return parsed.href;
  } catch (e) {
    return "";
  }
}

// fetch có timeout, trả JSON hoặc text
async function fetchWithTimeout(url, opts = {}, ms = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

module.exports = { cleanDomain, isValidDomain, cleanUrl, fetchWithTimeout };
