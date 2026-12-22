/* Raccoon — module "DNS"
 * Xem / thêm / sửa / xoá bản ghi DNS của từng domain trên Cloudflare, và trỏ hàng loạt
 * nhiều domain về một IP / host mới (A, AAAA hoặc CNAME, kèm www).
 * Tự chèn mục menu + trang vào giao diện Raccoon (giống DDOS Defense); không sửa _app.js / defense.js.
 * Song ngữ theo nút VI/EN của Raccoon (localStorage "rc_lang").
 */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };

  function LANG() { try { return localStorage.getItem("rc_lang") === "en" ? "en" : "vi"; } catch (e) { return "vi"; } }
  var EN = {
    "Quản lý DNS": "DNS manager",
    "Trỏ domain về host mới, xem và sửa bản ghi DNS (A, AAAA, CNAME, TXT, MX, NS) ngay trên Raccoon — dùng các kết nối Cloudflare đã thêm ở “Điều hướng & Canonical”.": "Point domains to a new host and view or edit DNS records (A, AAAA, CNAME, TXT, MX, NS) right in Raccoon — using the Cloudflare connections added under “Redirects & Canonical”.",
    "Chưa có kết nối Cloudflare nào. Thêm kết nối ở mục “Điều hướng & Canonical” › Kết nối Cloudflare trước.": "No Cloudflare connection yet. Add one under “Redirects & Canonical” › Cloudflare connections first.",
    "Trỏ hàng loạt về host mới": "Point many domains to a new host",
    "Mỗi dòng 1 domain. Muốn đích riêng cho một domain thì ghi: domain.com 1.2.3.4": "One domain per line. For a different target on one line write: domain.com 1.2.3.4",
    "Đích chung (IP hoặc host)": "Common target (IP or host)",
    "IPv4 → bản ghi A · IPv6 → AAAA · tên miền (vd app.ondigitalocean.app) → CNAME": "IPv4 → A record · IPv6 → AAAA · hostname (e.g. app.ondigitalocean.app) → CNAME",
    "Trỏ cả www": "Point www too", "Thêm/sửa luôn bản ghi www.domain cùng đích.": "Also add/update the www.domain record with the same target.",
    "Bật proxy Cloudflare (đám mây cam)": "Cloudflare proxy on (orange cloud)",
    "Nên bật: ẩn IP server, có SSL và chống DDoS của Cloudflare. Tắt nếu host cần IP thật (vd cấp SSL Let's Encrypt lần đầu).": "Recommended: hides the server IP and adds Cloudflare SSL and DDoS protection. Turn off if the host needs the real IP (e.g. issuing Let's Encrypt SSL the first time).",
    "Bản ghi A / AAAA / CNAME cũ của đúng tên đó sẽ được thay. Bản ghi khác (MX, TXT…) giữ nguyên.": "Existing A / AAAA / CNAME records of exactly that name are replaced. Other records (MX, TXT…) are kept.",
    "Xem trước": "Preview", "Bản ghi của một domain": "Records of one domain", "Chọn domain…": "Pick a domain…",
    "Tải lại": "Reload", "Loại": "Type", "Tên": "Name", "Nội dung": "Content", "Proxy": "Proxy", "TTL": "TTL", "Ưu tiên": "Priority",
    "Thêm bản ghi": "Add record", "Lưu thay đổi": "Save changes", "Hủy sửa": "Cancel edit", "Sửa": "Edit", "Xoá": "Delete",
    "Tự động": "Auto", "phút": "min", "giờ": "h", "ngày": "day", "Chỉ DNS": "DNS only", "Qua proxy": "Proxied",
    "Chỉ xem — sửa trên Cloudflare": "View only — edit on Cloudflare", "Chưa có bản ghi nào": "No records yet", "Lọc bản ghi…": "Filter records…",
    "Tài khoản CF": "CF account", "Kết nối": "Connection", "Nameserver": "Nameservers", "Trạng thái": "Status",
    "Xoá bản ghi": "Delete record", "Đã thêm bản ghi": "Record added", "Đã lưu bản ghi": "Record saved", "Đã xoá bản ghi": "Record deleted",
    "Xác nhận": "Confirm", "Hủy": "Cancel", "Đóng": "Close", "Đồng ý": "OK",
    "sẽ thay đổi": "will change", "đã đúng, bỏ qua": "already correct, skipped", "không làm được": "cannot be done",
    "Áp dụng cho": "Apply to", "domain": "domains", "Đang áp dụng…": "Applying…", "Kết quả": "Result", "thành công": "succeeded", "lỗi": "failed",
    "Domain": "Domain", "Thay đổi": "Changes", "Ghi chú": "Notes", "thêm": "add", "sửa": "update", "xoá": "delete", "giữ nguyên": "keep",
    "Cloudflare áp dụng gần như ngay; trình duyệt / nhà mạng có thể còn nhớ bản cũ vài phút.": "Cloudflare applies this almost at once; browsers / ISPs may cache the old answer for a few minutes.",
    "Nhập domain trước": "Enter domains first", "Đang đọc DNS trên Cloudflare…": "Reading DNS on Cloudflare…",
    "Cần đăng nhập để dùng tính năng này.": "Please log in to use this feature.", "Lỗi mạng": "Network error",
    "Token Cloudflare cần quyền Zone → DNS → Edit. Thiếu quyền thì vào tab Kết nối Cloudflare để đổi token.": "The Cloudflare token needs Zone → DNS → Edit. If it is missing, replace the token under Cloudflare connections.",
    "@ = gốc domain": "@ = the root domain", "Nhớ: bản ghi qua proxy luôn có TTL Tự động.": "Note: proxied records always use Auto TTL.",
  };
  function T(vi) { return LANG() === "en" && EN[vi] ? EN[vi] : vi; }
  function M(o) { return o && typeof o === "object" ? (LANG() === "en" ? o.en : o.vi) : o; }

  var TYPES = ["A", "AAAA", "CNAME", "TXT", "MX", "NS"];
  var PROXYABLE = { A: 1, AAAA: 1, CNAME: 1 };
  var TTLS = [[1, "Tự động"], [60, "1 phút"], [300, "5 phút"], [1800, "30 phút"], [3600, "1 giờ"], [14400, "4 giờ"], [86400, "1 ngày"]];
  function ttlLabel(v) {
    for (var i = 0; i < TTLS.length; i++) if (TTLS[i][0] === v) return ttlText(TTLS[i][1]);
    return v + "s";
  }
  function ttlText(s) { return LANG() === "en" ? s.replace("Tự động", "Auto").replace(" phút", " min").replace(" giờ", " h").replace(" ngày", " day") : s; }

  /* ================= API ================= */
  async function api(method, path, body) {
    var res;
    try {
      res = await fetch("/api/defense" + path, {
        method: method,
        headers: Object.assign({ "x-rc-lang": LANG(), accept: "application/json" }, body ? { "content-type": "application/json" } : {}),
        body: body ? JSON.stringify(body) : undefined,
        credentials: "same-origin",
      });
    } catch (e) { throw new Error(T("Lỗi mạng")); }
    var data = await res.json().catch(function () { return {}; });
    if (res.status === 401) throw new Error(T("Cần đăng nhập để dùng tính năng này."));
    if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
    return data;
  }
  var toastT;
  function toast(m) {
    var el = $("#toast");
    if (!el) { alert(m); return; }
    el.textContent = m; el.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove("show"); }, 2600);
  }
  var ICON_INFO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>';
  var SPIN = '<span class="dn-spin"></span>';

  function modal(title, html, wide) {
    var back = document.createElement("div");
    back.className = "dn-modal-back";
    back.innerHTML = '<div class="panel dn-modal' + (wide ? " dn-wide" : "") + '"><div class="phead"><h2>' + esc(title) + '</h2></div><div class="pbody dn-mbody">' + html + "</div></div>";
    document.body.appendChild(back);
    back.close = function () { back.remove(); };
    return back;
  }
  function confirmBox(html, okLabel, danger) {
    return new Promise(function (resolve) {
      var back = modal(T("Xác nhận"), html +
        '<div class="dn-row" style="justify-content:flex-end;margin-top:16px"><button class="btn ghost" data-x="0">' + T("Hủy") + '</button><button class="btn ' + (danger ? "dn-danger" : "primary") + '" data-x="1">' + esc(okLabel || T("Đồng ý")) + "</button></div>");
      back.addEventListener("click", function (e) {
        var b = e.target.closest("[data-x]");
        if (b || e.target === back) { back.close(); resolve(!!(b && b.getAttribute("data-x") === "1")); }
      });
    });
  }

  /* ================= Khung trang ================= */
  var section;
  var st = { zones: [], errors: [], ready: false, loaded: false, failed: null, zoneId: "", zone: null, recs: [], recLoading: false, recErr: null, q: "", edit: null, bulk: null };

  function mount() {
    var nav = $("#nav"), scroll = $(".scroll");
    if (!nav || !scroll || $("#view-dns")) return;
    var css = document.createElement("style");
    css.textContent =
      ".dn-row{display:flex;gap:9px;flex-wrap:wrap;align-items:center}.dn-muted{color:var(--muted);font-size:.76rem}" +
      ".dn-mono{font-family:'IBM Plex Mono',monospace;font-size:.76rem;word-break:break-all}" +
      ".dn-grid{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:16px}@media (max-width:900px){.dn-grid{grid-template-columns:minmax(0,1fr)}}" +
      ".dn-chk{display:flex;gap:10px;align-items:flex-start;cursor:pointer;font-size:.82rem;margin-top:10px}.dn-chk input{margin-top:3px;accent-color:var(--accent)}.dn-chk b{display:block;font-weight:600}.dn-chk span{display:block;color:var(--muted);font-size:.74rem;line-height:1.45;margin-top:2px}" +
      ".dn-tbl{max-height:560px;overflow:auto}.dn-tbl thead th{position:sticky;top:0;z-index:1}" +
      ".dn-form{display:grid;grid-template-columns:110px minmax(0,1fr) minmax(0,1.6fr) 90px 120px auto;gap:8px;align-items:end}" +
      "@media (max-width:900px){.dn-form{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.dn-form .dn-wide-cell{grid-column:1/-1}}" +
      ".dn-form label{display:flex;flex-direction:column;gap:4px;font-size:.72rem;color:var(--muted)}" +
      ".dn-cloud{display:inline-flex;align-items:center;gap:5px;font-size:.72rem;padding:2px 8px;border-radius:99px;border:1px solid var(--line);white-space:nowrap}" +
      ".dn-cloud.on{color:#f6821f;border-color:#6b3d12;background:rgba(246,130,31,.1)}" +
      ".dn-act{background:none;border:0;color:var(--accent);cursor:pointer;font-size:.76rem;padding:2px 4px}.dn-act.del{color:var(--crit)}" +
      ".dn-spin{width:13px;height:13px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;display:inline-block;animation:dnspin .7s linear infinite;vertical-align:-2px}@keyframes dnspin{to{transform:rotate(360deg)}}" +
      ".dn-modal-back{position:fixed;inset:0;background:rgba(3,6,14,.65);display:grid;place-items:center;z-index:70;padding:16px}.dn-modal{width:min(520px,100%);max-height:92vh;display:flex;flex-direction:column}.dn-modal.dn-wide{width:min(980px,100%)}.dn-mbody{overflow:auto}" +
      ".dn-danger{color:var(--crit)!important}.dn-bad{background:var(--crit-soft)!important;border-color:#5a2328!important;color:var(--crit)!important}" +
      ".dn-warn{background:var(--warn-soft)!important;border-color:#5a4512!important;color:var(--warn)!important}" +
      ".dn-ops{font-size:.74rem;line-height:1.6}.dn-ops .c{color:var(--ok,#34d399)}.dn-ops .u{color:var(--accent)}.dn-ops .d{color:var(--crit)}.dn-ops .k{color:var(--muted)}" +
      ".dn-editing td{background:rgba(56,189,248,.08)}";
    document.head.appendChild(css);

    var btn = document.createElement("button");
    btn.className = "nav-item";
    btn.setAttribute("data-view", "dns");
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg><span>DNS</span>';
    var shieldBtn = $('.nav-item[data-view="shield"]', nav);
    if (shieldBtn && shieldBtn.nextSibling) nav.insertBefore(btn, shieldBtn.nextSibling);
    else {
      var seps = $$(".nav-sep", nav);
      var before = seps.length ? seps[seps.length - 1] : null;
      if (before) nav.insertBefore(btn, before); else nav.appendChild(btn);
    }

    section = document.createElement("section");
    section.id = "view-dns";
    section.className = "page wide";
    section.hidden = true;
    scroll.appendChild(section);

    nav.addEventListener("click", function (e) {
      var b = e.target.closest(".nav-item");
      if (!b) return;
      if (b.getAttribute("data-view") === "dns") {
        $$("section.page", scroll).forEach(function (s) { if (s !== section) s.hidden = true; });
        $$(".nav-item", nav).forEach(function (x) { x.classList.toggle("active", x === b); });
        section.hidden = false;
        open();
      } else {
        section.hidden = true;
      }
    });
    ["#lang-toggle", "#login-lang"].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener("click", function () { setTimeout(function () { if (!section.hidden) render(); }, 0); });
    });
  }

  function open() {
    render();
    if (!st.loaded) loadZones(false);
  }

  async function loadZones(refresh) {
    st.loaded = true;
    try {
      var d = await api("GET", "/domains" + (refresh ? "?refresh=1" : ""));
      st.zones = d.domains || [];
      st.errors = d.errors || [];
      st.failed = null;
    } catch (e) {
      st.zones = []; st.errors = []; st.failed = e.message;
    }
    st.ready = true;
    render();
    if (st.zoneId) loadRecords();
  }

  async function loadRecords() {
    if (!st.zoneId) return;
    st.recLoading = true; st.recErr = null; st.edit = null;
    renderRecords();
    try {
      var d = await api("GET", "/dns/" + encodeURIComponent(st.zoneId) + "/records");
      st.zone = d.zone; st.recs = d.records || [];
    } catch (e) {
      st.zone = null; st.recs = []; st.recErr = e.message;
    }
    st.recLoading = false;
    renderRecords();
  }

  /* ================= Vẽ trang ================= */
  function keepInputs() {
    var ta = $("#dn-bulk", section), tg = $("#dn-target", section);
    if (ta) st.bulk = { text: ta.value, target: tg.value, www: $("#dn-www", section).checked, proxied: $("#dn-px", section).checked };
  }

  function render() {
    if (!section) return;
    keepInputs();
    var head = '<div style="margin-bottom:16px"><h2 style="font-size:1.25rem">' + T("Quản lý DNS") + '</h2><p class="dn-muted" style="margin:6px 0 0;max-width:86ch">' +
      T("Trỏ domain về host mới, xem và sửa bản ghi DNS (A, AAAA, CNAME, TXT, MX, NS) ngay trên Raccoon — dùng các kết nối Cloudflare đã thêm ở “Điều hướng & Canonical”.") + "</p></div>";
    if (!st.ready) { section.innerHTML = head + '<div style="padding:36px;text-align:center;color:var(--muted)">' + SPIN + "</div>"; return; }
    if (st.failed) { section.innerHTML = head + '<div class="note dn-bad">' + ICON_INFO + "<div>" + esc(st.failed) + "</div></div>"; return; }
    if (!st.zones.length && !(st.errors || []).length) {
      section.innerHTML = head + '<div class="note">' + ICON_INFO + "<div>" + T("Chưa có kết nối Cloudflare nào. Thêm kết nối ở mục “Điều hướng & Canonical” › Kết nối Cloudflare trước.") + "</div></div>";
      return;
    }
    var b = st.bulk || { text: "", target: "", www: true, proxied: true };
    section.innerHTML = head +
      (st.errors || []).map(function (e) { return '<div class="note dn-bad" style="margin-bottom:10px">' + ICON_INFO + "<div><b>" + esc(e.connName) + "</b>: " + esc(e.error) + "</div></div>"; }).join("") +
      '<div class="panel" style="margin-bottom:16px"><div class="phead"><div><h2>' + T("Trỏ hàng loạt về host mới") + "</h2><p>" + T("Mỗi dòng 1 domain. Muốn đích riêng cho một domain thì ghi: domain.com 1.2.3.4") + "</p></div></div>" +
        '<div class="pbody"><div class="dn-grid"><div>' +
          '<textarea class="inp mono" id="dn-bulk" rows="7" placeholder="domain1.com&#10;domain2.net&#10;domain3.com 203.0.113.20">' + esc(b.text) + "</textarea>" +
        "</div><div>" +
          '<label class="fld"><span>' + T("Đích chung (IP hoặc host)") + '</span><input class="inp mono" id="dn-target" placeholder="203.0.113.10" value="' + esc(b.target) + '"></label>' +
          '<div class="dn-muted" style="margin-top:6px">' + T("IPv4 → bản ghi A · IPv6 → AAAA · tên miền (vd app.ondigitalocean.app) → CNAME") + "</div>" +
          '<label class="dn-chk"><input type="checkbox" id="dn-www"' + (b.www ? " checked" : "") + "><div><b>" + T("Trỏ cả www") + "</b><span>" + T("Thêm/sửa luôn bản ghi www.domain cùng đích.") + "</span></div></label>" +
          '<label class="dn-chk"><input type="checkbox" id="dn-px"' + (b.proxied ? " checked" : "") + "><div><b>" + T("Bật proxy Cloudflare (đám mây cam)") + "</b><span>" + T("Nên bật: ẩn IP server, có SSL và chống DDoS của Cloudflare. Tắt nếu host cần IP thật (vd cấp SSL Let's Encrypt lần đầu).") + "</span></div></label>" +
          '<div class="dn-muted" style="margin-top:10px">' + T("Bản ghi A / AAAA / CNAME cũ của đúng tên đó sẽ được thay. Bản ghi khác (MX, TXT…) giữ nguyên.") + "</div>" +
          '<div class="dn-row" style="margin-top:12px;justify-content:flex-end"><button class="btn primary" id="dn-preview">' + T("Xem trước") + "</button></div>" +
        "</div></div></div></div>" +
      '<div class="panel"><div class="phead" style="align-items:center"><div class="dn-row" style="flex:1">' +
          "<h2 style=\"margin-right:6px\">" + T("Bản ghi của một domain") + "</h2>" +
          '<input class="inp" id="dn-zone" list="dn-zones" placeholder="' + T("Chọn domain…") + '" style="width:260px" value="' + esc(st.zone ? st.zone.name : zoneName(st.zoneId)) + '">' +
          '<datalist id="dn-zones">' + st.zones.map(function (z) { return '<option value="' + esc(z.name) + '">' + esc(z.connName || "") + "</option>"; }).join("") + "</datalist>" +
          '<button class="btn ghost" id="dn-reload">' + T("Tải lại") + "</button></div></div>" +
        '<div class="pbody" id="dn-recs"></div></div>' +
      '<div class="dn-muted" style="margin-top:10px">' + T("Token Cloudflare cần quyền Zone → DNS → Edit. Thiếu quyền thì vào tab Kết nối Cloudflare để đổi token.") + "</div>";

    $("#dn-preview", section).onclick = startPreview;
    $("#dn-reload", section).onclick = function () { if (st.zoneId) loadRecords(); else loadZones(true); };
    var zi = $("#dn-zone", section);
    zi.onchange = function () { pickZone(zi.value); };
    zi.onkeydown = function (e) { if (e.key === "Enter") pickZone(zi.value); };
    renderRecords();
  }

  function zoneName(id) { var z = st.zones.filter(function (x) { return x.id === id; })[0]; return z ? z.name : ""; }
  function pickZone(name) {
    name = String(name || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
    var z = st.zones.filter(function (x) { return x.name === name; })[0];
    if (!z) { if (name) toast(name + " ?"); return; }
    if (z.id === st.zoneId && (st.recLoading || st.recs.length)) return;
    st.zoneId = z.id; st.zone = null; st.recs = []; st.q = "";
    loadRecords();
  }

  function relName(name) {
    var zn = st.zone ? st.zone.name : "";
    if (!zn) return name;
    if (name === zn) return "@";
    return name.slice(-(zn.length + 1)) === "." + zn ? name.slice(0, -(zn.length + 1)) : name;
  }

  function formHtml(rec) {
    var r = rec || { type: "A", name: "", content: "", ttl: 1, proxied: true, priority: 10 };
    return '<div class="dn-form" style="margin-top:14px">' +
      '<label>' + T("Loại") + '<select class="inp" id="dn-f-type">' + TYPES.map(function (t) { return '<option' + (t === r.type ? " selected" : "") + ">" + t + "</option>"; }).join("") + "</select></label>" +
      '<label>' + T("Tên") + ' <input class="inp mono" id="dn-f-name" placeholder="@ / www / sub" value="' + esc(rec ? relName(r.name) : "") + '"></label>' +
      '<label class="dn-wide-cell">' + T("Nội dung") + ' <input class="inp mono" id="dn-f-content" placeholder="203.0.113.10" value="' + esc(r.content) + '"></label>' +
      '<label>' + T("TTL") + ' <select class="inp" id="dn-f-ttl">' + TTLS.map(function (t) { return '<option value="' + t[0] + '"' + (t[0] === r.ttl ? " selected" : "") + ">" + ttlText(t[1]) + "</option>"; }).join("") +
        (TTLS.some(function (t) { return t[0] === r.ttl; }) ? "" : '<option value="' + r.ttl + '" selected>' + r.ttl + "s</option>") + "</select></label>" +
      '<label><span id="dn-f-extra-l">' + T("Proxy") + '</span><span id="dn-f-extra"></span></label>' +
      '<div class="dn-row">' + (rec ? '<button class="btn ghost" id="dn-f-cancel">' + T("Hủy sửa") + "</button>" : "") +
        '<button class="btn primary" id="dn-f-save">' + (rec ? T("Lưu thay đổi") : T("Thêm bản ghi")) + "</button></div>" +
      "</div>" +
      '<div class="dn-muted" style="margin-top:6px">' + T("@ = gốc domain") + " · " + T("Nhớ: bản ghi qua proxy luôn có TTL Tự động.") + "</div>";
  }
  function syncExtra(rec) {
    var type = $("#dn-f-type", section).value, box = $("#dn-f-extra", section), lab = $("#dn-f-extra-l", section);
    if (type === "MX") {
      lab.textContent = T("Ưu tiên");
      box.innerHTML = '<input class="inp mono" id="dn-f-prio" style="width:90px" value="' + esc(rec && rec.priority != null ? rec.priority : 10) + '">';
    } else if (PROXYABLE[type]) {
      lab.textContent = T("Proxy");
      var on = rec ? !!rec.proxied : true;
      box.innerHTML = '<label class="dn-row" style="flex-direction:row;color:var(--fg);font-size:.8rem;height:38px"><input type="checkbox" id="dn-f-px"' + (on ? " checked" : "") + "> " + T("Qua proxy") + "</label>";
    } else {
      lab.textContent = " ";
      box.innerHTML = '<span class="dn-muted" style="line-height:38px">' + T("Chỉ DNS") + "</span>";
    }
  }

  function renderRecords() {
    var box = $("#dn-recs", section);
    if (!box) return;
    if (!st.zoneId) { box.innerHTML = '<div class="dn-muted">' + T("Chọn domain…") + "</div>"; return; }
    if (st.recLoading) { box.innerHTML = '<div style="padding:24px;text-align:center;color:var(--muted)">' + SPIN + "</div>"; return; }
    if (st.recErr) { box.innerHTML = '<div class="note dn-bad">' + ICON_INFO + "<div>" + esc(st.recErr) + "</div></div>"; return; }
    var z = st.zone || {};
    var q = st.q.toLowerCase();
    var list = st.recs.filter(function (r) { return !q || (r.type + " " + r.name + " " + r.content).toLowerCase().indexOf(q) >= 0; });
    box.innerHTML =
      '<div class="dn-row dn-muted" style="margin-bottom:10px">' +
        "<span>" + T("Kết nối") + ": <b>" + esc(z.connName || "") + "</b></span><span>· " + T("Tài khoản CF") + ": " + esc(z.accountName || "") + "</span>" +
        "<span>· " + T("Trạng thái") + ": " + esc(z.status || "") + "</span>" +
        (z.nameServers && z.nameServers.length ? '<span>· ' + T("Nameserver") + ': <span class="dn-mono">' + esc(z.nameServers.join(", ")) + "</span></span>" : "") + "</div>" +
      (z.status && z.status !== "active" ? '<div class="note dn-warn" style="margin-bottom:10px">' + ICON_INFO + "<div>" + esc(z.status) + " — " + esc(z.nameServers ? z.nameServers.join(", ") : "") + "</div></div>" : "") +
      '<div class="dn-row" style="margin-bottom:10px"><input class="inp" id="dn-q" placeholder="' + T("Lọc bản ghi…") + '" style="width:240px" value="' + esc(st.q) + '"><span class="dn-muted">' + list.length + " / " + st.recs.length + "</span></div>" +
      '<div class="tbl-wrap dn-tbl"><table><thead><tr><th>' + T("Loại") + "</th><th>" + T("Tên") + "</th><th>" + T("Nội dung") + "</th><th>" + T("Proxy") + "</th><th>" + T("TTL") + "</th><th></th></tr></thead><tbody>" +
        (list.length ? list.map(function (r) {
          return '<tr data-id="' + esc(r.id) + '"' + (st.edit && st.edit.id === r.id ? ' class="dn-editing"' : "") + "><td><b>" + esc(r.type) + "</b></td>" +
            '<td class="dn-mono">' + esc(relName(r.name)) + "</td>" +
            '<td class="dn-mono">' + (r.type === "MX" && r.priority != null ? '<span class="dn-muted">' + r.priority + " </span>" : "") + esc(r.content) + "</td>" +
            "<td>" + (r.proxiable || PROXYABLE[r.type] ? '<span class="dn-cloud' + (r.proxied ? " on" : "") + '">' + (r.proxied ? "☁ " + T("Qua proxy") : T("Chỉ DNS")) + "</span>" : "") + "</td>" +
            "<td>" + esc(ttlLabel(r.ttl)) + "</td>" +
            '<td style="white-space:nowrap">' + (r.editable
              ? '<button class="dn-act" data-ed="' + esc(r.id) + '">' + T("Sửa") + '</button><button class="dn-act del" data-del="' + esc(r.id) + '">' + T("Xoá") + "</button>"
              : '<span class="dn-muted">' + T("Chỉ xem — sửa trên Cloudflare") + "</span>") + "</td></tr>";
        }).join("") : '<tr><td colspan="6" class="dn-muted">' + T("Chưa có bản ghi nào") + "</td></tr>") +
      "</tbody></table></div>" +
      formHtml(st.edit);

    var qi = $("#dn-q", box);
    qi.oninput = function () { st.q = qi.value; var pos = qi.selectionStart; renderRecords(); var n = $("#dn-q", section); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} };
    $$("[data-ed]", box).forEach(function (b) {
      b.onclick = function () { st.edit = st.recs.filter(function (r) { return r.id === b.getAttribute("data-ed"); })[0] || null; renderRecords(); var f = $("#dn-f-content", section); if (f) f.focus(); };
    });
    $$("[data-del]", box).forEach(function (b) { b.onclick = function () { delRecord(b.getAttribute("data-del")); }; });
    $("#dn-f-type", box).onchange = function () { syncExtra(st.edit); };
    syncExtra(st.edit);
    if ($("#dn-f-cancel", box)) $("#dn-f-cancel", box).onclick = function () { st.edit = null; renderRecords(); };
    $("#dn-f-save", box).onclick = saveRecord;
  }

  async function saveRecord(e) {
    var btn = e.currentTarget;
    var type = $("#dn-f-type", section).value;
    var rec = {
      type: type, name: $("#dn-f-name", section).value, content: $("#dn-f-content", section).value,
      ttl: parseInt($("#dn-f-ttl", section).value, 10) || 1,
      proxied: !!($("#dn-f-px", section) && $("#dn-f-px", section).checked),
      priority: $("#dn-f-prio", section) ? $("#dn-f-prio", section).value : undefined,
    };
    btn.disabled = true;
    try {
      if (st.edit) {
        await api("PUT", "/dns/" + encodeURIComponent(st.zoneId) + "/records/" + encodeURIComponent(st.edit.id), rec);
        toast(T("Đã lưu bản ghi"));
      } else {
        await api("POST", "/dns/" + encodeURIComponent(st.zoneId) + "/records", rec);
        toast(T("Đã thêm bản ghi"));
      }
      await loadRecords();
    } catch (err) { toast(err.message); btn.disabled = false; }
  }

  async function delRecord(id) {
    var r = st.recs.filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    var ok = await confirmBox("<p>" + T("Xoá bản ghi") + ' <b>' + esc(r.type) + '</b> <span class="dn-mono">' + esc(r.name) + " → " + esc(r.content) + "</span>?</p>", T("Xoá"), true);
    if (!ok) return;
    try {
      await api("DELETE", "/dns/" + encodeURIComponent(st.zoneId) + "/records/" + encodeURIComponent(id));
      toast(T("Đã xoá bản ghi"));
      await loadRecords();
    } catch (e) { toast(e.message); }
  }

  /* ================= Trỏ hàng loạt ================= */
  function bulkInput() {
    keepInputs();
    return st.bulk;
  }
  var OPS = { create: ["c", "thêm"], update: ["u", "sửa"], delete: ["d", "xoá"], keep: ["k", "giữ nguyên"] };
  function opsHtml(r) {
    return '<div class="dn-ops">' + (r.actions || []).map(function (a) {
      var o = OPS[a.op] || ["k", a.op];
      return '<div class="' + o[0] + '">' + T(o[1]) + " " + esc(a.type) + ' <span class="dn-mono">' + esc(a.name) + "</span> → " +
        (a.op === "update" && a.from ? '<s class="dn-muted">' + esc(a.from) + "</s> " : "") + '<span class="dn-mono">' + esc(a.content) + "</span>" + (a.proxied ? " ☁" : "") + "</div>";
    }).join("") + "</div>";
  }
  function planTable(rows, result) {
    return '<div class="tbl-wrap" style="max-height:52vh;overflow:auto"><table><thead><tr><th>' + T("Domain") + "</th><th>" + T("Thay đổi") + "</th><th>" + T("Ghi chú") + "</th></tr></thead><tbody>" +
      rows.map(function (r) {
        var bad = (r.issues || []).length || (result && r.ok === false);
        return "<tr><td><b>" + esc(r.host) + '</b><div class="dn-muted">' + esc(r.connName || "") + "</div></td>" +
          "<td>" + (r.issues && r.issues.length ? "" : r.unchanged ? '<span class="dn-muted">' + T("đã đúng, bỏ qua") + "</span>" : opsHtml(r)) + "</td>" +
          '<td style="font-size:.74rem">' + (r.issues || []).map(function (i) { return '<div style="color:var(--crit)">' + esc(M(i)) + "</div>"; }).join("") +
            (r.error ? '<div style="color:var(--crit)">' + esc(r.error) + "</div>" : "") +
            (r.warn ? '<div style="color:var(--warn)">' + esc(M(r.warn)) + "</div>" : "") +
            (result && !bad && !r.unchanged ? '<span class="badge b-ok">✓</span>' : "") + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  async function startPreview() {
    var inp = bulkInput();
    if (!inp.text.trim()) return toast(T("Nhập domain trước"));
    var back = modal(T("Xem trước"), '<div style="padding:24px;text-align:center;color:var(--muted)">' + SPIN + " " + T("Đang đọc DNS trên Cloudflare…") + "</div>", true);
    var box = $(".dn-mbody", back);
    var p;
    try { p = await api("POST", "/dns/bulk/preview", inp); }
    catch (e) {
      box.innerHTML = '<div class="note dn-bad">' + ICON_INFO + "<div>" + esc(e.message) + '</div></div><div class="dn-row" style="justify-content:flex-end;margin-top:16px"><button class="btn primary" data-x="0">' + T("Đóng") + "</button></div>";
      $('[data-x="0"]', box).onclick = back.close;
      return;
    }
    var rows = p.rows || [];
    var change = rows.filter(function (r) { return !(r.issues || []).length && !r.unchanged; });
    var same = rows.filter(function (r) { return !(r.issues || []).length && r.unchanged; }).length;
    var fail = rows.length - change.length - same;
    box.innerHTML =
      '<div class="dn-row" style="margin-bottom:12px"><span class="badge b-ok">' + change.length + " " + T("sẽ thay đổi") + '</span><span class="badge">' + same + " " + T("đã đúng, bỏ qua") + "</span>" +
        (fail ? '<span class="badge b-crit">' + fail + " " + T("không làm được") + "</span>" : "") + "</div>" +
      (p.connectionErrors || []).map(function (e) { return '<div class="note dn-bad" style="margin-bottom:8px">' + ICON_INFO + "<div><b>" + esc(e.connName) + "</b>: " + esc(e.error) + "</div></div>"; }).join("") +
      planTable(rows) +
      '<div class="dn-row" style="justify-content:flex-end;margin-top:16px"><button class="btn ghost" data-x="0">' + T("Hủy") + "</button>" +
        '<button class="btn primary" data-x="1"' + (change.length ? "" : " disabled") + ">" + T("Áp dụng cho") + " " + change.length + " " + T("domain") + "</button></div>";
    $('[data-x="0"]', box).onclick = back.close;
    $('[data-x="1"]', box).onclick = async function () {
      $(".phead h2", back).textContent = T("Đang áp dụng…");
      box.innerHTML = '<div style="padding:24px;text-align:center;color:var(--muted)">' + SPIN + " " + T("Đang áp dụng…") + "</div>";
      var res;
      try { res = await api("POST", "/dns/bulk/apply", inp); }
      catch (e) { res = { error: e.message }; }
      $(".phead h2", back).textContent = T("Kết quả");
      if (res.error) box.innerHTML = '<div class="note dn-bad">' + ICON_INFO + "<div>" + esc(res.error) + "</div></div>";
      else {
        var done = (res.rows || []).filter(function (r) { return !(r.issues || []).length && !r.unchanged; });
        var ok = done.filter(function (r) { return r.ok; }).length;
        box.innerHTML = '<div class="dn-row" style="margin-bottom:12px"><span class="badge b-ok">' + ok + " " + T("thành công") + "</span>" +
          (done.length - ok ? '<span class="badge b-crit">' + (done.length - ok) + " " + T("lỗi") + "</span>" : "") + "</div>" +
          planTable(res.rows || [], true) + '<div class="dn-muted" style="margin-top:12px">' + T("Cloudflare áp dụng gần như ngay; trình duyệt / nhà mạng có thể còn nhớ bản cũ vài phút.") + "</div>";
      }
      box.insertAdjacentHTML("beforeend", '<div class="dn-row" style="justify-content:flex-end;margin-top:16px"><button class="btn primary" data-x="0">' + T("Đóng") + "</button></div>");
      $('[data-x="0"]', box).onclick = back.close;
      if (st.zoneId) loadRecords();
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();
