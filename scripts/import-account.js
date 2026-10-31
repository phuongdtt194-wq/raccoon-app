#!/usr/bin/env node
// Nhập dữ liệu một tài khoản Raccoon (file xuất từ máy chủ cũ) vào máy chủ này.
//
//   node scripts/import-account.js raccoon-export-xxx.json
//
// Cần: file .env (hoặc biến môi trường) có DATABASE_URL và DEFENSE_ENC_KEY của MÁY CHỦ MỚI.
// Mật khẩu xuất file: hỏi khi chạy, hoặc đặt sẵn IMPORT_PASSPHRASE.
// Tuỳ chọn: --keep-role (giữ quyền cũ, mặc định tài khoản được nhập thành admin)
//           --overwrite (ghi đè nếu đã có dữ liệu trùng; mặc định giữ bản đang có)
const fs = require("fs");
const path = require("path");
const readline = require("readline");

process.chdir(path.join(__dirname, ".."));
require("dotenv").config();

function ask(q) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.stdoutMuted = true;
    rl._writeToOutput = function (s) { if (!rl.stdoutMuted || s.includes(q)) rl.output.write(s); };
    rl.question(q, (a) => { rl.close(); process.stdout.write("\n"); resolve(a); });
  });
}

(async () => {
  const args = process.argv.slice(2);
  const filePath = args.find((a) => !a.startsWith("--"));
  if (!filePath) { console.log("Cách dùng: node scripts/import-account.js <file-xuất.json> [--keep-role] [--overwrite]"); process.exit(1); }
  if (!process.env.DATABASE_URL) { console.error("✕ Thiếu DATABASE_URL (đặt trong .env)"); process.exit(1); }
  if (!process.env.DEFENSE_ENC_KEY && !process.env.SESSION_SECRET) { console.error("✕ Thiếu DEFENSE_ENC_KEY (đặt trong .env, ≥ 32 ký tự)"); process.exit(1); }

  const file = JSON.parse(fs.readFileSync(filePath, "utf8"));
  console.log(`File: tài khoản ${file.owner}, xuất lúc ${file.createdAt}`);
  console.log("Nội dung:", Object.entries(file.counts || {}).map(([k, v]) => `${k}=${v}`).join(", "));
  const pass = process.env.IMPORT_PASSPHRASE || (await ask("Mật khẩu xuất file: "));

  const db = require("../src/services/db");
  const pool = db.getPool();
  if (!pool) { console.error("✕ Không kết nối được Postgres"); process.exit(1); }

  console.log("Chuẩn bị bảng…");
  await require("../src/services/migrate").prepareTables();

  const { encrypt } = require("../src/services/defense/common");
  const migrate = require("../src/services/migrate");
  const r = await migrate.importFile(pool, file, pass, { encrypt, makeAdmin: !args.includes("--keep-role"), overwrite: args.includes("--overwrite") });
  console.log("✓ Đã nhập tài khoản", r.owner);
  for (const [t, v] of Object.entries(r.summary)) console.log(`  ${t}: ${v}`);
  console.log("\nKhởi động lại Raccoon (vd: docker compose restart app / pm2 restart raccoon) rồi đăng nhập bằng email và mật khẩu cũ.");
  await pool.end();
})().catch((e) => { console.error("✕", e.message); process.exit(1); });
