// Kết nối Cloudflare của từng khách + gộp zone từ mọi kết nối
const store = require("./store");
const cf = require("./cf");
const { DErr, encrypt, decrypt, rid, mapLimit, cached, clearCache } = require("./common");

const MAX_CONN = parseInt(process.env.DEFENSE_MAX_CF_PER_USER || "20", 10);

function pub(c) {
  return { id: c.id, name: c.name, note: c.note, accounts: c.accounts, zoneCount: c.zoneCount, lastOkAt: c.lastOkAt, lastError: c.lastError, createdAt: c.createdAt };
}

async function getOwned(owner, id) {
  const c = await store.getCf(owner, id);
  if (!c) throw new DErr(404, "Không tìm thấy kết nối Cloudflare", "Cloudflare connection not found");
  return c;
}

async function list(owner) {
  return (await store.listCf(owner)).map(pub);
}

async function add(owner, { name, token, note }) {
  token = String(token || "").trim();
  if (!token) throw new DErr(400, "Thiếu API Token", "API token is required");
  const existing = await store.listCf(owner);
  if (existing.length >= MAX_CONN) throw new DErr(400, `Tối đa ${MAX_CONN} kết nối Cloudflare mỗi tài khoản`, `Up to ${MAX_CONN} Cloudflare connections per account`);
  const v = await cf.verifyToken(token);
  // Không thêm trùng: token mới chỉ trỏ vào các tài khoản CF đã có kết nối khác
  const known = new Set(existing.flatMap((c) => (c.accounts || []).map((a) => a.id)));
  if (v.accounts.length && v.accounts.every((a) => known.has(a.id))) {
    // Tài khoản đã có nhưng kết nối cũ có thể chỉ thấy một phần domain → chỉ chặn khi token mới không thấy thêm domain nào
    const [mine, all] = [await cf.listZones(token), (await allZones(owner)).zones];
    const have = new Map(all.map((z) => [z.id, z.connName]));
    if (mine.every((z) => have.has(z.id))) {
      const via = [...new Set(mine.map((z) => have.get(z.id)))].join(", ") || existing.filter((c) => (c.accounts || []).some((a) => v.accounts.some((x) => x.id === a.id))).map((c) => c.name).join(", ");
      throw new DErr(400, "Không cần thêm: " + mine.length + " domain của token này đều đã có trong kết nối " + via + ". Muốn dùng token này thay thì bấm Đổi token ở kết nối đó", "Not needed: all " + mine.length + " domains of this token are already in connection " + via + ". To use this token instead, click Replace token there");
    }
  }
  const c = {
    id: rid("cfc"), owner, name: String(name || "").trim().slice(0, 80) || (v.accounts[0] && v.accounts[0].name) || "Cloudflare",
    tokenEnc: encrypt(token), note: String(note || "").slice(0, 200), accounts: v.accounts, zoneCount: v.zoneCount,
    lastOkAt: new Date().toISOString(), lastError: null,
  };
  await store.saveCf(c);
  clearCache("dz:" + owner); clearCache("ra:" + owner);
  await store.log(owner, "cf.add", c.name + " (" + v.accounts.map((a) => a.name).join(", ") + ")");
  return Object.assign(pub(c), { permissions: await permissions(token, v.accounts) });
}

// Quyền: bulk (theo từng tài khoản CF) + rules/pageRules (thử trên 1 zone mẫu)
async function permissions(token, accounts) {
  const out = { bulk: {}, rules: null, pageRules: null };
  await mapLimit(accounts, 3, async (a) => { out.bulk[a.id] = await cf.checkRedirectPermission(token, a.id); });
  try {
    const z = (await cf.cf(token, "/zones?per_page=1")).result[0];
    if (z) Object.assign(out, await require("./zonerules").checkPermissions(token, z.id));
  } catch { /* bỏ qua */ }
  return out;
}

async function update(owner, id, { name, token, note }) {
  const c = await getOwned(owner, id);
  if (token && String(token).trim()) {
    const v = await cf.verifyToken(String(token).trim());
    c.tokenEnc = encrypt(String(token).trim());
    c.accounts = v.accounts;
    c.zoneCount = v.zoneCount;
    c.lastOkAt = new Date().toISOString();
    c.lastError = null;
  }
  if (name !== undefined && String(name).trim()) c.name = String(name).trim().slice(0, 80);
  if (note !== undefined) c.note = String(note).slice(0, 200);
  await store.saveCf(c);
  clearCache("dz:" + owner); clearCache("ra:" + owner);
  await store.log(owner, "cf.update", c.name + (token ? " (token mới)" : ""));
  return pub(c);
}

async function test(owner, id) {
  const c = await getOwned(owner, id);
  const token = decrypt(c.tokenEnc);
  try {
    const v = await cf.verifyToken(token);
    Object.assign(c, { accounts: v.accounts, zoneCount: v.zoneCount, lastOkAt: new Date().toISOString(), lastError: null });
    await store.saveCf(c);
    return Object.assign(pub(c), { permissions: await permissions(token, v.accounts) });
  } catch (e) {
    c.lastError = e.message;
    await store.saveCf(c);
    throw e;
  }
}

async function remove(owner, id) {
  const c = await getOwned(owner, id);
  await store.deleteCf(owner, id);
  clearCache("dz:" + owner); clearCache("ra:" + owner);
  await store.log(owner, "cf.remove", c.name);
  return true;
}

// Gộp zone của mọi kết nối. Trùng zone (cùng zone id) chỉ giữ 1 — kết nối thêm trước được ưu tiên.
async function allZones(owner, { refresh = false } = {}) {
  if (refresh) { clearCache("dz:" + owner); clearCache("ra:" + owner); }
  const conns = await store.listCf(owner);
  const errors = [];
  const lists = await mapLimit(conns, 3, async (c) => {
    try {
      const zones = await cached(`dz:${owner}:${c.id}`, 600e3, () => cf.listZones(decrypt(c.tokenEnc)));
      if (c.lastError || c.zoneCount !== zones.length) {
        Object.assign(c, { lastError: null, lastOkAt: new Date().toISOString(), zoneCount: zones.length });
        store.saveCf(c).catch(() => {});
      }
      return zones.map((z) => Object.assign({}, z, { connId: c.id, connName: c.name }));
    } catch (e) {
      c.lastError = e.message;
      store.saveCf(c).catch(() => {});
      errors.push({ connId: c.id, connName: c.name, error: e.message });
      return [];
    }
  });
  const seen = new Set();
  const zones = [];
  for (const z of lists.flat()) {
    if (seen.has(z.id)) continue;
    seen.add(z.id);
    zones.push(z);
  }
  zones.sort((a, b) => a.name.localeCompare(b.name));
  return { zones, errors };
}

// Token của một kết nối — luôn kiểm tra kết nối thuộc đúng owner
async function tokenFor(owner, connId) {
  return decrypt((await getOwned(owner, connId)).tokenEnc);
}

const rank = (z) => (z.status === "active" ? 0 : z.status === "pending" ? 1 : 2);
function zoneForHost(zones, host) {
  host = String(host).toLowerCase().replace(/\.$/, "");
  const m = zones.filter((z) => host === z.name || host.endsWith("." + z.name));
  m.sort((a, b) => b.name.length - a.name.length || rank(a) - rank(b));
  return m[0] || null;
}

module.exports = { list, add, update, test, remove, allZones, tokenFor, zoneForHost };
