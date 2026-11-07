// Chuyển dữ liệu MỘT tài khoản Raccoon sang máy chủ khác (khách mua tool về tự cài).
// - Xuất: chỉ dữ liệu của đúng tài khoản đó; cả file được mã hoá bằng "mật khẩu xuất file" (AES-256-GCM + scrypt).
//   Token Cloudflare được giải mã bằng khoá của máy chủ này rồi mới cho vào file (đã mã hoá) → máy chủ mới
//   không cần biết DEFENSE_ENC_KEY của máy chủ này.
// - Nhập: scripts/import-account.js chạy trên máy chủ mới, mã hoá lại token bằng DEFENSE_ENC_KEY của máy chủ mới.
const crypto = require("crypto");

const FORMAT = "raccoon-account-export";
const VERSION = 1;

// Bảng chứa dữ liệu theo tài khoản: [tên bảng, cột chủ sở hữu, điều kiện SQL thêm]
const TABLES = [
  ["users", "username"],
  ["defense_cf", "owner"],
  ["defense_checks", "owner"],
  ["defense_log", "owner"],
  ["defense_canonical", "owner"],
  ["defense_canonical_cfg", "owner"],
  ["defense_tg", "owner"],
  ["defense_rotation", "owner"],
  ["defense_rotation_cfg", "owner"],
  ["sitewatch_v2", "owner"],
  ["sitewatch_settings", "owner"],
  ["sitewatch_runs", "data->>'owner'"],
  ["evidence_files", "owner"],
  ["billing_subs", "owner"],
  ["billing_payments", "owner"],
];

// ---------- Mã hoá file ----------
const kdf = (pass, salt) => crypto.scryptSync(String(pass), salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
function seal(obj, pass) {
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", kdf(pass, salt), iv);
  const data = Buffer.concat([c.update(JSON.stringify(obj), "utf8"), c.final()]);
  return { salt: salt.toString("base64"), iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), data: data.toString("base64") };
}
function open(box, pass) {
  try {
    const d = crypto.createDecipheriv("aes-256-gcm", kdf(pass, Buffer.from(box.salt, "base64")), Buffer.from(box.iv, "base64"));
    d.setAuthTag(Buffer.from(box.tag, "base64"));
    return JSON.parse(Buffer.concat([d.update(Buffer.from(box.data, "base64")), d.final()]).toString("utf8"));
  } catch (e) {
    throw new Error("Sai mật khẩu xuất file hoặc file đã bị sửa / Wrong export password or the file was modified");
  }
}

// Giá trị cột → dạng JSON giữ được (Buffer → base64, Date → ISO)
function packRow(r) {
  const o = {};
  for (const [k, v] of Object.entries(r)) {
    if (Buffer.isBuffer(v)) o[k] = { $bytes: v.toString("base64") };
    else if (v instanceof Date) o[k] = v.toISOString();
    else o[k] = v;
  }
  return o;
}

async function tableExists(p, name) {
  const r = await p.query("SELECT to_regclass($1) AS t", ["public." + name]);
  return !!(r.rows[0] && r.rows[0].t);
}

// ---------- Xuất ----------
async function exportOwner(pool, owner, pass, { decrypt, by } = {}) {
  const o = String(owner || "").trim().toLowerCase();
  if (!o) throw Object.assign(new Error("Thiếu tài khoản cần xuất"), { status: 400 });
  if (String(pass || "").length < 12) throw Object.assign(new Error("Mật khẩu xuất file tối thiểu 12 ký tự"), { status: 400 });
  if (!pool) throw Object.assign(new Error("Máy chủ chưa dùng Postgres (DATABASE_URL) nên không xuất được"), { status: 400 });
  const data = { tables: {}, counts: {} };
  for (const [t, col] of TABLES) {
    if (!(await tableExists(pool, t))) continue;
    const r = await pool.query(`SELECT * FROM ${t} WHERE ${col} = $1`, [o]);
    data.tables[t] = r.rows.map(packRow);
    data.counts[t] = r.rows.length;
  }
  if (!data.counts.users) throw Object.assign(new Error(`Không tìm thấy tài khoản ${o}`), { status: 404 });
  // Token Cloudflare: giải mã bằng khoá máy chủ này (file đã được mã hoá cả khối bằng mật khẩu xuất file)
  for (const row of data.tables.defense_cf || []) {
    row.token_plain = decrypt(row.token_enc);
    delete row.token_enc;
  }
  const meta = { format: FORMAT, version: VERSION, owner: o, createdAt: new Date().toISOString(), exportedBy: by || "", counts: data.counts };
  return Object.assign(meta, { box: seal(data, pass) });
}

