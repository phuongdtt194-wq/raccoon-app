// Clone & 301: clone droplet WordPress qua snapshot, trỏ DNS, 301 domain cũ, và xoá droplet có kiểm tra an toàn.
// Mỗi bước lưu trạng thái ngay sau khi xong → máy chủ khởi động lại thì chạy tiếp từ bước dở, không tạo trùng máy.
const fs = require("fs");
const path = require("path");
const https = require("https");
const crypto = require("crypto");
const dnsp = require("dns").promises;
const doApi = require("./do");
const sshrun = require("./sshrun");
const cf = require("./cf");
const conns = require("./connections");
const redirects = require("./redirects");
const zr = require("./zonerules");
const store = require("./store");
const db = require("./clonestore");
const { DErr, msg, encrypt, decrypt, rid, mapLimit, cached, clearCache } = require("./common");

const SSH_KEY = "do-admin";
const DEF_EMAIL = "seo@mcwchat.com";
const PLACEHOLDER_IP = "192.0.2.1";
// Trang đỗ tên miền mặc định của nhà đăng ký (Cloudflare tự chép sang khi thêm domain) — coi như domain trống
const PARKED = /^162\.255\.119\.\d+$|(^|\.)(parkingpage\.namecheap\.com|sedoparking\.com|parkingcrew\.net|bodis\.com)\.?$/i;
const MAX_ROWS = 50;
const PARALLEL = 8;
// Thời gian chờ (test ghi đè được)
const W = { poll: 6000, fast: 3000, snap: 40 * 60e3, boot: 10 * 60e3, web: 15 * 60e3, r301: 8 * 60e3, ssh: 3 * 60e3, off: 90e3, resize: 30 * 60e3, back: 10 * 60e3, busy: 10 * 60e3, scanTtl: 120e3 };
const DOMAIN = /^(?=.{4,190}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;
const MODES = ["both", "clone", "redirect", "sub", "wp"];
// Lệnh /wp: droplet mới từ bản WordPress cài sẵn của DigitalOcean
const WP_IMAGE = "wordpress-20-04"; // tên cũ, DigitalOcean vẫn dùng cho bản Ubuntu 24.04 + Caddy
const WP_SIZES = ["s-1vcpu-2gb-amd", "s-2vcpu-4gb-amd", "s-4vcpu-8gb-amd"];
const WP_REGIONS = ["sgp1", "blr1", "syd1", "lon1", "fra1", "nyc3", "sfo3"];
const wpOpt = (info) => Object.assign({ size: WP_SIZES[0], region: WP_REGIONS[0], tag: "" }, info && info.wp);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString();
const dropName = (domain) => "wp-" + domain + "-seo";
const text = (e) => ({ vi: e.vi || e.message, en: e.en || e.message });

// ---------- Cài đặt ----------
async function tokenOf(owner) {
  const c = await db.getCfg(owner);
  if (!c || !c.tokenEnc) throw new DErr(400, "Chưa có token DigitalOcean — thêm ở tab Cài đặt", "No DigitalOcean token yet — add it in Settings");
  return decrypt(c.tokenEnc);
}
async function config(owner) {
  const c = (await db.getCfg(owner)) || {};
  const { ssh, hosts, wp, ...info } = c.info || {}; // private key và dấu vân tay máy không bao giờ gửi ra ngoài
  return { connected: !!c.tokenEnc, email: c.email || DEF_EMAIL, wp: wpOpt(c.info), wpSizes: WP_SIZES, wpRegions: WP_REGIONS, info, sshKey: SSH_KEY, ssh: ssh ? { pub: ssh.pub, at: ssh.at, cmd: sshCmd(ssh.pub) } : null };
}
async function saveConfig(owner, b) {
  const c = (await db.getCfg(owner)) || { info: {} };
  const email = String(b.email || "").trim();
  if (email) {
    if (!EMAIL.test(email)) throw new DErr(400, "Email không hợp lệ", "Invalid email");
    c.email = email;
  }
  if (b.wp) {
    const w = { size: String(b.wp.size), region: String(b.wp.region), tag: String(b.wp.tag || "").trim() };
    if (!WP_SIZES.includes(w.size) || !WP_REGIONS.includes(w.region)) throw new DErr(400, "Loại máy hoặc khu vực không hợp lệ", "Invalid size or region");
    if (!/^[\w:-]{0,60}$/.test(w.tag)) throw new DErr(400, "Tag chỉ gồm chữ không dấu, số, - và _", "Tags may only contain letters, digits, - and _");
    c.info = Object.assign({}, c.info, { wp: w });
  }
  const token = String(b.token || "").trim();
  if (token) {
    const [list, keys] = await Promise.all([doApi.droplets(token), doApi.sshKeys(token)]);
    let acc = null;
    try { acc = await doApi.account(token); } catch (e) { /* token không có quyền đọc tài khoản */ }
    c.tokenEnc = encrypt(token);
    c.info = { ssh: c.info && c.info.ssh, hosts: c.info && c.info.hosts, wp: c.info && c.info.wp, droplets: list.length, limit: acc && acc.droplet_limit, account: acc ? (acc.team && acc.team.name) || acc.email : "", hasKey: keys.some((k) => k.name === SSH_KEY), checkedAt: now() };
    clearCache("dod:" + owner);
  }
  await db.setCfg(owner, c);
  if (token) await store.log(owner, "clone.token", "DigitalOcean" + (c.info.account ? " · " + c.info.account : ""));
  return config(owner);
}
async function removeToken(owner) {
  const c = (await db.getCfg(owner)) || {};
  await db.setCfg(owner, { email: c.email, info: { ssh: c.info && c.info.ssh, hosts: c.info && c.info.hosts, wp: c.info && c.info.wp }, tokenEnc: null });
  clearCache("dod:" + owner);
  await store.log(owner, "clone.token", "removed");
  return config(owner);
}

// ---------- SSH ----------
// DigitalOcean App Platform chặn kết nối đi ra cổng 22, nên mỗi máy chạy thêm một cổng SSH riêng cho Raccoon:
// chỉ nhận đúng key của Raccoon, không nhận mật khẩu, tách hẳn khỏi SSH có sẵn của máy.
const SSH_PORT = 2222;
const PUBKEY = /^ssh-ed25519 [A-Za-z0-9+/=]{60,80} raccoon$/;
function sshCmd(pub) {
  if (!PUBKEY.test(pub)) throw new DErr(500, "SSH key không hợp lệ", "Invalid SSH key");
  const unit = ["[Unit]", "Description=Raccoon SSH", "After=network.target", "[Service]", "ExecStartPre=/bin/mkdir -p /run/sshd",
    "ExecStart=/usr/sbin/sshd -D -p " + SSH_PORT + " -o AuthorizedKeysFile=/root/.ssh/raccoon_keys -o AllowUsers=root -o PermitRootLogin=prohibit-password -o PasswordAuthentication=no -o KbdInteractiveAuthentication=no -o PidFile=none",
    "Restart=on-failure", "[Install]", "WantedBy=multi-user.target"].join("\\n");
  return "mkdir -p -m 700 /root/.ssh; echo '" + pub + "' > /root/.ssh/raccoon_keys; chmod 600 /root/.ssh/raccoon_keys; printf '" + unit + "\\n' > /etc/systemd/system/raccoon-ssh.service; " +
    "systemctl daemon-reload; systemctl enable raccoon-ssh; systemctl restart raccoon-ssh; ufw limit " + SSH_PORT + "/tcp; systemctl is-active raccoon-ssh";
}
async function createSshKey(owner) {
  const c = (await db.getCfg(owner)) || {};
  const token = await tokenOf(owner);
  if (c.info && c.info.ssh) return config(owner); // đã có thì giữ nguyên, tạo lại là mất quyền vào các máy cũ
  const k = sshrun.newKey();
  const r = await doApi.addSshKey(token, "raccoon-" + rid("").slice(-6), k.pub);
  c.info = Object.assign({}, c.info, { ssh: { pub: k.pub, priv: encrypt(k.priv), doId: r.id, at: now() } });
  await db.setCfg(owner, c);
  await store.log(owner, "clone.sshkey", "SSH key: " + r.name);
  return config(owner);
}
async function sshTo(owner, d, script, opt) {
  const c = (await db.getCfg(owner)) || {}, s = c.info && c.info.ssh;
  if (!s) throw new DErr(400, "Raccoon chưa có SSH key — vào Cài đặt bấm Tạo SSH key", "Raccoon has no SSH key yet — create it in Settings");
  const known = (c.info.hosts || {})[d.id];
  const r = await T.ssh({ host: d.ip, port: SSH_PORT, key: decrypt(s.priv), fp: known }, script, opt);
  if (!known && r.fp) {
    const n = (await db.getCfg(owner)) || {}; // đọc lại, nhiều máy có thể ghi cùng lúc
    n.info = Object.assign({}, n.info, { hosts: Object.assign({}, (n.info || {}).hosts, { [d.id]: r.fp }) });
    await db.setCfg(owner, n);
  }
  return r;
}
let RTPL = null;
function renameScript(v) {
  if (![v.old, v.domain].every((x) => DOMAIN.test(x)) || !EMAIL.test(v.email) || !/^[\d.]{7,15}$/.test(v.ip) || !/^[\w-]{0,40}$/.test(v.stamp)) throw new DErr(400, "Domain, email hoặc IP không hợp lệ", "Invalid domain, email or IP");
  if (!RTPL) {
    const rd = (f) => fs.readFileSync(path.join(__dirname, f), "utf8").replace(/\r/g, "");
    const fix = rd("clone-fixup.sh"), a = fix.indexOf('HTTP_NAMES="'), b = fix.indexOf("\nEOF\n", a) + 5;
    RTPL = rd("clone-rename.sh").replace("__CADDY__", () => fix.slice(a, b)); // dùng chung mẫu Caddyfile với luồng clone
  }
  return `OLD="${v.old}"\nDOMAIN="${v.domain}"\nEMAIL="${v.email}"\nWWW="${v.www ? 1 : 0}"\nIP="${v.ip}"\nMODE="${v.mode}"\nSTAMP="${v.stamp}"\n` + RTPL;
}
const SSH_ERR = {
  20: (x) => msg("Máy này không đúng mẫu WordPress + Caddy của DigitalOcean (thiếu " + x + ")", "Not a DigitalOcean WordPress + Caddy server (missing " + x + ")"),
  21: (x) => msg("WordPress trên máy đang chạy tên " + x + ", không phải domain nguồn", "WordPress on the server uses " + x + ", not the source domain"),
  22: (x) => msg("Cấu hình web server mới không hợp lệ, đã trả lại bản cũ: " + x, "New web server config is invalid, restored the old one: " + x),
  23: (x) => msg("Máy này còn chạy domain khác: " + x.trim() + " — dừng lại để không làm sập các web đó", "The server also serves: " + x.trim() + " — stopped so those sites keep working"),
  24: () => msg("Máy đang được đổi tên bởi một lượt khác", "Another rename is running on this server"),
  26: (x) => msg("Không sao lưu được " + x + " nên chưa đổi gì", "Could not back up " + x + ", nothing was changed"),
  27: (x) => msg("Đổi địa chỉ trong database lỗi, đã khôi phục bản sao lưu: " + x, "Database update failed, backup restored: " + x),
  28: () => msg("Không khởi động lại được web server trên máy", "Could not restart the web server"),
};
function sshFail(r) {
  const m = r.out.match(/RCERR:(\d+):(.*)/);
  const t = m && SSH_ERR[m[1]] ? SSH_ERR[m[1]](m[2]) : msg("Lệnh trên máy chủ dừng với mã " + r.code, "Server command exited with code " + r.code);
  return new DErr(400, t.vi, t.en);
}

async function listDroplets(owner, { refresh = false } = {}) {
  const token = await tokenOf(owner);
  if (refresh) clearCache("dod:" + owner);
  return cached("dod:" + owner, 60e3, () => doApi.droplets(token));
}

// ---------- Đọc dữ liệu nhập ----------
const cleanDomain = (s) => String(s || "").trim().toLowerCase().replace(/^https?:\/\//, "").split(/[/?#]/)[0].replace(/\.$/, "");
const bare = (d) => String(d).replace(/^www\./, ""); // chỉ để so trùng — tên thật luôn dùng đúng như người dùng gõ
function parse(input) {
  const mode = MODES.includes(input.mode) ? input.mode : "both";
  const rows = [];
  String(input.text || "").split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) return;
    const p = line.split(/\s*(?:-+>|→|=>|[\t;,–—])\s*|\s+-+\s*|\s*-+\s+|\s+/).filter(Boolean);
    const r = { line: i + 1, src: cleanDomain(p[0]), dst: cleanDomain(p[1]), issues: [], warns: [] };
    if (mode === "wp") {
      r.src = ""; r.dst = cleanDomain(p[0]);
      if (p.length !== 1) r.issues.push(msg("Tạo web mới chỉ cần 1 domain mỗi dòng", "A new site needs exactly 1 domain per line"));
      else if (!DOMAIN.test(r.dst)) r.issues.push(msg("Domain không hợp lệ", "Invalid domain"));
    } else if (p.length !== 2) r.issues.push(msg("Mỗi dòng cần đúng 2 domain: nguồn - đích (có dấu cách hai bên dấu -)", "Each line needs exactly 2 domains: source - target (with spaces around the -)"));
    else {
      if (!DOMAIN.test(r.src)) r.issues.push(msg("Domain nguồn không hợp lệ", "Invalid source domain"));
      if (!DOMAIN.test(r.dst)) r.issues.push(msg("Domain đích không hợp lệ", "Invalid target domain"));
      if (bare(r.src) === bare(r.dst)) r.issues.push(msg("Nguồn và đích giống nhau", "Source equals target"));
    }
    rows.push(r);
  });
  const srcs = new Map(), dsts = new Map();
  for (const r of rows) {
    if (r.issues.length) continue;
    if (mode !== "clone" && mode !== "wp") { const k = bare(r.src); if (srcs.has(k)) r.issues.push(msg("Nguồn trùng với dòng " + srcs.get(k), "Same source as line " + srcs.get(k))); else srcs.set(k, r.line); }
    if (mode !== "redirect") { const k = bare(r.dst); if (dsts.has(k)) r.issues.push(msg("Đích trùng với dòng " + dsts.get(k), "Same target as line " + dsts.get(k))); else dsts.set(k, r.line); }
  }
  const allSrc = new Set(rows.map((r) => bare(r.src)));
  for (const r of rows) if (!r.issues.length && allSrc.has(bare(r.dst))) r.issues.push(msg("Đích đang là nguồn của dòng khác — tách thành 2 lượt", "Target is another line's source — run them separately"));
  return { mode, rows };
}

