// Giám sát định kỳ: kiểm tra mọi chuyển hướng của từng khách còn chạy đúng không.
// Kết quả lưu theo từng tài khoản và hiển thị trên web (không phụ thuộc Telegram).
const store = require("./store");
const redirects = require("./redirects");

let timer = null;
let running = false;

async function runAll() {
  if (running) return;
  running = true;
  try {
    for (const owner of await store.owners()) {
      try {
        const { items } = await redirects.listAll(owner);
        if (!items.length) continue; // gồm cả Page Rules / Redirect Rules tạo tay — chỉ kiểm tra cái xác định được URL nguồn
        const res = await redirects.verify(owner, items.filter((i) => i.checkSource && i.enabled !== false)
          .map((i) => ({ source: i.checkSource, target: i.checkTarget || i.target, statusCode: i.statusCode })));
        const bad = res.filter((r) => !r.ok).length;
        if (bad) await store.log(owner, "monitor.alert", `${bad}/${res.length} chuyển hướng không chạy đúng`);
      } catch (e) {
        console.error("defense monitor (" + owner + "):", e.message);
      }
    }
  } finally {
    running = false;
  }
}

function start() {
  const hours = parseFloat(process.env.DEFENSE_CHECK_HOURS || "6");
  if (!(hours > 0) || timer) return;
  const ms = Math.max(hours, 0.5) * 3600e3;
  // chạy lần đầu sau 2 phút để không làm chậm lúc khởi động
  setTimeout(() => runAll().catch(() => {}), 120e3).unref?.();
  timer = setInterval(() => runAll().catch(() => {}), ms);
  timer.unref?.();
  console.log("  Domain phòng thủ: kiểm tra chuyển hướng mỗi " + hours + " giờ.");
}

module.exports = { start, runAll };
