// SMTP client nhỏ, hỗ trợ đi qua proxy (SOCKS5 / HTTP CONNECT).
// Dùng cho mail pool: mỗi hộp thư có thể ra Internet bằng một IP/proxy riêng.
//
// Hỗ trợ: implicit TLS (465), STARTTLS (587), AUTH PLAIN / AUTH LOGIN,
// địa chỉ domain trong SOCKS5 (proxy tự resolve — tương đương socks5h).

const net = require("net");
const tls = require("tls");
const crypto = require("crypto");

const DEFAULT_TIMEOUT = 30000;

function parseProxy(raw) {
  if (!raw) return null;
  try {
    const u = new URL(String(raw).trim());
    const scheme = u.protocol.replace(":", "").toLowerCase();
    if (!["socks5", "socks5h", "socks4", "http", "https"].includes(scheme)) return null;
    return {
      scheme,
      host: u.hostname,
      port: parseInt(u.port, 10) || (scheme.startsWith("socks") ? 1080 : 8080),
      user: decodeURIComponent(u.username || ""),
      pass: decodeURIComponent(u.password || ""),
    };
  } catch (e) {
    return null;
  }
}

class Reader {
  constructor(socket) {
    this.socket = socket;
    this.buf = Buffer.alloc(0);
    this.waiters = [];
    this.error = null;
    this.closed = false;
    this._onData = (d) => { this.buf = Buffer.concat([this.buf, d]); this._pump(); };
    this._onError = (e) => { this.error = e; this._pump(); };
    this._onClose = () => { this.closed = true; this._pump(); };
    socket.on("data", this._onData);
    socket.on("error", this._onError);
    socket.on("close", this._onClose);
  }

  detach() {
    this.socket.removeListener("data", this._onData);
    this.socket.removeListener("error", this._onError);
    this.socket.removeListener("close", this._onClose);
  }

  _pump() {
    while (this.waiters.length) {
      const w = this.waiters[0];
      let value = null;
      if (w.kind === "bytes" && this.buf.length >= w.n) {
        value = this.buf.subarray(0, w.n);
        this.buf = this.buf.subarray(w.n);
      } else if (w.kind === "line") {
        const i = this.buf.indexOf(0x0a);
        if (i >= 0) {
          value = this.buf.subarray(0, i).toString("latin1").replace(/\r$/, "");
          this.buf = this.buf.subarray(i + 1);
        }
      } else if (w.kind === "until") {
        const i = this.buf.indexOf(w.marker);
        if (i >= 0) {
          value = this.buf.subarray(0, i + w.marker.length);
          this.buf = this.buf.subarray(i + w.marker.length);
        }
      }
      if (value !== null) {
        this.waiters.shift();
        clearTimeout(w.timer);
        w.resolve(value);
        continue;
      }
      if (this.error) { this.waiters.shift(); clearTimeout(w.timer); w.reject(this.error); continue; }
      if (this.closed) { this.waiters.shift(); clearTimeout(w.timer); w.reject(new Error("SMTP: kết nối bị đóng")); continue; }
      break;
    }
  }

  _wait(kind, extra, timeout) {
    return new Promise((resolve, reject) => {
      const w = { kind, resolve, reject, ...extra };
      w.timer = setTimeout(() => {
        const i = this.waiters.indexOf(w);
        if (i >= 0) this.waiters.splice(i, 1);
        reject(new Error("SMTP: quá thời gian chờ"));
      }, timeout || DEFAULT_TIMEOUT);
      this.waiters.push(w);
      this._pump();
    });
  }

  readBytes(n, timeout) { return this._wait("bytes", { n }, timeout); }
  readLine(timeout) { return this._wait("line", {}, timeout); }
  readUntil(marker, timeout) { return this._wait("until", { marker: Buffer.from(marker) }, timeout); }
}