const POINT = ["A", "AAAA", "CNAME"];
async function zoneOf(owner, host) {
  let z = conns.zoneForHost((await conns.allZones(owner)).zones, host);
  if (!z) z = conns.zoneForHost((await cached("dzr:" + owner, 30e3, () => conns.allZones(owner, { refresh: true }))).zones, host);
  return z;
}
// Chuyển hướng cấp domain đang đặt trên chính domain đích (vd đích từng 301 về nguồn)
const namesFor = (host, zone) => (host === zone.name ? [host, "www." + host] : [host]);
async function redirectsOn(owner, zone, host) {
  const token = await conns.tokenFor(owner, zone.connId);
  const { items } = await zr.listZone(token, zone);
  return items.filter((i) => i.wholeDomain && i.enabled && namesFor(host, zone).includes(i.host)).map((i) => Object.assign(i, { key: zone.connId + ":" + zone.id }));
}

function busyDomains(owner) {
  const s = new Set();
  for (const j of running.values()) if (j.owner === owner) for (const it of j.items) if (it.status === "running" || it.status === "waiting") { if (it.src) s.add(bare(it.src)); if (it.dst) s.add(bare(it.dst)); if (it.dropletId) s.add("#" + it.dropletId); if (it.s && it.s.srcId) s.add("#" + it.s.srcId); }
  return s;
}

// ---------- Xem trước ----------
async function plan(owner, input) {
  input = input || {};
  const { mode, rows } = parse(input);
  if (!rows.length) throw new DErr(400, "Chưa nhập dòng nào", "No lines entered");
  const index = !!input.index && mode !== "wp";
  if (index) await require("./indexer").keyOf(owner); // chưa có API key thì báo ngay, không đợi tới lúc web xong
  if (rows.length > MAX_ROWS) throw new DErr(400, `Tối đa ${MAX_ROWS} dòng mỗi lần`, `Up to ${MAX_ROWS} lines at a time`);
  const sub = mode === "sub", doClone = mode !== "redirect", do301 = mode !== "clone" && mode !== "wp", wp = mode === "wp"; // sub: đi cùng đường kiểm tra với clone nhưng không tạo máy
  const cfg = sub || wp ? await config(owner) : null, rename = sub && input.rename !== false;
  const deleteSource = mode === "both" && !!input.deleteSource;
  let list = [], keyId = null, limit = null, spec = null;
  if (doClone) {
    const token = await tokenOf(owner);
    let keys;
    [list, keys] = await Promise.all([listDroplets(owner, { refresh: true }), doApi.sshKeys(token)]);
    keyId = (keys.find((k) => k.name === SSH_KEY) || {}).id;
    if (!keyId && !sub) throw new DErr(400, `Tài khoản DigitalOcean chưa có SSH key tên “${SSH_KEY}”`, `The DigitalOcean account has no SSH key named “${SSH_KEY}”`);
    if ((sub || wp) && !cfg.ssh) throw new DErr(400, "Raccoon chưa có SSH key — vào Cài đặt bấm Tạo SSH key", "Raccoon has no SSH key yet — create it in Settings");
    if (wp) {
      const z = (await doApi.sizes(token)).find((x) => x.slug === cfg.wp.size);
      if (!z || !z.available || !(z.regions || []).includes(cfg.wp.region)) throw new DErr(400, `DigitalOcean không có loại máy ${cfg.wp.size} ở ${cfg.wp.region} — chọn loại khác ở Tạo web mới › Cài đặt`, `DigitalOcean has no ${cfg.wp.size} in ${cfg.wp.region} — choose another in New site › Settings`);
      spec = { size: z.slug, region: cfg.wp.region, vcpus: z.vcpus, memory: z.memory, disk: z.disk, price: Number(z.price_monthly), tags: cfg.wp.tag ? [cfg.wp.tag] : [], features: ["monitoring"] };
    }
    if (!sub) try { limit = (await doApi.account(token)).droplet_limit || null; } catch (e) { /* bỏ qua */ }
  }
  const busy = busyDomains(owner);
  await mapLimit(rows, 4, async (r) => {
    if (r.issues.length) return;
    try {
      if (busy.has(bare(r.src)) || busy.has(bare(r.dst))) { r.issues.push(msg("Domain này đang nằm trong một lượt khác chưa chạy xong", "This domain is part of another run still in progress")); return; }
      const [zs, zd] = [wp ? null : await zoneOf(owner, r.src), await zoneOf(owner, r.dst)];
      if (zd) { r.zone = zd.name; r.kind = r.dst === zd.name ? "domain" : "sub"; }
      if (doClone) {
        if (zd) r.dns = namesFor(r.dst, zd);
        if (!zd) { r.issues.push(msg("Không tìm thấy zone Cloudflare nào chứa tên đích " + r.dst, "No connected Cloudflare zone contains the target " + r.dst)); }
        else if (zd.status !== "active") r.issues.push(msg(`Domain đích đang “${zd.status}” trên Cloudflare — cần đổi nameserver trước, nếu không máy mới không lấy được SSL`, `Target zone is “${zd.status}” on Cloudflare — switch its nameservers first or SSL cannot be issued`));
        if (wp) { r.newName = dropName(r.dst); r.droplet = Object.assign({ id: null, name: r.newName, ip: null }, spec); }
        // Tìm droplet nguồn theo tên; trùng tên thì chọn máy mà DNS của domain đang trỏ về
        let cand = list.filter((d) => d.name.toLowerCase() === dropName(r.src));
        let srcIps = [];
        if (zs) srcIps = (await cf.listDns(await conns.tokenFor(owner, zs.connId), zs.id)).filter((x) => x.name === r.src && x.type === "A").map((x) => x.content);
        if (cand.length > 1) { const m = cand.filter((d) => srcIps.includes(d.ip)); if (m.length === 1) cand = m; }
        if (wp) { /* không có máy nguồn */ }
        else if (!cand.length) { r.issues.push(msg("Không tìm thấy droplet " + dropName(r.src), "Droplet " + dropName(r.src) + " not found")); r.near = list.filter((d) => d.name.toLowerCase().includes(r.src.split(".")[0])).slice(0, 5).map((d) => d.name); }
        else if (cand.length > 1) r.issues.push(msg("Có " + cand.length + " droplet cùng tên " + dropName(r.src) + " (" + cand.map((d) => d.ip).join(", ") + ") — đổi tên bớt trên DigitalOcean", cand.length + " droplets share the name " + dropName(r.src)));
        else {
          const d = cand[0];
          r.droplet = { id: d.id, name: d.name, ip: d.ip, size: d.size, region: d.region, tags: d.tags, price: d.price, vcpus: d.vcpus, memory: d.memory, disk: d.disk };
          r.newName = dropName(r.dst);
          if (sub && srcIps.length && !srcIps.includes(d.ip) && !srcIps.includes(PLACEHOLDER_IP)) r.issues.push(msg(`DNS của ${r.src} đang trỏ về ${srcIps.join(", ")}, không phải droplet ${d.name} (${d.ip}) — không chắc đúng máy nên không đổi`, `${r.src} points to ${srcIps.join(", ")}, not to droplet ${d.name} (${d.ip}) — not changing it`));
          else if (srcIps.length && !srcIps.includes(d.ip)) r.warns.push(msg(`DNS của ${r.src} đang trỏ về ${srcIps.join(", ")}, không phải droplet này`, `${r.src} DNS points to ${srcIps.join(", ")}, not to this droplet`));
        }
        const same = list.filter((d) => d.name.toLowerCase() === dropName(r.dst));
        if (sub && same.length) r.issues.push(msg("Domain đích đã có droplet riêng: " + dropName(r.dst) + " (" + same.map((d) => d.ip).join(", ") + ")", "The target already has its own droplet: " + dropName(r.dst)));
        else if (wp && same.length) r.issues.push(msg("Domain này đã có droplet " + dropName(r.dst) + " (" + same.map((d) => d.ip).join(", ") + ")", "This domain already has droplet " + dropName(r.dst) + " (" + same.map((d) => d.ip).join(", ") + ")"));
        else if (same.length) r.exists = same.map((d) => d.ip);
        if (!sub && !wp && same.length) r.warns.push(msg(`Đã có droplet ${dropName(r.dst)} (${same.map((d) => d.ip).join(", ")}) — máy cũ được giữ nguyên, bạn tự xoá sau`, `Droplet ${dropName(r.dst)} already exists (${same.map((d) => d.ip).join(", ")}) — it is kept; delete it later yourself`));
        if (zd) {
          const cur = (await cf.listDns(await conns.tokenFor(owner, zd.connId), zd.id)).filter((x) => r.dns.includes(x.name) && POINT.includes(x.type));
          if (sub && r.droplet && cur.length && cur.every((x) => x.type === "A" && x.content === r.droplet.ip)) { /* đã trỏ đúng máy này */ }
          else if (cur.length) r.warns.push(msg("Bản ghi cũ sẽ bị thay: " + cur.map((x) => x.name + " " + x.type + " " + x.content).join(", "), "Existing records will be replaced: " + cur.map((x) => x.name + " " + x.type + " " + x.content).join(", ")));
          const old = await redirectsOn(owner, zd, r.dst);
          if (wp) { // domain đang dùng: trên Telegram không có bước xem trước nên phải dừng
            const used = cur.filter((x) => x.content !== PLACEHOLDER_IP && !PARKED.test(x.content)).map((x) => x.name + " → " + x.content);
            if (old.length) r.live = "đang 301 sang " + old[0].target; else if (used.length) r.live = "đang trỏ DNS: " + used.join(", ");
          }
          if (old.length) r.warns.push(msg("Sẽ gỡ chuyển hướng cũ trên domain đích: " + old.map((i) => i.source + " → " + i.target).join(" · "), "Will remove old redirects on the target: " + old.map((i) => i.source + " → " + i.target).join(" · ")));
        }
      } else if (zd) {
        const back = (await redirectsOn(owner, zd, r.dst));
        if (back.length) r.warns.push(msg(`Domain đích cũng đang chuyển hướng đi nơi khác (→ ${back[0].target})`, `The target itself redirects elsewhere (→ ${back[0].target})`));
      }
      if (do301) {
        if (!zs) r.issues.push(msg("Domain nguồn không có trong kết nối Cloudflare nào", "Source domain is not in any Cloudflare connection"));
        else {
          r.hosts = namesFor(r.src, zs);
          if (r.src !== zs.name && r.src.slice(0, -zs.name.length - 1).includes(".")) r.warns.push(msg("Nguồn là subdomain nhiều cấp — SSL miễn phí của Cloudflare không phủ, https của nguồn có thể báo lỗi thay vì chuyển hướng", "The source is a multi-level subdomain — Cloudflare's free SSL does not cover it, https may fail instead of redirecting"));
        }
      }
      if (sub && !r.issues.length) {
        r.rename = rename;
        const c = await sshTo(owner, r.droplet, renameScript({ old: r.src, domain: r.dst, email: cfg.email, www: r.kind === "domain", ip: r.droplet.ip, mode: "check", stamp: "" }), { timeout: 60e3 });
        if (c.code !== 0) throw sshFail(c);
      }
    } catch (e) { r.issues.push(text(e)); if (e.needKey) r.needKey = true; }
  });
  if (do301) {
    const ok = rows.filter((r) => !r.issues.length);
    if (ok.length) {
      const p = await redirects.plan(owner, ok.map(line301).join("\n"), OPT301);
      for (const x of p.rows) {
        const r = ok.find((o) => o.hosts.includes(x.host));
        if (!r) continue;
        (x.issues || []).forEach((i) => r.issues.push(i));
        (x.warnings || []).filter((w) => /gỡ chuyển hướng cũ|Zone đang/i.test(w.vi)).forEach((w) => r.warns.push(w));
      }
    }
  }
  const valid = rows.filter((r) => !r.issues.length);
  const newDroplets = doClone && !sub ? valid.length : 0;
  const monthly = doClone && !sub ? valid.reduce((s, r) => s + (r.droplet.price || 0), 0) : 0;
  const warnings = [];
  if (limit && list.length + newDroplets > limit) warnings.push(msg(`Tài khoản DigitalOcean giới hạn ${limit} droplet, đang có ${list.length} — tạo thêm ${newDroplets} sẽ vượt`, `DigitalOcean account limit is ${limit} droplets, ${list.length} in use — ${newDroplets} more would exceed it`));
  return { mode, rows, deleteSource, keepSnap: input.keepSnap !== false, newDroplets, monthly, warnings, keyId, spec, index, rename, sshCmd: cfg && cfg.ssh ? sshCmd(cfg.ssh.pub) : undefined };
}
const line301 = (r) => r.hosts.map((h) => h + " -> https://" + r.dst).join("\n");
const OPT301 = { mode: "pagerule", statusCode: 301, keepQuery: true, keepPath: true, includeSubdomains: false, subpaths: false, createDns: false };

