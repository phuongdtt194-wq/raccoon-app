// Chạy script trên droplet qua SSH bằng key riêng của Raccoon.
const crypto = require("crypto");
const { DErr } = require("./common");
let lib = null;
const ssh2 = () => { if (!lib) try { lib = require("ssh2"); } catch (e) { throw new DErr(500, "Máy chủ Raccoon chưa cài thư viện ssh2", "The Raccoon server has no ssh2 library"); } return lib; };

function newKey() {
  const k = ssh2().utils.generateKeyPairSync("ed25519", { comment: "raccoon" });
  return { pub: k.public.trim(), priv: k.private };
}

// o: { host, port, key, fp } — fp: dấu vân tay máy đã biết (khác đi thì từ chối nối)
function run(o, script, { onLine, timeout = 9 * 60e3 } = {}) {
  return new Promise((resolve, reject) => {
    const { Client } = ssh2();
    const c = new Client();
    let fp = null, out = "", buf = "", done = false;
    const end = (e, v) => { if (done) return; done = true; clearTimeout(t); c.end(); e ? reject(e) : resolve(v); };
    const t = setTimeout(() => end(new DErr(504, "Máy chủ xử lý quá lâu qua SSH", "SSH command took too long")), timeout);
    c.on("ready", () => {
      // Đọc cả script từ stdin rồi mới chạy, để wp / caddy không ăn mất phần còn lại
      c.exec("bash -c 'S=$(cat); exec </dev/null; bash -c \"$S\"'", (e, st) => {
        if (e) return end(new DErr(502, "SSH: " + e.message, "SSH: " + e.message));
        const eat = (d) => {
          out = (out + d).slice(-20000); buf += d;
          let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (onLine) onLine(l); }
        };
        st.setEncoding("utf8"); st.on("data", eat); st.stderr.on("data", () => {});
        st.on("close", (code) => (code == null ? end(new DErr(502, "Mất kết nối SSH giữa chừng", "SSH connection lost")) : end(null, { code, out, fp })));
        st.end(script);
      });
    });
    c.on("error", (e) => {
      if (e.level === "client-authentication") return end(Object.assign(new DErr(400, "Droplet chưa có SSH key của Raccoon", "The droplet does not have Raccoon's SSH key"), { needKey: true }));
      if (o.fp && fp && fp !== o.fp) return end(new DErr(400, "Dấu vân tay SSH của máy đã thay đổi so với lần trước — dừng lại để an toàn", "The server's SSH fingerprint changed since last time — stopped for safety"));
      if (/ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH/.test(e.code || "") || e.level === "client-timeout") return end(Object.assign(new DErr(400, "Droplet chưa mở cổng cho Raccoon (cổng " + (o.port || 22) + " không trả lời)", "The droplet has not opened its Raccoon port (port " + (o.port || 22) + " does not answer)"), { needKey: true }));
      end(new DErr(502, "Không SSH được vào droplet (" + (e.code || e.message) + ")", "Cannot SSH into the droplet (" + (e.code || e.message) + ")"));
    });
    c.on("close", () => end(new DErr(502, "Mất kết nối SSH giữa chừng", "SSH connection lost")));
    c.connect({
      host: o.host, port: o.port || 22, username: "root", privateKey: o.key, readyTimeout: 15000, keepaliveInterval: 15000, keepaliveCountMax: 4,
      hostVerifier: (k) => { fp = crypto.createHash("sha256").update(k).digest("base64"); return !o.fp || fp === o.fp; },
    });
  });
}
module.exports = { newKey, run };