function connectDirect(host, port, timeout) {
  return new Promise((resolve, reject) => {
    const sock = net.connect({ host, port });
    const timer = setTimeout(() => { sock.destroy(); reject(new Error("Không kết nối được " + host + ":" + port)); }, timeout);
    sock.once("connect", () => { clearTimeout(timer); sock.setTimeout(0); resolve(sock); });
    sock.once("error", (e) => { clearTimeout(timer); reject(e); });
  });
}

async function connectHttpProxy(proxy, host, port, timeout) {
  const sock = await connectDirect(proxy.host, proxy.port, timeout);
  const reader = new Reader(sock);
  let auth = "";
  if (proxy.user) {
    auth = "Proxy-Authorization: Basic " + Buffer.from(proxy.user + ":" + proxy.pass).toString("base64") + "\r\n";
  }
  sock.write("CONNECT " + host + ":" + port + " HTTP/1.1\r\nHost: " + host + ":" + port + "\r\n" + auth + "\r\n");
  let head;
  try {
    head = (await reader.readUntil("\r\n\r\n", timeout)).toString("latin1");
  } finally {
    reader.detach();
  }
  const status = head.split("\r\n")[0] || "";
  if (!/ 200 /.test(status)) {
    sock.destroy();
    throw new Error("Proxy CONNECT thất bại: " + status);
  }
  return sock;
}

async function connectSocks5(proxy, host, port, timeout) {
  const sock = await connectDirect(proxy.host, proxy.port, timeout);
  const reader = new Reader(sock);
  try {
    const methods = proxy.user ? [0x00, 0x02] : [0x00];
    sock.write(Buffer.from([0x05, methods.length, ...methods]));
    let r = await reader.readBytes(2, timeout);
    if (r[0] !== 0x05) throw new Error("SOCKS5: proxy trả phiên bản lạ");
    const method = r[1];
    if (method === 0x02) {
      const u = Buffer.from(proxy.user, "utf8");
      const p = Buffer.from(proxy.pass, "utf8");
      sock.write(Buffer.concat([Buffer.from([0x01, u.length]), u, Buffer.from([p.length]), p]));
      r = await reader.readBytes(2, timeout);
      if (r[1] !== 0x00) throw new Error("SOCKS5: sai tài khoản proxy");
    } else if (method !== 0x00) {
      throw new Error("SOCKS5: proxy không chấp nhận phương thức xác thực");
    }
    const hostBuf = Buffer.from(host, "utf8");
    const req = Buffer.concat([
      Buffer.from([0x05, 0x01, 0x00, 0x03, hostBuf.length]),
      hostBuf,
      Buffer.from([(port >> 8) & 0xff, port & 0xff]),
    ]);
    sock.write(req);
    const head = await reader.readBytes(4, timeout);
    if (head[1] !== 0x00) throw new Error("SOCKS5: proxy từ chối kết nối (mã " + head[1] + ")");
    const atyp = head[3];
    if (atyp === 0x01) await reader.readBytes(4 + 2, timeout);
    else if (atyp === 0x04) await reader.readBytes(16 + 2, timeout);
    else {
      const len = (await reader.readBytes(1, timeout))[0];
      await reader.readBytes(len + 2, timeout);
    }
  } finally {
    reader.detach();
  }
  return sock;
}

async function openSocket({ host, port, proxy, timeout }) {
  if (!proxy) return connectDirect(host, port, timeout);
  if (proxy.scheme.startsWith("socks")) return connectSocks5(proxy, host, port, timeout);
  return connectHttpProxy(proxy, host, port, timeout);
}

function encodeWord(value) {
  const s = String(value || "");
  if (/^[\x20-\x7e]*$/.test(s)) return s;
  return "=?UTF-8?B?" + Buffer.from(s, "utf8").toString("base64") + "?=";
}

