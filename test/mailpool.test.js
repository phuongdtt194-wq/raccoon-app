// Test cho mail pool + SMTP client (không gửi ra ngoài: dùng SMTP server giả).
// Chạy: node --test test/
const { test, after } = require("node:test");
const assert = require("node:assert");
const net = require("node:net");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rr-pool-"));
process.env.DATA_DIR = tmp;

const smtp = require("../src/services/smtpclient");
const pool = require("../src/services/mailpool");

function startFakeSmtp() {
  const messages = [];
  const server = net.createServer((socket) => {
    let inData = false;
    let buf = "";
    let current = "";
    socket.write("220 fake ESMTP\r\n");
    socket.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      let i;
      while ((i = buf.indexOf("\r\n")) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 2);
        if (inData) {
          if (line === ".") {
            inData = false;
            messages.push(current);
            current = "";
            socket.write("250 OK queued\r\n");
          } else {
            current += line + "\n";
          }
          continue;
        }
        const up = line.toUpperCase();
        if (up.startsWith("EHLO") || up.startsWith("HELO")) {
          socket.write("250-fake\r\n250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n");
        } else if (up.startsWith("AUTH PLAIN")) {
          socket.write("235 2.7.0 Authentication successful\r\n");
        } else if (up === "DATA") {
          inData = true;
          socket.write("354 go ahead\r\n");
        } else if (up === "QUIT") {
          socket.write("221 bye\r\n");
          socket.end();
        } else {
          socket.write("250 OK\r\n");
        }
      }
    });
    socket.on("error", () => {});
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port, messages }));
  });
}

test("SMTP client gửi được thư trực tiếp", async () => {
  const fake = await startFakeSmtp();
  try {
    const r = await smtp.sendMail({
      host: "127.0.0.1", port: fake.port, secure: false,
      user: "u@test.vn", pass: "p",
      from: "abuse@brand.vn", fromName: "Bảo vệ thương hiệu",
      to: "abuse@host.net", subject: "Báo cáo domain giả mạo",
      text: "Nội dung có tiếng Việt", timeout: 8000,
    });
    assert.equal(r.ok, true);
    assert.equal(fake.messages.length, 1);
    assert.match(fake.messages[0], /abuse@host\.net/);
    const v = await smtp.verify({ host: "127.0.0.1", port: fake.port, secure: false, user: "u@test.vn", pass: "p", timeout: 5000 });
    assert.equal(v.ok, true);
  } finally {
    fake.server.close();
  }
});

test("Mail pool xoay vòng hộp và tôn trọng quota", async () => {
  const fake = await startFakeSmtp();
  try {
    const base = {
      host: "127.0.0.1", port: fake.port, secure: false,
      user: "u@test.vn", pass: "p", channels: ["hosting"], enabled: true,
    };
    const a = await pool.upsert({ ...base, name: "box-a", email: "a@brand.vn", quota: 1 });
    const b = await pool.upsert({ ...base, name: "box-b", email: "b@brand.vn", quota: 10 });
    assert.equal(pool.configured(), true);

    const r1 = await pool.send({ channel: "hosting", to: "abuse@h1.net", subject: "s1", text: "t1" });
    assert.equal(r1.ok, true);
    assert.equal(r1.mailbox, "box-a");

    // box-a đã hết quota 1 -> lượt sau phải sang box-b
    const r2 = await pool.send({ channel: "hosting", to: "abuse@h2.net", subject: "s2", text: "t2" });
    assert.equal(r2.ok, true);
    assert.equal(r2.mailbox, "box-b");

    const list = await pool.list();
    const la = list.find((x) => x.id === a.id);
    const lb = list.find((x) => x.id === b.id);
    assert.equal(la.sentToday, 1);
    assert.equal(la.status, "quota");
    assert.equal(lb.sentToday, 1);
    assert.equal(pool.maskProxy("socks5://user:pass@10.0.0.1:1080"), "socks5://***@10.0.0.1:1080");
    assert.equal(fake.messages.length, 2);

    // Kênh không có hộp nào phụ trách -> báo lỗi rõ ràng
    const r3 = await pool.send({ channel: "registrar", to: "abuse@r.net", subject: "s3", text: "t3" });
    assert.equal(r3.ok, false);
    assert.match(r3.reason, /registrar/);
  } finally {
    fake.server.close();
  }
});

test("Tắt hộp thư thì pool bỏ qua", async () => {
  const fake = await startFakeSmtp();
  try {
    const before = await pool.list();
    const boxA = before.find((x) => x.name === "box-a");
    const boxB = before.find((x) => x.name === "box-b");
    // trỏ lại box-b vào SMTP giả mới (server của test trước đã đóng)
    await pool.upsert({ id: boxB.id, port: fake.port });
    await pool.upsert({ id: boxA.id, enabled: false });

    const list = await pool.list();
    assert.equal(list.find((x) => x.name === "box-a").status, "disabled");

    const r = await pool.send({ channel: "hosting", to: "abuse@h.net", subject: "s", text: "t" });
    assert.equal(r.ok, true);
    assert.equal(r.mailbox, "box-b");
    assert.equal(fake.messages.length, 1);
  } finally {
    fake.server.close();
  }
});

after(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});