async function preview(owner, input) {
  const { keyId, spec, ...p } = await plan(owner, input);
  if (p.index) { // web đích chưa có nên ước tính theo số page của web nguồn
    const ix = require("./indexer"), c = await ix.config(owner);
    p.idx = { balance: c.balance, limit: c.limit, rows: [] };
    await mapLimit(p.rows.filter((r) => !r.issues.length).slice(0, 20), 4, async (r) => { let n = null; try { n = (await ix.pagesOf(p.mode === "redirect" ? r.dst : r.src)).urls.length; } catch (e) { /* nguồn đang 301 hoặc không đọc được */ } p.idx.rows.push({ domain: r.dst, pages: n, tokens: n === null ? null : n * ix.COST }); });
  }
  return p;
}
function checkConfirm(names, typed) {
  const want = names.length === 1 ? names[0] : String(names.length);
  if (String(typed || "").trim() !== want) throw new DErr(400, names.length === 1 ? "Tên droplet gõ lại chưa khớp" : "Số lượng gõ lại chưa khớp", names.length === 1 ? "The typed droplet name does not match" : "The typed count does not match");
}

// ---------- Chạy nền ----------
const running = new Map(); // id → job đang chạy trên máy chủ này
function view(j) {
  return { id: j.id, kind: j.kind, mode: j.mode, opts: j.opts, by: j.by, status: j.status, createdAt: j.createdAt, finishedAt: j.finishedAt || null,
    items: j.items.map((i) => ({ src: i.src, dst: i.dst, name: i.name, ip: i.ip || (i.s && i.s.ip) || null, status: i.status, log: i.log, newName: i.newName, price: i.price, kind: i.kind, zone: i.zone, dns: i.dns, from: i.from, to: i.to, user: i.s && i.s.user })) };
}
function add(job, it, vi, en, lv) { it.log.push({ t: now(), vi, en: en || vi, lv: lv || "" }); return db.saveJob(job); }

async function start(owner, input, by) {
  const p = await plan(owner, input);
  const rows = p.rows.filter((r) => !r.issues.length);
  if (!rows.length) throw new DErr(400, "Không có dòng nào chạy được", "No line can be run");
  if (p.deleteSource) checkConfirm(rows.map((r) => r.droplet.name), input.confirm);
  const job = {
    id: rid("cl"), owner, by, kind: "clone", mode: p.mode, status: "running", createdAt: now(), snaps: {},
    opts: { deleteSource: p.deleteSource, keepSnap: p.keepSnap, rename: p.rename, index: p.index }, keyId: p.keyId, spec: p.spec || undefined,
    items: rows.map((r) => ({ src: r.src, dst: r.dst, status: "waiting", log: [], newName: r.newName, kind: r.kind, zone: r.zone, dns: r.dns, price: r.droplet && r.droplet.price, s: p.mode === "wp" ? { user: "admin-" + crypto.randomBytes(3).toString("hex") } : r.droplet ? { srcId: r.droplet.id, srcName: r.droplet.name, srcIp: r.droplet.ip } : {} })),
  };
  const busy = busyDomains(owner); // giữa lúc xem trước và lúc này có thể đã có lượt khác
  if (job.items.some((i) => busy.has(bare(i.src)) || busy.has(bare(i.dst)))) throw new DErr(409, "Có domain đang nằm trong lượt khác", "A domain is already in another run");
  running.set(job.id, job);
  try { await db.saveJob(job); } catch (e) { running.delete(job.id); throw e; }
  await store.log(owner, "clone.start", by + " · " + p.mode + " · " + rows.slice(0, 30).map((r) => (r.src ? r.src + " → " : "") + r.dst).join("; "));
  launch(job);
  return view(job);
}

function launch(job) {
  running.set(job.id, job);
  const beat = setInterval(() => db.saveJob(job).catch(() => {}), 45e3);
  (async () => {
    const todo = job.items.filter((i) => i.status === "waiting" || i.status === "running");
    await mapLimit(todo, PARALLEL, async (it) => {
      it.status = "running";
      try {
        const warn = job.kind === "delete" ? await runDelete(job, it) : job.kind === "resize" ? await runResize(job, it) : await runClone(job, it);
        it.status = warn ? "warn" : "done";
      } catch (e) {
        it.status = "error";
        const t = text(e);
        await add(job, it, t.vi, t.en, "err").catch(() => {});
      }
      if (job.kind === "clone") await dropTempSnap(job, it).catch((e) => add(job, it, "Chưa xoá được snapshot tạm: " + e.message, "Temporary snapshot not deleted: " + e.message, "warn").catch(() => {}));
    });
    job.status = "done";
    job.finishedAt = now();
    clearCache("dod:" + job.owner);
    await db.saveJob(job);
    await notify(job);
  })().catch((e) => console.error("clone job:", e)).finally(() => { clearInterval(beat); running.delete(job.id); });
}

async function until(ms, fn, fail, every) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw fail;
    await sleep(every || W.poll);
  }
}