function buildMessage({ from, fromName, to, subject, text, replyTo }) {
  const domain = String(from).split("@")[1] || "localhost";
  const messageId = crypto.randomBytes(12).toString("hex") + "@" + domain;
  const headers = [
    "From: " + (fromName ? encodeWord(fromName) + " <" + from + ">" : from),
    "To: " + to,
    "Subject: " + encodeWord(subject || "Abuse report"),
    "Date: " + new Date().toUTCString().replace("GMT", "+0000"),
    "Message-ID: <" + messageId + ">",
    "MIME-Version: 1.0",
  ];
  if (replyTo) headers.push("Reply-To: " + replyTo);
  headers.push('Content-Type: text/plain; charset="UTF-8"', "Content-Transfer-Encoding: base64");
  const body = Buffer.from(String(text || ""), "utf8").toString("base64").replace(/(.{76})/g, "$1\r\n");
  return { raw: headers.join("\r\n") + "\r\n\r\n" + body + "\r\n", messageId };
}

async function readReply(reader, timeout) {
  const lines = [];
  for (;;) {
    const line = await reader.readLine(timeout);
    lines.push(line);
    if (line.length < 4 || line[3] !== "-") {
      return { code: parseInt(line.slice(0, 3), 10) || 0, text: lines.join("\n") };
    }
  }
}

async function command(sock, reader, line, timeout) {
  sock.write(line + "\r\n");
  return readReply(reader, timeout);
}

function upgradeTls(socket, host, timeout) {
  return new Promise((resolve, reject) => {
    const secured = tls.connect({ socket, servername: host }, () => resolve(secured));
    secured.setTimeout(timeout);
    secured.once("error", reject);
  });
}

async function sendMail(opts) {
  const timeout = opts.timeout || DEFAULT_TIMEOUT;
  const proxy = parseProxy(opts.proxy);
  const host = opts.host;
  const port = parseInt(opts.port, 10) || 465;
  const implicitTls = opts.secure !== false && port === 465;
  const helo = opts.helo || (opts.from && String(opts.from).split("@")[1]) || "localhost";

  let socket = await openSocket({ host, port, proxy, timeout });
  let reader;
  if (implicitTls) {
    socket = await upgradeTls(socket, host, timeout);
    reader = new Reader(socket);
  } else {
    reader = new Reader(socket);
  }

  try {
    socket.setTimeout(timeout);
    let r = await readReply(reader, timeout);
    if (r.code !== 220) throw new Error("SMTP: server không chào (" + r.text + ")");

    r = await command(socket, reader, "EHLO " + helo, timeout);
    if (r.code !== 250) r = await command(socket, reader, "HELO " + helo, timeout);
    if (r.code !== 250) throw new Error("SMTP: EHLO thất bại (" + r.text + ")");
    let caps = r.text;

    if (opts.starttls && !implicitTls) {
      r = await command(socket, reader, "STARTTLS", timeout);
      if (r.code !== 220) throw new Error("SMTP: STARTTLS thất bại (" + r.text + ")");
      reader.detach();
      socket = await upgradeTls(socket, host, timeout);
      socket.setTimeout(timeout);
      reader = new Reader(socket);
      r = await command(socket, reader, "EHLO " + helo, timeout);
      if (r.code !== 250) throw new Error("SMTP: EHLO sau STARTTLS thất bại (" + r.text + ")");
      caps = r.text;
    }

    if (opts.user) {
      let authed = false;
      if (/AUTH[^\n]*PLAIN/i.test(caps) || !/AUTH/i.test(caps)) {
        const token = Buffer.from("\0" + opts.user + "\0" + (opts.pass || ""), "utf8").toString("base64");
        r = await command(socket, reader, "AUTH PLAIN " + token, timeout);
        authed = r.code === 235;
      }
      if (!authed) {
        r = await command(socket, reader, "AUTH LOGIN", timeout);
        if (r.code === 334) {
          r = await command(socket, reader, Buffer.from(opts.user, "utf8").toString("base64"), timeout);
          if (r.code === 334) {
            r = await command(socket, reader, Buffer.from(opts.pass || "", "utf8").toString("base64"), timeout);
            authed = r.code === 235;
          }
        }
      }
      if (!authed) throw new Error("SMTP: đăng nhập thất bại (" + r.text + ")");
    }

    const { raw, messageId } = buildMessage(opts);
    r = await command(socket, reader, "MAIL FROM:<" + opts.from + ">", timeout);
    if (r.code !== 250) throw new Error("SMTP: MAIL FROM bị từ chối (" + r.text + ")");
    r = await command(socket, reader, "RCPT TO:<" + opts.to + ">", timeout);
    if (r.code !== 250 && r.code !== 251) throw new Error("SMTP: RCPT TO bị từ chối (" + r.text + ")");
    r = await command(socket, reader, "DATA", timeout);
    if (r.code !== 354) throw new Error("SMTP: DATA bị từ chối (" + r.text + ")");

    const stuffed = raw.replace(/\r\n\./g, "\r\n..");
    socket.write(stuffed.endsWith("\r\n") ? stuffed + ".\r\n" : stuffed + "\r\n.\r\n");
    r = await readReply(reader, timeout);
    if (r.code !== 250) throw new Error("SMTP: thư bị từ chối (" + r.text + ")");

    try { await command(socket, reader, "QUIT", 5000); } catch (e) {}
    return { ok: true, messageId, response: r.text };
  } finally {
    try { reader.detach(); } catch (e) {}
    try { socket.destroy(); } catch (e) {}
  }
}