// ---------- Nhập ----------
function unpackVal(v) {
  if (v && typeof v === "object" && v.$bytes) return Buffer.from(v.$bytes, "base64");
  if (v !== null && typeof v === "object") return JSON.stringify(v); // JSONB (kể cả mảng)
  return v;
}

async function importFile(pool, file, pass, { encrypt, makeAdmin = true, overwrite = false, log = console.log } = {}) {
  if (!file || file.format !== FORMAT) throw new Error("Không phải file xuất tài khoản Raccoon");
  if (file.version > VERSION) throw new Error("File được tạo bởi phiên bản Raccoon mới hơn — cập nhật mã nguồn trước");
  const data = open(file.box, pass);
  const summary = {};
  for (const row of data.tables.defense_cf || []) { row.token_enc = encrypt(row.token_plain); delete row.token_plain; }
  if (makeAdmin) for (const u of data.tables.users || []) u.role = "admin";
  for (const [t] of TABLES) {
    const rows = data.tables[t];
    if (!rows || !rows.length) continue;
    if (!(await tableExists(pool, t))) { log(`  - bỏ qua ${t}: máy chủ mới chưa có bảng này`); continue; }
    let n = 0;
    for (const r of rows) {
      const cols = Object.keys(r).filter((c) => !(t === "sitewatch_runs" && c === "id"));
      const vals = cols.map((c) => unpackVal(r[c]));
      const ph = cols.map((_, i) => "$" + (i + 1)).join(",");
      const pk = { users: "username", sitewatch_v2: "id", sitewatch_settings: "owner", defense_cf: "id", defense_log: "id",
        billing_subs: "owner", billing_payments: "id", evidence_files: "id" }[t];
      let conflict = " ON CONFLICT DO NOTHING";
      if (overwrite && pk) conflict = ` ON CONFLICT (${pk}) DO UPDATE SET ` + cols.filter((c) => c !== pk).map((c) => `${c}=EXCLUDED.${c}`).join(",");
      const res = await pool.query(`INSERT INTO ${t} (${cols.join(",")}) VALUES (${ph})${conflict}`, vals);
      n += res.rowCount || 0;
    }
    summary[t] = n + "/" + rows.length;
  }
  return { owner: file.owner, summary };
}

// Tạo sẵn mọi bảng bằng chính mã của Raccoon (giống lần khởi động đầu tiên) — dùng trước khi nhập.
async function prepareTables(log = console.log) {
  const db = require("./db");
  await db.init();
  try { await require("./defense/store").init(); } catch (e) { log("  (defense)", e.message); }
  try { await require("./sitewatch").load(); } catch (e) { log("  (sitewatch)", e.message); }
  try { await require("./evidence").getImage("khoi-tao"); } catch (e) { /* chỉ để tạo bảng */ }
  try { await require("./billing").getPlans(); } catch (e) { /* module thanh toán có thể không có */ }
}

// Sau khi nhập: nạp lại dữ liệu đang giữ trong RAM để dùng ngay, không cần khởi động lại.
async function reloadAfterImport() {
  try { await require("./auth").load(); } catch (e) { console.error("auth.load lỗi:", e.message); }
  try { await require("./sitewatch").load(); } catch (e) { console.error("sitewatch.load lỗi:", e.message); }
}

module.exports = { exportOwner, importFile, prepareTables, reloadAfterImport, FORMAT, _test: { seal, open } };