// --- Snapshot: các dòng cùng nguồn trong một lượt dùng chung 1 snapshot ---
const snapWait = new Map();
function ensureSnap(job, it, token) {
  const k = job.id + ":" + it.s.srcId;
  if (!snapWait.has(k)) snapWait.set(k, takeSnap(job, it, token).finally(() => snapWait.delete(k)));
  return snapWait.get(k);
}
async function takeSnap(job, it, token) {
  const sid = it.s.srcId;
  const sn = job.snaps[sid] = job.snaps[sid] || { name: "raccoon-clone-" + it.src + "-" + job.id.slice(-6) };
  if (sn.id) return sn;
  await add(job, it, "Đang chụp snapshot " + it.s.srcName, "Taking a snapshot of " + it.s.srcName);
  await snapshotTo(job, token, sid, sn);
  await add(job, it, "Đã chụp snapshot", "Snapshot ready");
  return sn;
}
// Chụp + chờ xong; tìm lại theo tên nên chạy tiếp sau khi bị ngắt không chụp trùng
async function snapshotTo(job, token, dropletId, sn) {
  const find = async () => (await doApi.dropletSnapshots(token, dropletId)).find((x) => x.name === sn.name);
  let f = sn.actionId ? null : await find();
  if (!f && !sn.actionId) {
    sn.actionId = await until(W.busy, async () => {
      try { return await doApi.snapshotDroplet(token, dropletId, sn.name); } catch (e) {
        if (e.doStatus === 422 && /pending|in progress|event/i.test(e.message)) return null; // droplet đang bận việc khác
        throw e;
      }
    }, new DErr(504, "Droplet bận quá lâu, chưa chụp được snapshot", "Droplet busy for too long, snapshot not taken"));
    await db.saveJob(job);
  }
  if (!f) {
    await until(W.snap, async () => {
      const a = await doApi.action(token, sn.actionId);
      if (a.status === "errored") { sn.actionId = null; throw new DErr(502, "DigitalOcean báo chụp snapshot lỗi", "DigitalOcean reported a snapshot error"); }
      return a.status === "completed";
    }, new DErr(504, "Chụp snapshot quá lâu", "Snapshot took too long"));
    f = await until(120e3, find, new DErr(504, "Chụp xong nhưng không thấy snapshot", "Snapshot finished but cannot be found"));
  }
  sn.id = f.id;
  await db.saveJob(job);
}
async function dropTempSnap(job, it) {
  const sn = it.s.srcId && job.snaps[it.s.srcId];
  if (!sn || !sn.id || sn.keep || sn.gone) return;
  if (job.items.some((x) => x !== it && x.s.srcId === it.s.srcId && (x.status === "running" || x.status === "waiting"))) return;
  sn.gone = true;
  try { await doApi.deleteSnapshot(await tokenOf(job.owner), sn.id); } catch (e) { if (e.doStatus !== 404) { sn.gone = false; throw e; } }
  delete job.snaps[it.s.srcId];
  await add(job, it, "Đã xoá snapshot tạm", "Temporary snapshot deleted");
}

let TPL = null;
const NSRE = /^[a-z0-9.-]{4,120}$/;
function userData(domain, email, www, pub, ns) {
  if (!DOMAIN.test(domain) || !EMAIL.test(email)) throw new DErr(400, "Domain hoặc email không hợp lệ", "Invalid domain or email");
  if (!TPL) TPL = fs.readFileSync(path.join(__dirname, "clone-fixup.sh"), "utf8").replace(/\r/g, "");
  return TPL.replace(/__NS__(?=")/, () => (NSRE.test(ns || "") ? ns : "")).replace(/__DOMAIN__(?=")/, () => domain).replace(/__EMAIL__(?=")/, () => email).replace(/__WWW__(?=")/, () => (www ? "1" : "0")).replace(/^__SSH__$/m, () => (pub ? sshCmd(pub) : "# (chưa có SSH key của Raccoon)"));
}

