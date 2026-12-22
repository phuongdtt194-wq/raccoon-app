// DigitalOcean API v2 — mọi hàm nhận token của khách làm tham số đầu
const { DErr } = require("./common");

const API = "https://api.digitalocean.com/v2";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const WAIT = [2000, 5000, 10000, 20000];

async function call(token, path, { method = "GET", body } = {}) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(API + path, {
        method,
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(30000),
      });
    } catch (e) {
      // Chỉ tự gửi lại lệnh ĐỌC: lệnh tạo / xoá có thể đã được thực hiện dù mất phản hồi
      if (method === "GET" && attempt < WAIT.length) { await sleep(WAIT[attempt]); continue; }
      throw Object.assign(new DErr(502, "Không kết nối được DigitalOcean: " + e.message, "Cannot reach DigitalOcean: " + e.message), { lost: true });
    }
    const data = res.status === 204 ? {} : await res.json().catch(() => ({}));
    if ((res.status === 429 || (res.status >= 500 && method === "GET")) && attempt < WAIT.length) { await sleep(WAIT[attempt]); continue; }
    if (!res.ok) {
      const m = data.message || "HTTP " + res.status;
      const err = res.status === 401
        ? new DErr(400, "Token DigitalOcean không đúng hoặc đã hết hạn — cập nhật ở tab Cài đặt", "DigitalOcean token is invalid or expired — update it in Settings")
        : res.status === 403
          ? new DErr(400, "Token DigitalOcean thiếu quyền cho thao tác này (" + m + ")", "DigitalOcean token lacks permission for this action (" + m + ")")
          : new DErr(res.status >= 500 ? 502 : 400, "DigitalOcean: " + m, "DigitalOcean: " + m);
      err.doStatus = res.status;
      if (res.status >= 500) err.lost = true;
      throw err;
    }
    return data;
  }
}

async function all(token, path, key) {
  const out = [];
  for (let page = 1; page < 50; page++) {
    const d = await call(token, path + (path.includes("?") ? "&" : "?") + "per_page=200&page=" + page);
    out.push(...(d[key] || []));
    if (!(d.links && d.links.pages && d.links.pages.next)) break;
  }
  return out;
}

const publicIp = (d) => (((d.networks && d.networks.v4) || []).find((n) => n.type === "public") || {}).ip_address || null;
function slim(d) {
  const size = d.size || {};
  return {
    id: String(d.id), name: d.name, ip: publicIp(d), status: d.status, tags: d.tags || [],
    region: d.region && d.region.slug, size: d.size_slug || size.slug, vcpus: d.vcpus, memory: d.memory, disk: d.disk,
    price: size.price_monthly == null ? null : Number(size.price_monthly), createdAt: d.created_at,
    vpc: d.vpc_uuid || null, features: d.features || [],
  };
}

const droplets = async (t) => (await all(t, "/droplets", "droplets")).map(slim);
const droplet = async (t, id) => slim((await call(t, "/droplets/" + encodeURIComponent(id))).droplet);
const sshKeys = (t) => all(t, "/account/keys", "ssh_keys");
const reservedIps = async (t) => (await all(t, "/reserved_ips", "reserved_ips")).filter((x) => x.droplet).map((x) => ({ ip: x.ip, dropletId: String(x.droplet.id) }));
const account = async (t) => (await call(t, "/account")).account;
const snapshotDroplet = async (t, id, name) => String((await call(t, "/droplets/" + encodeURIComponent(id) + "/actions", { method: "POST", body: { type: "snapshot", name } })).action.id);
const action = async (t, id) => (await call(t, "/actions/" + encodeURIComponent(id))).action;
const dropletSnapshots = async (t, id) => (await all(t, "/droplets/" + encodeURIComponent(id) + "/snapshots", "snapshots")).map((s) => ({ id: String(s.id), name: s.name, sizeGb: s.size_gigabytes, createdAt: s.created_at }));
const renameImage = (t, id, name) => call(t, "/images/" + encodeURIComponent(id), { method: "PUT", body: { name } });
const deleteSnapshot = (t, id) => call(t, "/snapshots/" + encodeURIComponent(id), { method: "DELETE" });
const addSshKey = async (t, name, pub) => (await call(t, "/account/keys", { method: "POST", body: { name, public_key: pub } })).ssh_key;
const renameDroplet = async (t, id, name) => String((await call(t, "/droplets/" + encodeURIComponent(id) + "/actions", { method: "POST", body: { type: "rename", name } })).action.id);
const sizes = (t) => all(t, "/sizes", "sizes");
const act = async (t, id, body) => String((await call(t, "/droplets/" + encodeURIComponent(id) + "/actions", { method: "POST", body })).action.id);
const createDroplet = async (t, body) => slim((await call(t, "/droplets", { method: "POST", body })).droplet);
const deleteDroplet = (t, id) => call(t, "/droplets/" + encodeURIComponent(id), { method: "DELETE" });

module.exports = { act, sizes, addSshKey, renameDroplet, call, droplets, droplet, sshKeys, reservedIps, account, snapshotDroplet, action, dropletSnapshots, renameImage, deleteSnapshot, createDroplet, deleteDroplet };