// Chỉ kiểm tra kết nối + đăng nhập (không gửi thư).
async function verify(opts) {
  const timeout = opts.timeout || 15000;
  const proxy = parseProxy(opts.proxy);
  const port = parseInt(opts.port, 10) || 465;
  const implicitTls = opts.secure !== false && port === 465;
  let socket = await openSocket({ host: opts.host, port, proxy, timeout });
  let reader;
  try {
    if (implicitTls) {
      socket = await upgradeTls(socket, opts.host, timeout);
      reader = new Reader(socket);
    } else {
      reader = new Reader(socket);
    }
    let r = await readReply(reader, timeout);
    if (r.code !== 220) throw new Error("Server không chào (" + r.text + ")");
    r = await command(socket, reader, "EHLO " + (opts.helo || "localhost"), timeout);
    if (r.code !== 250) r = await command(socket, reader, "HELO " + (opts.helo || "localhost"), timeout);
    if (!r) throw new Error("EHLO thất bại");
    if (opts.starttls && !implicitTls) {
      r = await command(socket, reader, "STARTTLS", timeout);
      if (r.code !== 220) throw new Error("STARTTLS thất bại (" + r.text + ")");
      reader.detach();
      socket = await upgradeTls(socket, opts.host, timeout);
      reader = new Reader(socket);
      r = await command(socket, reader, "EHLO localhost", timeout);
    }
    if (opts.user) {
      const token = Buffer.from("\0" + opts.user + "\0" + (opts.pass || ""), "utf8").toString("base64");
      r = await command(socket, reader, "AUTH PLAIN " + token, timeout);
      if (r.code !== 235) {
        r = await command(socket, reader, "AUTH LOGIN", timeout);
        if (r.code === 334) {
          r = await command(socket, reader, Buffer.from(opts.user, "utf8").toString("base64"), timeout);
          if (r.code === 334) {
            r = await command(socket, reader, Buffer.from(opts.pass || "", "utf8").toString("base64"), timeout);
          }
        }
        if (r.code !== 235) throw new Error("Đăng nhập thất bại (" + r.text + ")");
      }
    }
    try { await command(socket, reader, "QUIT", 3000); } catch (e) {}
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  } finally {
    try { reader && reader.detach(); } catch (e) {}
    try { socket.destroy(); } catch (e) {}
  }
}

module.exports = { sendMail, verify, parseProxy };