let NTPL = null;
function wpData(domain, email, www, admin, pub, ns) {
  if (!DOMAIN.test(domain) || !EMAIL.test(email) || !/^admin-[0-9a-f]{6}$/.test(admin)) throw new DErr(400, "Domain hoặc email không hợp lệ", "Invalid domain or email");
  if (!NTPL) {
    const rd = (f) => fs.readFileSync(path.join(__dirname, f), "utf8").replace(/\r/g, "");
    const fix = rd("clone-fixup.sh"), a = fix.indexOf('HTTP_NAMES="'), b = fix.indexOf("\nEOF\n", a) + 5, c = fix.indexOf("# 4. "), d = fix.indexOf("# 5. ");
    if (a < 0 || b < a || c < b || d < c) throw new DErr(500, "Mẫu cấu hình máy bị thiếu", "Server template is incomplete");
    NTPL = rd("wp-new.sh").replace("__CADDY__", () => fix.slice(a, b)).replace("__FINISH__", () => fix.slice(c, d)); // dùng chung Caddyfile + chờ DNS + SSH với luồng clone
  }
  return NTPL.replace(/__NS__(?=")/, () => (NSRE.test(ns || "") ? ns : "")).replace(/__DOMAIN__(?=")/, () => domain).replace(/__EMAIL__(?=")/, () => email).replace(/__WWW__(?=")/, () => (www ? "1" : "0")).replace(/__ADMIN__(?=")/, () => admin).replace(/^__SSH__$/m, () => sshCmd(pub));
}
// Đặt mật khẩu admin mới qua SSH và trả về đúng một lần — Raccoon không lưu mật khẩu
async function wpLogin(owner, id, n, by) {
  const j = (running.get(id) && running.get(id).owner === owner && running.get(id)) || await db.getJob(owner, id);
  const it = j && j.mode === "wp" && j.items[Number(n)];
  if (!it) throw new DErr(404, "Không tìm thấy web này", "Site not found");
  if (!it.s.web) throw new DErr(400, "Web chưa cài xong", "The site is not ready yet");
  const cur = (await listDroplets(owner, { refresh: true })).find((d) => d.id === it.s.dropletId);
  if (!cur || cur.ip !== it.s.ip) throw new DErr(404, "Droplet của web này không còn", "This site's droplet no longer exists");
  const pass = await setPass(owner, cur, it.s.user);
  await store.log(owner, "clone.wppass", by + " · " + it.dst + " · " + it.s.user);
  return { url: "https://" + it.dst + "/wp-admin", user: it.s.user, pass };
}
async function setPass(owner, d, user) {
  const pass = crypto.randomBytes(18).toString("base64").replace(/\+/g, "x").replace(/\//g, "z") + "-7Aa";
  const r = await sshTo(owner, d, `printf '%s\\n' '${pass}' | wp --allow-root --path=/var/www/html user update '${user}' --skip-email --prompt=user_pass >/dev/null 2>&1 && wp --allow-root --path=/var/www/html user check-password '${user}' '${pass}'\n`, { timeout: 60e3 });
  if (r.code !== 0) throw new DErr(400, "Không đặt được mật khẩu — tài khoản " + user + " có thể đã bị xoá hoặc đổi tên", "Could not set the password — user " + user + " may have been removed or renamed");
  return pass;
}

async function runClone(job, it) {
  const { owner, mode } = job, s = it.s;
  let warn = false;
  if (mode === "sub") await renameOnDroplet(job, it);
  else if (mode !== "redirect") {
    const token = await tokenOf(owner);
    const zd = await zoneOf(owner, it.dst);
    if (!zd) throw new DErr(400, "Domain đích không còn trong Cloudflare", "Target domain is no longer in Cloudflare");
    if (!s.dropletId) {
      const wp = mode === "wp";
      const src = wp ? job.spec : await doApi.droplet(token, s.srcId);
      const sn = wp ? null : await ensureSnap(job, it, token);
      const mine = async () => (await doApi.droplets(token)).find((d) => d.name === it.newName && d.id !== s.srcId && s.createAt && new Date(d.createdAt).getTime() >= s.createAt - 60e3);
      let d = await mine(); // lệnh tạo đã gửi trước khi bị ngắt?
      if (!d) {
        const cfg = await config(owner);
        const data = wp ? wpData(it.dst, cfg.email, it.dst === zd.name, s.user, (cfg.ssh || {}).pub || "", (zd.nameServers || [])[0]) : userData(it.dst, cfg.email, it.dst === zd.name, (cfg.ssh || {}).pub, (zd.nameServers || [])[0]);
        s.createAt = Date.now();
        await db.saveJob(job);
        const body = {
          name: it.newName, region: src.region, size: src.size, image: wp ? WP_IMAGE : Number(sn.id), ssh_keys: [job.keyId].concat(await raccoonKey(owner)), tags: src.tags,
          user_data: data,
          monitoring: !wp && src.features.includes("monitoring"), ipv6: src.features.includes("ipv6"),
        };
        // Để DigitalOcean cài agent lúc khởi động thì nó chờ Ubuntu tự cập nhật xong (~5 phút) rồi mới tới lượt WordPress → wp-new.sh tự cài sau
        if (wp) body.with_droplet_agent = false;
        if (src.vpc) body.vpc_uuid = src.vpc;
        try { d = await doApi.createDroplet(token, body); } catch (e) {
          if (!e.lost) throw e;
          await sleep(W.poll * 2);
          d = await mine(); // mất phản hồi: kiểm tra xem máy đã được tạo chưa, không tạo lại mù
          if (!d) throw e;
        }
      }
      s.dropletId = d.id;
      await add(job, it, `Đã tạo droplet ${it.newName} (${src.size}, ${src.region}${src.price != null ? ", " + src.price + " USD/tháng" : ""})`, `Droplet ${it.newName} created (${src.size}, ${src.region}${src.price != null ? ", " + src.price + " USD/month" : ""})`);
    }
    // Gỡ chuyển hướng cũ + đọc DNS trong lúc máy đang bật (Cloudflare hay bắt chờ), có IP là ghi được ngay
    const names = namesFor(it.dst, zd);
    const prep = s.dns ? null : (async () => {
      const old = await redirectsOn(owner, zd, it.dst);
      if (old.length) {
        await redirects.remove(owner, old);
        await add(job, it, "Đã gỡ chuyển hướng cũ trên " + it.dst, "Removed old redirects on " + it.dst);
      }
      return cf.listDns(await conns.tokenFor(owner, zd.connId), zd.id);
    })();
    if (prep) prep.catch(() => {});
    if (!s.ip) {
      s.ip = await until(W.boot, async () => (await doApi.droplet(token, s.dropletId)).ip, new DErr(504, "Droplet mới chưa có IP", "New droplet has no IP"), W.fast);
      await add(job, it, "IP mới: " + s.ip, "New IP: " + s.ip);
    }
    if (!s.dns) {
      await pointTo(owner, zd, names, s.ip, await prep);
      s.dns = true;
      await add(job, it, "Đã tạo DNS: A " + names.join(", A ") + " → " + s.ip + " (DNS only)", "DNS set: A " + names.join(", A ") + " → " + s.ip + " (DNS only)");
    }
    if (!s.web) await waitWeb(job, it);
  }
  if (mode !== "clone" && mode !== "wp") {
    const zs = await zoneOf(owner, it.src);
    if (!zs) throw new DErr(400, "Domain nguồn không còn trong Cloudflare", "Source domain is no longer in Cloudflare");
    const hosts = namesFor(it.src, zs);
    if (!s.r301) {
      await set301(owner, { src: it.src, dst: it.dst, hosts });
      s.r301 = true;
      await add(job, it, "Đã đặt 301 " + hosts.join(", ") + " → https://" + it.dst, "301 set: " + hosts.join(", ") + " → https://" + it.dst);
    }
    if (!s.proxy) {
      await proxyOn(owner, zs, hosts);
      s.proxy = true;
      await add(job, it, "Đã bật proxy Cloudflare cho " + it.src, "Cloudflare proxy on for " + it.src);
    }
    if (!s.ok301) {
      let bad = "";
      try {
        await until(W.r301, async () => { bad = ""; for (const h of hosts) { const c = await check301(zs, h, it.dst); if (!c.ok) { bad = h + ": " + c.why; return false; } } return true; }, new Error("timeout"));
        s.ok301 = true;
        await add(job, it, "Đã kiểm tra: 301 chạy đúng", "Verified: 301 works", "ok");
      } catch (e) {
        warn = true;
        await add(job, it, "Đã đặt 301 nhưng kiểm tra chưa đúng (" + (bad || e.message) + ")", "301 is set but the check failed (" + (bad || e.message) + ")", "warn");
      }
    }
    if (job.opts.deleteSource && !s.srcGone) {
      if (!(s.web && s.ok301)) {
        warn = true;
        await add(job, it, "Không xoá droplet nguồn vì 301 chưa được xác nhận", "Source droplet not deleted because the 301 is not confirmed", "warn");
      } else if (await deleteSource(job, it)) warn = true;
    }
  }
  if (mode === "sub" && job.opts.rename && !s.renamed) {
    try {
      const token = await tokenOf(owner);
      const a = await doApi.renameDroplet(token, s.srcId, it.newName);
      await until(120e3, async () => { const x = await doApi.action(token, a); if (x.status === "errored") throw new Error("errored"); return x.status === "completed"; }, new Error("timeout"));
      s.renamed = true;
      clearCache("dod:" + owner);
      await add(job, it, "Đã đổi tên droplet thành " + it.newName, "Droplet renamed to " + it.newName, "ok");
    } catch (e) { warn = true; await add(job, it, "Chưa đổi được tên droplet: " + (e.vi || e.message), "Droplet not renamed: " + (e.en || e.message), "warn"); }
  }
  // Ép index: chỉ domain đích, chỉ khi web đích đã trả 200. Lỗi ở đây không làm hỏng phần đã xong.
  if (job.opts.index && !s.idx && (s.web || mode === "redirect")) {
    try {
      const { p, res } = await require("./indexer").run(owner, [it.dst], job.by, "clone");
      const why = p.blocks[0] || p.rows[0].issues[0], bad = res && res.tasks.find((t) => !t.taskId);
      if (!res) throw new DErr(400, why.vi, why.en);
      if (bad) throw new DErr(400, bad.error.vi, bad.error.en);
      s.idx = { urls: res.urls, tokens: res.tokens };
      await add(job, it, `Đã gửi ép index ${res.urls} page của ${it.dst}, dùng ${res.tokens} token`, `Submitted ${res.urls} pages of ${it.dst} for indexing, ${res.tokens} tokens used`, "ok");
    } catch (e) { warn = true; await add(job, it, "Chưa ép index được " + it.dst + ": " + (e.vi || e.message), "Indexing not submitted for " + it.dst + ": " + (e.en || e.message), "warn"); }
  }
  // Search Console: chỉ xếp hàng rồi chạy nền, tin báo xong (và mật khẩu WordPress) không phải chờ Google
  if (mode !== "redirect" && s.web && !s.gsc) {
    try {
      const gsc = require("./gsc");
      if (await gsc.enabled(owner)) {
        await gsc.enqueue(owner, it.dst, job.by);
        s.gsc = true;
        await add(job, it, "Đang cài Search Console, gửi sitemap và ép index, kết quả báo riêng", "Setting up Search Console, sitemap and indexing, reported separately");
      }
    } catch (e) { warn = true; await add(job, it, "Chưa cài được Search Console: " + (e.vi || e.message), "Search Console not set up: " + (e.en || e.message), "warn"); }
  }
  return warn;
}
async function raccoonKey(owner) {
  const c = await db.getCfg(owner), s = c && c.info && c.info.ssh;
  return s && s.doId ? [s.doId] : [];
}
// Chế độ Subdomain: đổi tên web trên chính droplet đang chạy
async function renameOnDroplet(job, it) {
  const { owner } = job, s = it.s;
  const zd = await zoneOf(owner, it.dst);
  if (!zd) throw new DErr(400, "Domain đích không còn trong Cloudflare", "Target domain is no longer in Cloudflare");
  const d = { id: s.srcId, ip: s.srcIp };
  s.ip = d.ip;
  const names = namesFor(it.dst, zd);
  const script = async (mode) => renameScript({ old: it.src, domain: it.dst, email: (await config(owner)).email, www: names.length > 1, ip: d.ip, mode, stamp: job.id.slice(-6) });
  if (!s.dns) {
    const c = await sshTo(owner, d, await script("check"), { timeout: 60e3 }); // chưa vào được máy thì chưa đụng DNS
    if (c.code !== 0) throw sshFail(c);
    const old = await redirectsOn(owner, zd, it.dst);
    if (old.length) { await redirects.remove(owner, old); await add(job, it, "Đã gỡ chuyển hướng cũ trên " + it.dst, "Removed old redirects on " + it.dst); }
    await pointTo(owner, zd, names, d.ip);
    s.dns = true;
    await add(job, it, "Đã tạo DNS: A " + names.join(", A ") + " → " + d.ip + " (DNS only)", "DNS set: A " + names.join(", A ") + " → " + d.ip + " (DNS only)");
  }
  if (!s.host) {
    const SAY = {
      backup: ["Đã sao lưu database và Caddyfile trong /root", "Database and Caddyfile backed up in /root"],
      caddy: ["Đã cấu hình web server cho " + it.dst, "Web server configured for " + it.dst],
      db: ["Đã đổi địa chỉ trong database sang " + it.dst, "Database addresses switched to " + it.dst],
      restart: ["Đã khởi động lại web server", "Web server restarted"],
    };
    const r = await sshTo(owner, d, await script("run"), { onLine: (l) => { const m = l.match(/^RC:(\w+)/); if (m && SAY[m[1]]) { if (m[1] === "db") s.dbDone = true; add(job, it, SAY[m[1]][0], SAY[m[1]][1]).catch(() => {}); } } });
    if (r.code !== 0) throw sshFail(r);
    s.host = true;
    await db.saveJob(job);
  }
  if (!s.web) await waitWeb(job, it);
}
async function waitWeb(job, it) {
  const s = it.s;
  await add(job, it, "Đang chờ https://" + it.dst + " trả 200", "Waiting for https://" + it.dst + " to return 200");
  let last = "";
  await until(W.web, async () => { const r = await siteUp(it.dst, s.ip); last = r.why; return r.ok; },
    { get vi() { return "Web đích chưa trả 200 sau " + Math.round(W.web / 60e3) + " phút (" + last + ")." + (job.mode === "wp" ? "" : " Chưa đặt 301.") + " Bấm Chạy tiếp để thử lại."; }, get en() { return "Target did not return 200 after " + Math.round(W.web / 60e3) + " minutes (" + last + ")." + (job.mode === "wp" ? "" : " No 301 was set.") + " Use Resume to retry."; } }, W.fast);
  s.web = true;
  await add(job, it, "Web đích đã chạy: https://" + it.dst + " → 200", "Target is live: https://" + it.dst + " → 200", "ok");
}

// 301 dùng chung hàng đợi của "301 hàng loạt" (mỗi tài khoản chỉ chạy 1 lượt cùng lúc)
const q301 = new Map();
function set301(owner, r) {
  const prev = q301.get(owner) || Promise.resolve();
  const p = prev.catch(() => {}).then(() => do301(owner, r));
  q301.set(owner, p);
  return p;
}
async function do301(owner, r) {
  const job = await until(W.busy, async () => { try { return await redirects.startApply(owner, line301(r), OPT301); } catch (e) { if (e.status === 409) return null; throw e; } },
    new DErr(409, "301 hàng loạt đang bận quá lâu", "Bulk 301 has been busy for too long"));
  const j = await until(5 * 60e3, async () => { const x = redirects.getJob(owner, job.id); return x.status === "running" ? null : x; }, new DErr(504, "Đặt 301 quá lâu", "Setting the 301 took too long"));
  const err = j.error || (j.results || []).map((x) => x.error).find(Boolean);
  if (err) throw new DErr(400, "Đặt 301 lỗi: " + err.vi, "301 error: " + err.en);
  if (j.applied.length + j.unchanged < r.hosts.length) {
    const p = await redirects.plan(owner, line301(r), OPT301);
    const i = p.rows.flatMap((x) => x.issues)[0] || msg("không rõ lý do", "unknown reason");
    throw new DErr(400, "Đặt 301 lỗi: " + i.vi, "301 error: " + i.en);
  }
}
// Trỏ đúng các tên này về IP (DNS only): thay A / AAAA / CNAME cũ của chính tên đó, không đụng bản ghi khác
async function pointTo(owner, zone, names, ip, known) {
  let fail = null;
  const token = await conns.tokenFor(owner, zone.connId);
  const recs = known || await cf.listDns(token, zone.id);
  await mapLimit(names, 2, async (name) => {
    try {
    const cur = recs.filter((x) => x.name === name && POINT.includes(x.type));
    const keep = cur.find((x) => x.type === "A");
    for (const x of cur) if (x !== keep) await cf.cf(token, `/zones/${zone.id}/dns_records/${x.id}`, { method: "DELETE" });
    const body = { type: "A", name, content: ip, proxied: false, ttl: 1 };
    if (!keep) await cf.createDns(token, zone.id, body);
    else if (keep.content !== ip || keep.proxied) await cf.cf(token, `/zones/${zone.id}/dns_records/${keep.id}`, { method: "PUT", body });
    } catch (e) { fail = fail || e; }
  });
  if (fail) throw fail;
  await store.log(owner, "dns.bulk", names.length + " bản ghi A → " + ip + ": " + names.join(", "));
}
// Cho lệnh /301: domain gốc thì thêm dòng www, subdomain giữ nguyên; trả về các host cần bật proxy
async function expand301(owner, text) {
  const hosts = [], lines = [];
  for (const line of String(text).split("\n")) {
    lines.push(line);
    const p = line.trim().split(/\s+/);
    const src = String(p[0] || "").toLowerCase().replace(/^https?:\/\//, "").replace(/\/$/, "");
    if (p.length !== 2 || !DOMAIN.test(src)) continue;
    const z = await zoneOf(owner, src);
    if (!z) continue;
    const names = namesFor(src, z);
    hosts.push(...names);
    names.slice(1).forEach((n) => { if (!String(text).toLowerCase().includes(n + " ")) lines.push(n + " " + p[1]); });
  }
  return { text: lines.join("\n"), hosts };
}
async function proxyHosts(owner, hosts) {
  for (const h of hosts) { const z = await zoneOf(owner, h); if (z) await proxyOn(owner, z, [h]); }
}
async function proxyOn(owner, zone, hosts) {
  const token = await conns.tokenFor(owner, zone.connId);
  const recs = await cf.listDns(token, zone.id);
  for (const h of hosts) {
    const cur = recs.filter((x) => x.name === h && POINT.includes(x.type));
    if (!cur.length) await cf.createDns(token, zone.id, { type: "A", name: h, content: PLACEHOLDER_IP, proxied: true, ttl: 1, comment: "Raccoon redirect" });
    for (const x of cur) if (!x.proxied) await cf.cf(token, `/zones/${zone.id}/dns_records/${x.id}`, { method: "PATCH", body: { proxied: true, ttl: 1 } });
  }
}

// ---------- Kiểm tra thật ----------
// Nối thẳng tới đúng IP (không phụ thuộc DNS cache), vẫn kiểm tra chứng chỉ SSL của domain
function probe(host, p, ip) {
  return new Promise((resolve) => {
    const req = https.request({ host: ip, port: 443, servername: host, path: p, method: "GET", agent: false, headers: { Host: host, "User-Agent": "Mozilla/5.0 (Raccoon check)" }, timeout: 15000 }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (c) => { if (body.length < 60000) body += c; else res.destroy(); });
      const end = () => resolve({ status: res.statusCode, location: res.headers.location || "", body });
      res.on("end", end); res.on("close", end); res.on("error", end);
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", (e) => resolve({ status: 0, error: e.code || e.message }));
    req.end();
  });
}
const T = { probe, resolve: resolveNow, ssh: sshrun.run };
async function siteUp(domain, ip) {
  let p = "/";
  for (let i = 0; i < 4; i++) {
    const r = await T.probe(domain, p, ip);
    if (r.status === 200) return /^\/wp-admin\/(install|setup-config)\.php/.test(p) || /WordPress Setup Required/i.test(r.body || "") ? { ok: false, why: "máy chưa cài xong" } : { ok: true };
    if (r.status >= 300 && r.status < 400 && r.location) {
      let u; try { u = new URL(r.location, "https://" + domain + p); } catch (e) { return { ok: false, why: "HTTP " + r.status }; }
      if (u.hostname !== domain) return { ok: false, why: "chuyển sang " + u.hostname };
      p = u.pathname + u.search; continue;
    }
    return { ok: false, why: r.status ? "HTTP " + r.status : r.error };
  }
  return { ok: false, why: "chuyển hướng vòng" };
}
// Hỏi thẳng nameserver của domain để thấy ngay IP proxy mới
async function resolveNow(zone, host) {
  try {
    const ns = (await dnsp.resolve4(zone.nameServers[0]))[0];
    const r = new dnsp.Resolver({ timeout: 4000, tries: 2 });
    r.setServers([ns]);
    return (await r.resolve4(host))[0];
  } catch (e) { return (await dnsp.resolve4(host))[0]; }
}
async function check301(zone, host, dst) {
  let ip;
  try { ip = await T.resolve(zone, host); } catch (e) { return { ok: false, why: e.code || e.message }; }
  const r = await T.probe(host, "/raccoon-check?x=1", ip);
  if (r.status !== 301) return { ok: false, why: r.status ? "HTTP " + r.status : r.error };
  return r.location.replace(/\/+$/, "").startsWith("https://" + dst + "/raccoon-check") ? { ok: true } : { ok: false, why: "→ " + r.location };
}

// ---------- Domain nào còn trỏ về IP ----------
const scans = new Map();
// Bản ghi A của mọi domain Cloudflare (đọc lại sau 2 phút)
function scanA(owner, onStep) {
  const h = scans.get(owner);
  if (h && h.exp > Date.now()) return h.p;
  const p = (async () => {
    const { zones, errors } = await conns.allZones(owner, { refresh: true });
    const failed = errors.map((e) => e.connName + ": " + e.error), recs = [];
    let n = 0;
    await mapLimit(zones, 6, async (z) => {
      try {
        const token = await conns.tokenFor(owner, z.connId);
        for (let page = 1; page < 50; page++) {
          const d = await cf.cf(token, `/zones/${z.id}/dns_records?type=A&per_page=100&page=${page}`);
          d.result.forEach((x) => recs.push({ zone: z, name: x.name, ip: x.content }));
          if (page >= ((d.result_info && d.result_info.total_pages) || 1)) break;
        }
      } catch (e) { failed.push(z.name + ": " + e.message); }
      n++; if (onStep) onStep(n, zones.length);
    });
    return { recs, failed, zones: zones.length };
  })();
  scans.set(owner, { p, exp: Date.now() + W.scanTtl });
  p.catch(() => scans.delete(owner));
  return p;
}
const reEsc = (s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
function covered(name, info, bulk) {
  for (const x of info.rules.rules) {
    if (x.enabled === false || x.action !== "redirect") continue;
    const e = String(x.expression || "").toLowerCase();
    if (/uri|\bnot\b|\bne\b|!=|ip\.|user_agent|cookie|referer/.test(e.replace(/"[^"]*"/g, ""))) continue; // chỉ tính luật áp dụng cho cả domain
    if (e.trim() === "true" || e.includes('"' + name + '"')) return true;
    if ((e.match(/"\*\.([^"]+)"/g) || []).some((w) => name.endsWith("." + w.slice(3, -1)))) return true;
  }
  for (const p of info.pages.rules) {
    if (p.status !== "active" || !(p.actions || []).some((a) => a.id === "forwarding_url")) continue;
    const v = String((((p.targets || [])[0] || {}).constraint || {}).value || "").toLowerCase().replace(/^https?:\/\//, "");
    const i = v.indexOf("/");
    if (i < 0 || v.slice(i) !== "/*") continue;
    if (new RegExp("^" + reEsc(v.slice(0, i)).replace(/\*/g, ".*") + "$").test(name)) return true;
  }
  return bulk.some((b) => { const src = String(b.source_url || "").toLowerCase().replace(/^https?:\/\//, ""); const h = src.split("/")[0]; return src.replace(/\/$/, "") === h && b.subpath_matching && (h === name || (b.include_subdomains && name.endsWith("." + h))); });
}
async function bulkOf(token, accountId) {
  try {
    const out = [];
    for (const l of (await cf.cf(token, `/accounts/${accountId}/rules/lists`)).result.filter((x) => x.kind === "redirect" && x.name === redirects.LIST_NAME)) {
      let cur = "";
      for (let i = 0; i < 50; i++) {
        const d = await cf.cf(token, `/accounts/${accountId}/rules/lists/${l.id}/items?per_page=500${cur ? "&cursor=" + cur : ""}`);
        out.push(...d.result.map((x) => x.redirect));
        cur = d.result_info && d.result_info.cursors && d.result_info.cursors.after;
        if (!cur) break;
      }
    }
    return out;
  } catch (e) { return []; }
}
// ips → { [ip]: [{ name, has301 }] }. Danh sách domain lấy từ lần quét; proxy + luật 301 luôn đọc mới.
async function domainsOn(owner, ips, onStep) {
  const sc = await scanA(owner, onStep);
  const hits = sc.recs.filter((r) => ips.includes(r.ip));
  const zones = [...new Map(hits.map((h) => [h.zone.id, h.zone])).values()];
  const out = {}; ips.forEach((ip) => { out[ip] = []; });
  const failed = sc.failed.slice();
  await mapLimit(zones, 4, async (z) => {
    try {
      const token = await conns.tokenFor(owner, z.connId);
      const [recs, info, bulk] = await Promise.all([cf.listDns(token, z.id), zr.inspect(token, z), z.accountId ? bulkOf(token, z.accountId) : []]);
      for (const r of recs) if (r.type === "A" && ips.includes(r.content)) out[r.content].push({ name: r.name, has301: !!r.proxied && covered(r.name, info, bulk) });
    } catch (e) {
      failed.push(z.name + ": " + e.message);
      hits.filter((h) => h.zone.id === z.id).forEach((h) => out[h.ip].push({ name: h.name, has301: false }));
    }
  });
  return { byIp: out, failed, zones: sc.zones };
}
async function ipsOf(token, list) {
  let res = [];
  try { res = await doApi.reservedIps(token); } catch (e) { /* token không đọc được Reserved IP */ }
  return new Map(list.map((d) => [d.id, [d.ip].concat(res.filter((r) => r.dropletId === d.id).map((r) => r.ip)).filter(Boolean)]));
}

// ---------- Xoá droplet nguồn trong luồng clone ----------
async function deleteSource(job, it) {
  const token = await tokenOf(job.owner), s = it.s;
  const ips = (await ipsOf(token, [{ id: s.srcId, ip: s.srcIp }])).get(s.srcId);
  await add(job, it, "Đang dò domain còn trỏ về " + ips.join(", "), "Looking for domains still pointing to " + ips.join(", "));
  const r = await domainsOn(job.owner, ips);
  const left = ips.flatMap((ip) => r.byIp[ip]).filter((d) => !d.has301).map((d) => d.name);
  if (left.length || r.failed.length) {
    await add(job, it, "Không xoá droplet nguồn " + s.srcName + ": " + (left.length ? "còn domain chưa có 301 trỏ về máy này: " + left.join(", ") : "không đọc được DNS của " + r.failed.length + " domain nên chưa chắc an toàn (" + r.failed.slice(0, 3).join("; ") + ")"),
      "Source droplet " + s.srcName + " not deleted: " + (left.length ? "domains without a 301 still point to it: " + left.join(", ") : "DNS of " + r.failed.length + " domains could not be read (" + r.failed.slice(0, 3).join("; ") + ")"), "warn");
    return true;
  }
  const sn = job.snaps[s.srcId];
  let kept = "";
  if (job.opts.keepSnap) {
    // Snapshot vừa chụp để clone chính là bản sao của máy này → giữ lại làm bản dự phòng
    const b = sn && sn.id ? sn : (s.backup = s.backup || { name: "backup-" + s.srcName + "-" + job.id.slice(-6) });
    if (!b.id) await snapshotTo(job, token, s.srcId, b);
    b.keep = true;
    kept = "backup-" + s.srcName + "-" + now().slice(0, 10);
    try { await doApi.renameImage(token, b.id, kept); } catch (e) { kept = b.name; }
    await add(job, it, "Giữ snapshot " + kept + " làm bản dự phòng", "Keeping snapshot " + kept + " as a backup");
  }
  await destroy(job, it, token, { id: s.srcId, name: s.srcName, ip: s.srcIp }, kept);
  s.srcGone = true;
  await db.saveJob(job);
  return false;
}
async function destroy(job, it, token, d, snap) {
  let gone = false;
  try {
    const cur = await doApi.droplet(token, d.id);
    if (cur.name !== d.name || cur.ip !== d.ip) throw new DErr(409, "Droplet đã đổi tên hoặc IP từ lúc kiểm tra — không xoá", "The droplet's name or IP changed since the check — not deleted");
  } catch (e) { if (e.doStatus === 404) gone = true; else throw e; }
  if (!gone) try { await doApi.deleteDroplet(token, d.id); } catch (e) {
    if (e.doStatus !== 404) {
      if (!e.lost) throw e;
      await sleep(W.poll * 2); // mất phản hồi: xem máy còn không để ghi nhật ký cho đúng
      let still = true;
      try { await doApi.droplet(token, d.id); } catch (x) { if (x.doStatus === 404) still = false; }
      if (still) throw e;
    }
  }
  clearCache("dod:" + job.owner);
  await store.log(job.owner, "droplet.delete", [job.by, d.name, d.ip, now(), snap ? "snapshot: " + snap : "không snapshot"].join(" · "));
  await add(job, it, "Đã xoá droplet " + d.name + " (" + d.ip + ")", "Droplet " + d.name + " (" + d.ip + ") deleted", "ok");
}

// ---------- Xoá droplet từ danh sách ----------
const checks = new Map();
async function startCheck(owner, ids) {
  ids = [...new Set((ids || []).map(String))].slice(0, 100);
  if (!ids.length) throw new DErr(400, "Chưa chọn droplet nào", "No droplet selected");
  const token = await tokenOf(owner);
  const list = (await listDroplets(owner, { refresh: true })).filter((d) => ids.includes(d.id));
  if (list.length !== ids.length) throw new DErr(404, "Có droplet không còn tồn tại — bấm Tải lại", "A selected droplet no longer exists — reload the list");
  const busy = busyDomains(owner);
  const b = list.find((d) => busy.has("#" + d.id) || [...busy].some((x) => dropName(x) === d.name || dropName("www." + x) === d.name));
  if (b) throw new DErr(409, b.name + " đang được dùng trong một lượt clone / xoá khác", b.name + " is in use by another run");
  const c = { id: rid("ck"), owner, status: "running", done: 0, total: 0, at: Date.now() };
  checks.set(c.id, c);
  for (const [k, v] of checks) if (Date.now() - v.at > 3600e3) checks.delete(k);
  (async () => {
    const ips = await ipsOf(token, list);
    const r = await domainsOn(owner, [...new Set([...ips.values()].flat())], (n, t) => { c.done = n; c.total = t; });
    c.droplets = list.map((d) => ({ id: d.id, name: d.name, ip: d.ip, price: d.price, domains: ips.get(d.id).flatMap((ip) => r.byIp[ip]) }));
    c.failed = r.failed; c.zones = r.zones; c.at = Date.now(); c.status = "done";
  })().catch((e) => { c.status = "error"; c.error = text(e); });
  return getCheck(owner, c.id);
}
function getCheck(owner, id) {
  const c = checks.get(String(id));
  if (!c || c.owner !== owner) throw new DErr(404, "Lần kiểm tra đã hết hạn, làm lại", "The check has expired, run it again");
  const { owner: _o, ...v } = c;
  return v;
}
async function startDelete(owner, b, by) {
  const c = getCheck(owner, b.checkId);
  if (c.status !== "done" || Date.now() - c.at > 15 * 60e3) throw new DErr(400, "Cần kiểm tra lại domain trước khi xoá", "Run the domain check again before deleting");
  checkConfirm(c.droplets.map((d) => d.name), b.confirm);
  const risky = c.failed.length || c.droplets.some((d) => d.domains.some((x) => !x.has301));
  if (risky && b.ack !== true) throw new DErr(400, "Cần tick xác nhận đã xem cảnh báo", "Please confirm you have read the warning");
  const busy = busyDomains(owner);
  const used = c.droplets.find((d) => busy.has("#" + d.id));
  if (used) throw new DErr(409, used.name + " đang được dùng trong một lượt khác", used.name + " is in use by another run");
  checks.delete(c.id);
  const job = { id: rid("dl"), owner, by, kind: "delete", status: "running", createdAt: now(), snaps: {}, opts: { snapshot: b.snapshot !== false },
    items: c.droplets.map((d) => ({ name: d.name, ip: d.ip, dropletId: d.id, status: "waiting", log: [], price: d.price, s: {} })) };
  running.set(job.id, job);
  try { await db.saveJob(job); } catch (e) { running.delete(job.id); throw e; }
  launch(job);
  return view(job);
}
async function runDelete(job, it) {
  const token = await tokenOf(job.owner);
  let snap = "";
  if (job.opts.snapshot) {
    const b = it.s.backup = it.s.backup || { name: "backup-" + it.name + "-" + now().slice(0, 10) + "-" + job.id.slice(-4) };
    if (!b.id) {
      await add(job, it, "Đang chụp snapshot dự phòng", "Taking a backup snapshot");
      await snapshotTo(job, token, it.dropletId, b); // lỗi ở đây → dừng, không xoá
      await add(job, it, "Đã có snapshot " + b.name, "Snapshot " + b.name + " ready");
    }
    snap = b.name;
  }
  await destroy(job, it, token, { id: it.dropletId, name: it.name, ip: it.ip }, snap);
  return false;
}

// ---------- Đổi cấu hình droplet (nâng / hạ CPU, RAM) ----------
// Luôn giữ nguyên ổ đĩa (disk: false) nên IP, dữ liệu không đổi và hạ xuống lại được.
const family = (slug) => String(slug).replace(/\d+/g, "#");
const spec = (z) => ({ size: z.slug || z.size, vcpus: z.vcpus, memory: z.memory, price: Number(z.price_monthly != null ? z.price_monthly : z.price) });
const label = (z) => z.vcpus + " vCPU · " + z.memory / 1024 + " GB";
async function sizesFor(owner, d) {
  const token = await tokenOf(owner);
  return (await doApi.sizes(token)).filter((z) => z.slug !== d.size && z.available && (z.regions || []).includes(d.region) && z.disk >= d.disk && family(z.slug) === family(d.size)).map(spec).sort((a, b) => a.price - b.price);
}
const siteOf = (d) => { const m = /^wp-(.+)-seo$/i.exec(d.name); return m && DOMAIN.test(m[1].toLowerCase()) ? m[1].toLowerCase() : ""; };
// Domain để DNS only thì tấn công đi thẳng vào máy, Cloudflare không lọc được
async function exposed(owner, host) {
  try {
    const z = host && await zoneOf(owner, host);
    if (!z) return false;
    const r = (await cf.listDns(await conns.tokenFor(owner, z.connId), z.id)).filter((x) => x.name === host && POINT.includes(x.type));
    return r.length > 0 && r.some((x) => !x.proxied);
  } catch (e) { return false; }
}
async function resizeInfo(owner, id) {
  const d = (await listDroplets(owner, { refresh: true })).find((x) => x.id === String(id));
  if (!d) throw new DErr(404, "Droplet không còn tồn tại — bấm Tải lại", "The droplet no longer exists — reload the list");
  const site = siteOf(d);
  return { droplet: d, now: spec(d), site, sizes: await sizesFor(owner, d), dnsOnly: await exposed(owner, site) };
}
// Tìm máy theo domain: đúng tên wp-<domain>-seo trước, không có thì theo IP mà DNS của domain đang trỏ về
async function dropletOf(owner, host) {
  if (!DOMAIN.test(host)) throw new DErr(400, "Domain không hợp lệ", "Invalid domain");
  const list = await listDroplets(owner, { refresh: true });
  let c = list.filter((d) => d.name.toLowerCase() === dropName(host));
  if (c.length !== 1) {
    const z = await zoneOf(owner, host);
    const ips = z ? (await cf.listDns(await conns.tokenFor(owner, z.connId), z.id)).filter((x) => x.name === host && x.type === "A").map((x) => x.content) : [];
    c = (c.length ? c : list).filter((d) => ips.includes(d.ip));
  }
  if (c.length !== 1) throw new DErr(404, "Không tìm thấy máy nào đang chạy " + host, "No server found for " + host);
  return c[0];
}
// want: "up" | "down" | "4-8" (vCPU-GB)
async function pickSize(owner, d, want) {
  const all = await sizesFor(owner, d);
  if (/^\d+-\d+$/.test(want)) {
    const [v, g] = want.split("-").map(Number), z = all.find((x) => x.vcpus === v && x.memory === g * 1024);
    if (z) return z;
    if (d.vcpus === v && d.memory === g * 1024) throw new DErr(400, "Máy đang đúng cấu hình " + want + " rồi", "The server already has that size");
    throw new DErr(400, "Không có cấu hình " + want + " cho máy này. Chọn được: " + (all.map((x) => x.vcpus + "-" + x.memory / 1024).join(", ") || "không có"), "Size " + want + " is not available. Options: " + all.map((x) => x.vcpus + "-" + x.memory / 1024).join(", "));
  }
  const up = want === "up", l = up ? all : all.slice().reverse(), f = (a, b) => (up ? a > b : a < b);
  const z = l.find((x) => f(x.vcpus, d.vcpus) && f(x.memory, d.memory)) || l.find((x) => f(x.vcpus, d.vcpus) && f(x.price, d.price));
  if (!z) throw new DErr(400, up ? "Máy đã ở cấu hình cao nhất của dòng này" : "Không hạ thấp hơn được nữa (ổ đĩa đang dùng lớn hơn các gói nhỏ hơn)", up ? "The server is already at the largest size" : "Cannot go smaller (the disk is larger than smaller plans)");
  return z;
}
async function startResize(owner, reqs, by) {
  const seen = new Set(), items = [];
  for (const q of (reqs || []).slice(0, 20)) {
    const d = (await listDroplets(owner)).find((x) => x.id === String(q.id));
    if (!d) throw new DErr(404, "Droplet không còn tồn tại — bấm Tải lại", "The droplet no longer exists — reload the list");
    const z = (await sizesFor(owner, d)).find((x) => x.size === q.size);
    if (!z) throw new DErr(400, "Cấu hình này không dùng được cho máy " + d.name, "This size cannot be used for " + d.name);
    if (seen.has(d.id)) continue;
    seen.add(d.id);
    items.push({ name: d.name, ip: d.ip, dropletId: d.id, dst: siteOf(d) || undefined, from: spec(d), to: z, status: "waiting", log: [], s: {} });
  }
  if (!items.length) throw new DErr(400, "Chưa chọn máy nào", "No server selected");
  const busy = busyDomains(owner), b = items.find((i) => busy.has("#" + i.dropletId) || (i.dst && busy.has(bare(i.dst))));
  if (b) throw new DErr(409, b.name + " đang được dùng trong một lượt khác", b.name + " is in use by another run");
  const job = { id: rid("rs"), owner, by, kind: "resize", status: "running", createdAt: now(), snaps: {}, opts: {}, items };
  running.set(job.id, job);
  try { await db.saveJob(job); } catch (e) { running.delete(job.id); throw e; }
  await store.log(owner, "droplet.resize", by + " · " + items.map((i) => i.name + ": " + i.from.size + " → " + i.to.size).join("; "));
  launch(job);
  return view(job);
}
// Gửi một lệnh tới droplet và chờ xong. ok(droplet) = đã đạt trạng thái cần → không gửi lại (chạy tiếp sau khi bị ngắt / mất phản hồi)
async function doAct(token, id, body, ms, ok) {
  if (ok(await doApi.droplet(token, id))) return;
  const a = await until(W.busy, async () => {
    try { return await doApi.act(token, id, body); } catch (e) {
      if (ok(await doApi.droplet(token, id))) return "ok";
      if (e.lost || (e.doStatus === 422 && /pending|in progress|event/i.test(e.message))) return null; // máy đang bận lệnh trước
      throw e;
    }
  }, new DErr(504, "Droplet bận quá lâu", "Droplet busy for too long"));
  if (a === "ok") return;
  await until(ms, async () => {
    const x = await doApi.action(token, a);
    if (x.status === "errored") throw new DErr(502, "DigitalOcean báo lỗi khi " + ({ resize: "đổi cấu hình", power_on: "bật máy" }[body.type] || "tắt máy"), "DigitalOcean reported an error during " + body.type);
    return x.status === "completed";
  }, new DErr(504, "DigitalOcean xử lý quá lâu (" + body.type + ")", "DigitalOcean took too long (" + body.type + ")"));
  await until(60e3, async () => ok(await doApi.droplet(token, id)), new DErr(504, "Máy chưa đạt trạng thái mong đợi sau lệnh " + body.type, "Unexpected server state after " + body.type));
}
async function runResize(job, it) {
  const token = await tokenOf(job.owner), id = it.dropletId, s = it.s;
  const isOff = (d) => d.status === "off", isOn = (d) => d.status === "active", isNew = (d) => d.size === it.to.size;
  const cur = await doApi.droplet(token, id);
  if (cur.name !== it.name || cur.ip !== it.ip) throw new DErr(409, "Droplet đã đổi tên hoặc IP từ lúc bắt đầu — không đổi cấu hình", "The droplet's name or IP changed — not resized");
  if (!s.offAt) { s.offAt = now(); await db.saveJob(job); }
  try {
    if (!isNew(cur)) {
      if (!isOff(cur)) {
        await add(job, it, "Đang tắt máy, web tạm ngừng từ lúc này", "Shutting down, the site is offline from now");
        try { await doAct(token, id, { type: "shutdown" }, W.off, isOff); } catch (e) { await doAct(token, id, { type: "power_off" }, W.back, isOff); } // máy đang quá tải có thể không tự tắt được
      }
      await add(job, it, "Đang đổi cấu hình: " + label(it.from) + " → " + label(it.to), "Resizing: " + label(it.from) + " → " + label(it.to));
      await doAct(token, id, { type: "resize", size: it.to.size, disk: false }, W.resize, isNew);
    }
    s.resized = true;
    await doAct(token, id, { type: "power_on" }, W.back, isOn);
  } catch (e) {
    // Không bao giờ để máy nằm tắt: lỗi ở đâu cũng bật lại
    try { await doAct(token, id, { type: "power_on" }, W.back, isOn); s.on = true; await add(job, it, "Đã bật lại máy", "Server powered back on"); } catch (x) { await add(job, it, "CHƯA bật lại được máy: " + (x.vi || x.message), "Server NOT powered back on: " + (x.en || x.message), "warn"); }
    throw e;
  }
  s.on = true;
  clearCache("dod:" + job.owner);
  const secs = () => Math.max(1, Math.round((Date.now() - new Date(s.offAt)) / 1000));
  await add(job, it, "Máy đã chạy lại với " + label(it.to) + ", " + it.to.price + " USD/tháng", "Server is back with " + label(it.to) + ", " + it.to.price + " USD/month", "ok");
  if (!it.dst) return false;
  let last = "";
  try {
    await until(W.back, async () => { const r = await siteUp(it.dst, it.ip); last = r.why; return r.ok || /^chuyển sang/.test(last || ""); }, new Error("timeout"));
    await add(job, it, "Web " + it.dst + " đã mở lại, ngừng khoảng " + secs() + " giây", it.dst + " is back, offline for about " + secs() + " seconds", "ok");
    return false;
  } catch (e) { await add(job, it, "Đã đổi cấu hình nhưng web " + it.dst + " chưa mở được (" + last + ")", "Resized, but " + it.dst + " does not respond yet (" + last + ")", "warn"); return true; }
}

// ---------- Danh sách lượt chạy ----------
async function jobs(owner) { return (await db.listJobs(owner, 20)).map((j) => view(running.get(j.id) || j)); }
async function getJob(owner, id) {
  const j = (running.get(id) && running.get(id).owner === owner && running.get(id)) || await db.getJob(owner, id);
  if (!j) throw new DErr(404, "Không tìm thấy lượt chạy", "Run not found");
  return view(j);
}
async function retry(owner, id) {
  if (running.has(id)) throw new DErr(409, "Lượt này đang chạy", "This run is in progress");
  const j = await db.getJob(owner, id);
  if (!j || j.kind !== "clone") throw new DErr(404, "Không tìm thấy lượt chạy", "Run not found");
  if (j.status === "running") throw new DErr(409, "Lượt này đang chạy", "This run is in progress");
  const again = j.items.filter((i) => i.status === "error" || i.status === "warn");
  if (!again.length) throw new DErr(400, "Không có dòng nào cần chạy tiếp", "Nothing to resume");
  const busy = busyDomains(owner);
  if (again.some((i) => busy.has(bare(i.src)) || busy.has(bare(i.dst)))) throw new DErr(409, "Có domain đang nằm trong lượt khác", "A domain is in another run");
  if (running.has(id)) throw new DErr(409, "Lượt này đang chạy", "This run is in progress");
  again.forEach((i) => { i.status = "waiting"; });
  j.status = "running"; j.finishedAt = null;
  running.set(id, j);
  try { await db.saveJob(j); } catch (e) { running.delete(id); throw e; }
  launch(j);
  return view(j);
}
async function history(owner) {
  return (await store.getLog(owner, 1000)).filter((l) => /^(droplet|clone)\./.test(l.action)).slice(0, 200);
}

// ---------- Telegram ----------
const h = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
async function notify(job) {
  const ic = { done: "✅", warn: "⚠️", error: "❌" };
  const mins = Math.max(1, Math.round((new Date(job.finishedAt) - new Date(job.createdAt)) / 60e3));
  // Web mới: đặt mật khẩu admin rồi gửi kèm tin báo xong (không lưu lại). Cổng SSH mở sau web vài giây nên thử lại.
  const pw = new Map();
  if (job.mode === "wp") await mapLimit(job.items.filter((i) => i.s.web && !i.s.pwSent), PARALLEL, async (i) => {
    try {
      await until(W.ssh, async () => { try { pw.set(i, await setPass(job.owner, { id: i.s.dropletId, ip: i.s.ip }, i.s.user)); return true; } catch (e) { return false; } }, new Error("timeout"));
      i.s.pwSent = true;
      await db.saveJob(job);
    } catch (e) { console.error("wp pass:", i.dst, e.message); }
  });
  const lines = job.items.map((i) => {
    const last = i.log.filter((l) => l.lv === (i.status === "error" ? "err" : "warn")).pop();
    let more = "";
    if (last && i.status !== "done") {
      const keep = /^Không xoá droplet nguồn/.test(last.vi);
      more = "\n" + (keep ? "<b>Lưu ý:</b> " + h(last.vi) : (job.mode === "sub" ? require("./explain").html(last).replace(/Máy mới đã tạo nhưng web server trên đó/, "Web server trên máy").replace(/máy mới/gi, "máy").replace(/ Vẫn lỗi thì xem file \.log trong \/root trên máy/, "") : require("./explain").html(last)));
      if (i.status === "error" && job.mode === "sub") more += "\n<b>Hiện trạng:</b> không tạo máy mới, không tốn tiền. " + (i.s.dbDone ? "Web trên máy đã đổi sang " + h(i.dst) + ", bản sao lưu nằm trong /root. Chưa đặt 301." : "Web vẫn chạy tên cũ " + h(i.src) + ".");
      else if (i.status === "error" && job.kind === "clone") more += "\n<b>Hiện trạng:</b> " + (i.s.dropletId ? "đã tạo máy " + h(i.newName) + (i.s.ip ? " (" + h(i.s.ip) + ")" : "") + ", vẫn tính tiền. " : job.mode === "redirect" ? "" : "chưa tạo máy mới, không mất tiền. ") + (job.mode === "wp" ? "" : i.s.r301 ? "Đã đặt 301." : "Chưa đặt 301, web nguồn không đổi.") + (i.s.dropletId ? "\nĐừng gửi lại lệnh — bấm <b>Chạy tiếp dòng lỗi</b> trên web để làm nốt, không tạo thêm máy." : "");
      if (i.status === "error" && job.kind === "resize") more += "\n<b>Hiện trạng:</b> " + (i.s.resized ? "đã đổi cấu hình" : "giữ cấu hình cũ, không đổi giá") + ", máy " + (i.s.on ? "đã bật lại." : i.s.offAt ? "<b>CÓ THỂ ĐANG TẮT</b>, vào DigitalOcean bấm Power On ngay." : "không bị đụng tới.");
      if (i.status === "error" && job.kind === "delete") more += "\n<b>Hiện trạng:</b> máy chưa bị xoá.";
    }
    const head = job.kind === "resize" ? h(i.dst || i.name) + " (" + h(i.ip) + ")\n    " + h(label(i.from)) + " → <b>" + h(label(i.to)) + "</b>" + (i.s.resized ? "\n    Giá: " + i.from.price + " → " + i.to.price + " USD/tháng" + (i.status === "done" && i.log.length ? "\n    " + h(i.log[i.log.length - 1].vi) : "") : "") : job.kind === "delete" ? h(i.name) + " (" + h(i.ip) + ")" : (i.src ? h(i.src) + " → " : "") + h(i.dst) + (i.s.ip ? " (" + h(i.s.ip) + ")" : "") + (i.dns && i.status !== "error" ? "\n" + require("./tgclone").detail(i, i.s.ip) : "") + (i.s.idx ? "\n    Ép index: " + i.s.idx.urls + " page, " + i.s.idx.tokens + " token" : "") + (i.s.gsc ? "\n    Search Console: đang cài, bot báo riêng khi xong" : "") + (job.mode === "wp" && i.s.web ? "\n    Quản trị: https://" + h(i.dst) + "/wp-admin\n    Tài khoản: <code>" + h(i.s.user) + "</code>\n    Mật khẩu: " + (pw.has(i) ? "<code>" + h(pw.get(i)) + "</code>" : (i.s.pwSent ? "đã gửi ở tin trước" : "chưa đặt được") + ", lấy lại trên web Raccoon › <b>Tạo web mới</b> › <b>Lấy mật khẩu</b>") + "\n    IP: <code>" + h(i.s.ip) + "</code>" : "");
    return ic[i.status] + " " + head + more;
  });
  const title = job.kind === "resize" ? "Đổi cấu hình máy" : job.kind === "delete" ? "Xoá droplet" : { both: "Clone + 301", clone: "Clone", redirect: "301", sub: "Đổi sang subdomain", wp: "Tạo web WordPress" }[job.mode];
  const body = "<b>" + title + (job.items.every((i) => i.status === "error") ? " KHÔNG chạy được" : job.items.some((i) => i.status === "error") ? " xong, có dòng lỗi" : " xong") + "</b> · " + mins + " phút · " + h(job.by) + "\n" + lines.join("\n");
  try {
    const chats = [...new Set((await store.tgList(job.owner)).map((c) => c.chatId))];
    for (const c of chats) {
      let r = { ok: false };
      try { r = await require("../sitewatchbot").sendToChats([c], body); } catch (e) { /* thử bot chính */ }
      if (!r || !r.ok) try { await require("../telegram").sendTelegram(body, c); } catch (e) { /* bỏ qua */ }
    }
  } catch (e) { console.error("clone telegram:", e.message); }
}

// Nhận lại lượt bị ngắt giữa chừng (deploy / khởi động lại)
let timer = null;
async function resume() {
  for (const j of await db.adopt()) {
    if (running.has(j.id)) continue;
    j.items.filter((i) => i.status === "running").forEach((i) => i.log.push({ t: now(), vi: "Máy chủ khởi động lại — chạy tiếp từ bước dở", en: "Server restarted — resuming", lv: "" }));
    launch(j);
  }
}
function boot() {
  if (timer) return;
  timer = setInterval(() => resume().catch((e) => console.error("clone resume:", e.message)), 60e3);
  if (timer.unref) timer.unref();
}

module.exports = { createSshKey, config, saveConfig, removeToken, listDroplets, preview, start, startCheck, getCheck, startDelete, jobs, getJob, resizeInfo, dropletOf, pickSize, startResize, exposed, wpLogin, retry, history, boot, expand301, proxyHosts, _test: { label, parse, userData, wpData, renameScript, covered, W, T, resume, running, siteUp } };
