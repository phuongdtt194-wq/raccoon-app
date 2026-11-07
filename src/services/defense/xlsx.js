// Đọc file Excel (.xlsx) tối giản — không cần thư viện ngoài.
// Trả về [{ name: "Tên sheet", rows: [["A1","B1",…], …] }] theo đúng thứ tự sheet trong file.
const zlib = require("zlib");

function unzip(buf) {
  // Tìm End Of Central Directory
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("not a zip");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = {};
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("bad zip directory");
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const off = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nlen);
    files[name] = () => {
      const ln = buf.readUInt16LE(off + 26), lx = buf.readUInt16LE(off + 28);
      const data = buf.subarray(off + 30 + ln + lx, off + 30 + ln + lx + csize);
      if (method === 0) return data.toString("utf8");
      if (method === 8) return zlib.inflateRawSync(data).toString("utf8");
      throw new Error("unsupported zip method " + method);
    };
    p += 46 + nlen + xlen + clen;
  }
  return files;
}

const ent = (s) => String(s).replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (m, e) => {
  const k = e.toLowerCase();
  if (k === "lt") return "<"; if (k === "gt") return ">"; if (k === "amp") return "&"; if (k === "quot") return '"'; if (k === "apos") return "'";
  return String.fromCodePoint(k[1] === "x" ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10));
});
const attr = (tag, a) => { const m = tag.match(new RegExp("\\s" + a + '="([^"]*)"')); return m ? ent(m[1]) : null; };
const texts = (xml) => { let out = ""; xml.replace(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g, (m, t) => { out += ent(t); return m; }); return out; };
const colIdx = (ref) => { const L = String(ref || "").match(/^[A-Z]+/); if (!L) return -1; let n = 0; for (const ch of L[0]) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };

function readXlsx(buf) {
  const f = unzip(buf);
  const get = (n) => (f[n] ? f[n]() : "");
  const wb = get("xl/workbook.xml");
  if (!wb) throw new Error("not an xlsx workbook");
  const rels = {};
  get("xl/_rels/workbook.xml.rels").replace(/<Relationship\b[^>]*>/g, (t) => { rels[attr(t, "Id")] = attr(t, "Target"); return t; });
  const shared = [];
  get("xl/sharedStrings.xml").replace(/<si>([\s\S]*?)<\/si>/g, (m, x) => { shared.push(texts(x)); return m; });
  const sheets = [];
  wb.replace(/<sheet\b[^>]*>/g, (t) => {
    const name = attr(t, "name"), rid = attr(t, "r:id");
    let target = rels[rid] || "";
    target = target.replace(/^\/?xl\//, "").replace(/^\//, "");
    const xml = get("xl/" + target);
    const rows = [];
    xml.replace(/<row\b[^>]*>([\s\S]*?)<\/row>|<row\b[^>]*\/>/g, (m, inner) => {
      const r = [];
      String(inner || "").replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (cm, a, body) => {
        const ref = attr(" " + a, "r"), type = attr(" " + a, "t");
        body = body || "";
        let v = "";
        if (type === "s") { const vi = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1]; v = shared[+vi] || ""; }
        else if (type === "inlineStr") v = texts(body);
        else v = ent((body.match(/<v>([\s\S]*?)<\/v>/) || [])[1] || "");
        let i = colIdx(ref); if (i < 0) i = r.length;
        r[i] = String(v).trim();
        return cm;
      });
      for (let i = 0; i < r.length; i++) if (r[i] == null) r[i] = "";
      rows.push(r);
      return m;
    });
    sheets.push({ name, rows });
    return t;
  });
  return sheets;
}

module.exports = { readXlsx };
