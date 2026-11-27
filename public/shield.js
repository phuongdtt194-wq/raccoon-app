/* Raccoon — module "DDOS Defense"
 * Áp bộ custom rule chống DDoS/quét lỗ hổng cho nhiều domain qua Cloudflare + bật/tắt Under Attack Mode.
 * Tự chèn mục menu + trang vào giao diện Raccoon; không sửa _app.js / defense.js.
 * Song ngữ theo nút VI/EN của Raccoon (localStorage "rc_lang").
 */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  var NAME = "DDOS Defense";

  function LANG() { try { return localStorage.getItem("rc_lang") === "en" ? "en" : "vi"; } catch (e) { return "vi"; } }
  var EN = {
    "Áp một bộ rule Cloudflare chống DDoS và quét lỗ hổng cho nhiều domain cùng lúc, và bật/tắt Under Attack Mode ngay tại đây. Raccoon chỉ thêm rule của mình — rule bạn tự viết trên Cloudflare được giữ nguyên.": "Apply one set of Cloudflare rules against DDoS and vulnerability scans to many domains at once, and switch Under Attack Mode on or off right here. Raccoon only adds its own rules — rules you wrote on Cloudflare are left untouched.",
    "Chưa có kết nối Cloudflare nào. Thêm kết nối ở mục “Điều hướng & Canonical” › Kết nối Cloudflare trước.": "No Cloudflare connection yet. Add one under “Redirects & Canonical” › Cloudflare connections first.",
    "Bộ rule": "Rule set", "Chọn loại rule sẽ áp cho các domain đã tick ở bảng bên dưới. Bỏ tick một loại rồi áp dụng = gỡ loại đó khỏi domain.": "Pick the rule types to apply to the domains ticked in the table below. Unticking a type and applying = removing it from the domain.",
    "Cho bot tìm kiếm đi qua": "Let search bots through",
    "Googlebot, Bingbot… (đã được Cloudflare xác minh) và chính server của web không bị Under Attack Mode chặn — bật chế độ này không làm rớt index.": "Googlebot, Bingbot… (verified by Cloudflare) and the site's own server are not blocked by Under Attack Mode — turning it on won't hurt indexing.",
    "Challenge trang đăng nhập": "Challenge the login pages",
    "Ai vào /wp-login.php, /wp-admin/ (và link đăng nhập riêng bên dưới) phải qua màn kiểm tra của Cloudflare một lần. Không áp cho admin-ajax.php.": "Anyone opening /wp-login.php, /wp-admin/ (and the custom login links below) must pass Cloudflare's check once. admin-ajax.php is excluded.",
    "Chặn công cụ quét lỗ hổng": "Block vulnerability scanners",
    "Chặn xmlrpc.php, wp-config, file .sql/.bak/.env, gọi thẳng file .php trong wp-includes / wp-content và dò tài khoản qua REST API. Người đã đăng nhập WordPress không bị ảnh hưởng.": "Blocks xmlrpc.php, wp-config, .sql/.bak/.env files, direct calls to .php files in wp-includes / wp-content and user enumeration via the REST API. Logged-in WordPress users are not affected.",
    "Chặn flood /index.php": "Block /index.php floods",
    "Chặn request gọi thẳng /index.php và request mang header của tool flood. Chỉ bật khi web đang bị kiểu tấn công này.": "Blocks requests hitting /index.php directly and requests carrying flood-tool headers. Enable only while the site is under this kind of attack.",
    "Link đăng nhập riêng (tùy chọn)": "Custom login links (optional)",
    "Mỗi dòng: /duong-dan (áp cho mọi domain đã tick) hoặc domain.com /duong-dan. Để trống = giữ link đã lưu của từng domain.": "One per line: /path (applies to every ticked domain) or domain.com /path. Leave empty = keep each domain's saved links.",
    "Bộ rule này viết cho web WordPress. Web loại khác chỉ nên dùng “Cho bot tìm kiếm đi qua”.": "This rule set is written for WordPress sites. For other kinds of site, use only “Let search bots through”.",
    "Token Cloudflare cần thêm quyền: Zone → Zone WAF → Edit (tạo rule) và Zone → Zone Settings → Edit (Under Attack Mode). Vào tab Kết nối Cloudflare để đổi token.": "The Cloudflare token also needs: Zone → Zone WAF → Edit (rules) and Zone → Zone Settings → Edit (Under Attack Mode). Replace the token under Cloudflare connections.",
    "Tên miền": "Domains", "Lọc tên miền…": "Filter domains…", "Mọi kết nối": "All connections", "Tải lại": "Reload", "Đã chọn": "Selected",
    "Xem trước & áp dụng": "Preview & apply", "Gỡ rule của Raccoon": "Remove Raccoon's rules",
    "Tài khoản CF": "CF account", "Gói": "Plan", "Rule của Raccoon": "Raccoon's rules", "Custom rule": "Custom rules", "Đang đọc…": "Reading…",
    "Chưa có": "None", "Bot": "Bots", "Đăng nhập": "Login", "Quét": "Scanners", "Flood": "Flood",
    "BẬT": "ON", "Tắt": "Off", "Bật": "Turn on", "Tắt đi": "Turn off", "Không đọc được": "Unreadable", "Không có mục khớp": "No matching items",
    "Chọn ít nhất 1 domain": "Select at least one domain", "Đang đọc hiện trạng trên Cloudflare…": "Reading the current state on Cloudflare…",
    "Xem trước": "Preview", "sẽ thay đổi": "will change", "đã đúng, bỏ qua": "already correct, skipped", "không áp được": "cannot be applied",
    "Thay đổi": "Changes", "Ghi chú": "Notes", "thêm": "add", "sửa": "update", "gỡ": "remove", "giữ nguyên": "keep",
    "IP server gốc được loại trừ:": "Origin server IPs exempted:", "Link đăng nhập riêng:": "Custom login links:", "Rule khác của domain (giữ nguyên):": "Other rules on the domain (kept):",
    "Dòng link đăng nhập không hợp lệ, đã bỏ qua:": "Invalid login-link lines, ignored:",
    "Áp dụng cho": "Apply to", "domain": "domains", "Hủy": "Cancel", "Đóng": "Close", "Xác nhận": "Confirm", "Đồng ý": "OK",
    "Đang áp dụng…": "Applying…", "Kết quả": "Result", "thành công": "succeeded", "lỗi": "failed",
    "Cloudflare thường áp dụng trong vòng 1 phút. Nên mở thử trang chủ, một bài viết và trang đăng nhập của vài domain để kiểm tra.": "Cloudflare usually applies within a minute. Open the home page, a post and the login page of a few domains to check.",
    "Gỡ toàn bộ rule do Raccoon tạo trên": "Remove every rule Raccoon created on", "Rule bạn tự viết trên Cloudflare vẫn giữ nguyên.": "Rules you wrote on Cloudflare stay as they are.",
    "Bật Under Attack Mode cho": "Turn on Under Attack Mode for", "Mọi khách vào web sẽ thấy màn kiểm tra của Cloudflare vài giây. Chỉ nên bật khi web đang bị tấn công.": "Every visitor will see Cloudflare's check page for a few seconds. Turn it on only while the site is under attack.",
    "Domain này chưa có rule “Cho bot tìm kiếm đi qua” — Googlebot cũng sẽ bị chặn trong lúc bật.": "This domain has no “Let search bots through” rule — Googlebot will be blocked too while it is on.",
    "Tắt Under Attack Mode cho": "Turn off Under Attack Mode for", "Đã bật Under Attack Mode": "Under Attack Mode is on", "Đã tắt Under Attack Mode": "Under Attack Mode is off",
    "Cần đăng nhập để dùng tính năng này.": "Please log in to use this feature.", "Lỗi mạng": "Network error", "Lỗi kết nối": "Connection errors",
    "Đang bị tấn công?": "Under attack right now?", "Tick domain → áp bộ rule (ít nhất “Cho bot tìm kiếm đi qua”) → bấm Bật ở cột Under Attack Mode. Khi yên thì bấm Tắt đi.": "Tick the domain → apply the rule set (at least “Let search bots through”) → click Turn on in the Under Attack Mode column. When it is quiet, click Turn off.",
  };
  function T(vi) { return LANG() === "en" && EN[vi] ? EN[vi] : vi; }
  function M(o) { return o && typeof o === "object" ? (LANG() === "en" ? o.en : o.vi) : o; }

  var RULES = [
    ["bots", "Cho bot tìm kiếm đi qua", "Googlebot, Bingbot… (đã được Cloudflare xác minh) và chính server của web không bị Under Attack Mode chặn — bật chế độ này không làm rớt index.", "Bot", true],
    ["login", "Challenge trang đăng nhập", "Ai vào /wp-login.php, /wp-admin/ (và link đăng nhập riêng bên dưới) phải qua màn kiểm tra của Cloudflare một lần. Không áp cho admin-ajax.php.", "Đăng nhập", true],
    ["scanner", "Chặn công cụ quét lỗ hổng", "Chặn xmlrpc.php, wp-config, file .sql/.bak/.env, gọi thẳng file .php trong wp-includes / wp-content và dò tài khoản qua REST API. Người đã đăng nhập WordPress không bị ảnh hưởng.", "Quét", true],
    ["flood", "Chặn flood /index.php", "Chặn request gọi thẳng /index.php và request mang header của tool flood. Chỉ bật khi web đang bị kiểu tấn công này.", "Flood", false],
  ];
  var SHORT = {}; RULES.forEach(function (r) { SHORT[r[0]] = r[3]; });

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
  function chunk(arr, n) { var out = []; for (var i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; }
  var ICON_INFO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>';
  var SPIN = '<span class="sh-spin"></span>';

  // Hộp thoại: trả về phần tử nền; đóng bằng close()
  function modal(title, html, wide) {
    var back = document.createElement("div");
    back.className = "sh-modal-back";
    back.innerHTML = '<div class="panel sh-modal' + (wide ? " sh-wide" : "") + '"><div class="phead"><h2>' + esc(title) + '</h2></div><div class="pbody sh-mbody">' + html + "</div></div>";
    document.body.appendChild(back);
    back.close = function () { back.remove(); };
    return back;
  }
  function confirmBox(html, okLabel, danger) {
    return new Promise(function (resolve) {
      var back = modal(T("Xác nhận"), html +
        '<div class="sh-row" style="justify-content:flex-end;margin-top:16px"><button class="btn ghost" data-x="0">' + T("Hủy") + '</button><button class="btn ' + (danger ? "sh-danger" : "primary") + '" data-x="1">' + esc(okLabel || T("Đồng ý")) + "</button></div>");
      back.addEventListener("click", function (e) {
        var b = e.target.closest("[data-x]");
        if (b || e.target === back) { back.close(); resolve(!!(b && b.getAttribute("data-x") === "1")); }
      });
    });
  }

  /* ================= Khung trang ================= */
  var section;
  var st = { zones: [], errors: [], status: {}, sel: {}, q: "", conn: "", loaded: false, ready: false, loadingStatus: false, opt: null };

  function mount() {
    var nav = $("#nav"), scroll = $(".scroll");
    if (!nav || !scroll || $("#view-shield")) return;
    var css = document.createElement("style");
    css.textContent =
      ".sh-row{display:flex;gap:9px;flex-wrap:wrap;align-items:center}.sh-muted{color:var(--muted);font-size:.76rem}" +
      ".sh-mono{font-family:'IBM Plex Mono',monospace;font-size:.76rem;word-break:break-all}" +
      ".sh-opts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 22px}@media (max-width:820px){.sh-opts{grid-template-columns:minmax(0,1fr)}}" +
      ".sh-chk{display:flex;gap:10px;align-items:flex-start;cursor:pointer;font-size:.82rem}.sh-chk input{margin-top:3px;accent-color:var(--accent)}.sh-chk b{display:block;font-weight:600}.sh-chk span{display:block;color:var(--muted);font-size:.74rem;line-height:1.45;margin-top:2px}" +
      ".sh-tbl{max-height:600px;overflow:auto}.sh-tbl thead th{position:sticky;top:0;z-index:1}" +
      ".sh-tags{display:flex;gap:4px;flex-wrap:wrap}.sh-off{background:var(--raised)!important;color:var(--muted)!important}" +
      ".sh-spin{width:13px;height:13px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;display:inline-block;animation:shspin .7s linear infinite;vertical-align:-2px}@keyframes shspin{to{transform:rotate(360deg)}}" +
      ".sh-modal-back{position:fixed;inset:0;background:rgba(3,6,14,.65);display:grid;place-items:center;z-index:70;padding:16px}.sh-modal{width:min(520px,100%);max-height:92vh;display:flex;flex-direction:column}.sh-modal.sh-wide{width:min(980px,100%)}.sh-mbody{overflow:auto}" +
      ".sh-danger{color:var(--crit)!important}.sh-danger:hover{border-color:var(--crit)!important}" +
      ".sh-bad{background:var(--crit-soft)!important;border-color:#5a2328!important;color:var(--crit)!important}.sh-bad svg{color:var(--crit)!important}" +
      ".sh-warn{background:var(--warn-soft)!important;border-color:#5a4512!important;color:var(--warn)!important}.sh-warn svg{color:var(--warn)!important}" +
      ".sh-iss{font-size:.74rem;line-height:1.5}.sh-iss .x{color:var(--crit)}.sh-iss .w{color:var(--warn)}" +
      ".sh-bar{height:6px;background:var(--line);border-radius:99px;overflow:hidden;margin:10px 0}.sh-bar i{display:block;height:100%;background:var(--accent);transition:width .4s}" +
      ".sh-uam{padding:5px 10px!important;font-size:.72rem!important}";
    document.head.appendChild(css);

    var btn = document.createElement("button");
    btn.className = "nav-item";
    btn.setAttribute("data-view", "shield");
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 4 5v6c0 5 3.5 8.5 8 11 4.5-2.5 8-6 8-11V5l-8-3Z"/><path d="m9 12 2 2 4-4"/></svg><span>' + NAME + "</span>";
    var seps = $$(".nav-sep", nav);
    var before = seps.length ? seps[seps.length - 1] : null;
    if (before) nav.insertBefore(btn, before); else nav.appendChild(btn);

    section = document.createElement("section");
    section.id = "view-shield";
    section.className = "page wide";
    section.hidden = true;
    scroll.appendChild(section);

    nav.addEventListener("click", function (e) {
      var b = e.target.closest(".nav-item");
      if (!b) return;
      if (b.getAttribute("data-view") === "shield") {
        $$("section.page", scroll).forEach(function (s) { if (s !== section) s.hidden = true; });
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
    if (!st.loaded) load(false);
  }

  async function load(refresh) {
    st.loaded = true;
    try {
      var d = await api("GET", "/shield/zones" + (refresh ? "?refresh=1" : ""));
      st.zones = d.zones || [];
      st.errors = d.errors || [];
      st.status = {};
      st.failed = null;
    } catch (e) {
      st.zones = []; st.errors = []; st.failed = e.message;
    }
    st.ready = true;
    st.loadingStatus = st.zones.length > 0;
    render();
    loadStatus(st.zones.map(function (z) { return z.id; }));
  }

  // Đọc rule + Under Attack Mode thật trên Cloudflare, theo lô 20 domain
  async function loadStatus(ids) {
    if (!ids.length) return;
    st.loadingStatus = true;
    var groups = chunk(ids, 20);
    for (var i = 0; i < groups.length; i++) {
      try {
        var d = await api("POST", "/shield/status", { zoneIds: groups[i] });
        (d.items || []).forEach(function (it) { st.status[it.zoneId] = it; });
      } catch (e) {
        groups[i].forEach(function (id) { st.status[id] = { zoneId: id, rulesOk: false, rulesError: e.message, managed: {}, levelOk: false }; });
      }
      if (!section.hidden) rows();
    }
    st.loadingStatus = false;
    if (!section.hidden) rows();
  }

  function options() {
    var rules = {};
    RULES.forEach(function (r) { var cb = $("#sh-r-" + r[0], section); rules[r[0]] = !!(cb && cb.checked); });
    var ta = $("#sh-login", section);
    return { rules: rules, loginPaths: ta ? ta.value : "" };
  }
  function keepOptions() { if ($("#sh-login", section)) st.opt = options(); }

  function render() {
    keepOptions();
    var head = '<div style="margin-bottom:16px"><h2 style="font-size:1.25rem">' + NAME + '</h2><p class="sh-muted" style="margin:6px 0 0;max-width:86ch">' +
      T("Áp một bộ rule Cloudflare chống DDoS và quét lỗ hổng cho nhiều domain cùng lúc, và bật/tắt Under Attack Mode ngay tại đây. Raccoon chỉ thêm rule của mình — rule bạn tự viết trên Cloudflare được giữ nguyên.") + "</p></div>";
    if (!st.ready) {
      section.innerHTML = head + '<div style="padding:36px;text-align:center;color:var(--muted)">' + SPIN + "</div>";
      return;
    }
    if (st.failed) { section.innerHTML = head + '<div class="note sh-bad">' + ICON_INFO + "<div>" + esc(st.failed) + "</div></div>"; return; }
    if (!st.zones.length && !(st.errors || []).length) {
      section.innerHTML = head + '<div class="note">' + ICON_INFO + "<div>" + T("Chưa có kết nối Cloudflare nào. Thêm kết nối ở mục “Điều hướng & Canonical” › Kết nối Cloudflare trước.") + "</div></div>";
      return;
    }
    var o = st.opt || { rules: {}, loginPaths: "" };
    var connNames = {};
    st.zones.forEach(function (z) { connNames[z.connId] = z.connName; });
    section.innerHTML = head +
      (st.errors || []).map(function (e) { return '<div class="note sh-bad" style="margin-bottom:10px">' + ICON_INFO + "<div><b>" + esc(e.connName) + "</b>: " + esc(e.error) + "</div></div>"; }).join("") +
      '<div class="note" style="margin-bottom:14px">' + ICON_INFO + "<div><b>" + T("Đang bị tấn công?") + "</b> " + T("Tick domain → áp bộ rule (ít nhất “Cho bot tìm kiếm đi qua”) → bấm Bật ở cột Under Attack Mode. Khi yên thì bấm Tắt đi.") + "</div></div>" +
      '<div class="panel" style="margin-bottom:16px"><div class="phead"><div><h2>' + T("Bộ rule") + "</h2><p>" + T("Chọn loại rule sẽ áp cho các domain đã tick ở bảng bên dưới. Bỏ tick một loại rồi áp dụng = gỡ loại đó khỏi domain.") + "</p></div></div>" +
        '<div class="pbody"><div class="sh-opts">' +
          RULES.map(function (r) {
            var on = st.opt ? !!o.rules[r[0]] : r[4];
            return '<label class="sh-chk"><input type="checkbox" id="sh-r-' + r[0] + '"' + (on ? " checked" : "") + "><div><b>" + T(r[1]) + "</b><span>" + T(r[2]) + "</span></div></label>";
          }).join("") + "</div>" +
          '<label class="fld" style="margin-top:16px"><span>' + T("Link đăng nhập riêng (tùy chọn)") + '</span><textarea class="inp mono" id="sh-login" rows="2" placeholder="/voday&#10;domain.com /quan-tri">' + esc(o.loginPaths || "") + "</textarea></label>" +
          '<div class="sh-muted" style="margin-top:6px">' + T("Mỗi dòng: /duong-dan (áp cho mọi domain đã tick) hoặc domain.com /duong-dan. Để trống = giữ link đã lưu của từng domain.") + "</div>" +
          '<div class="sh-muted" style="margin-top:10px">' + T("Bộ rule này viết cho web WordPress. Web loại khác chỉ nên dùng “Cho bot tìm kiếm đi qua”.") + " " + T("Token Cloudflare cần thêm quyền: Zone → Zone WAF → Edit (tạo rule) và Zone → Zone Settings → Edit (Under Attack Mode). Vào tab Kết nối Cloudflare để đổi token.") + "</div>" +
        "</div></div>" +
      '<div class="panel"><div class="phead" style="align-items:center"><div class="sh-row">' +
          '<input class="inp" id="sh-q" placeholder="' + T("Lọc tên miền…") + '" style="width:220px" value="' + esc(st.q) + '">' +
          '<select class="inp" id="sh-c" style="width:auto"><option value="">' + T("Mọi kết nối") + "</option>" +
            Object.keys(connNames).map(function (id) { return '<option value="' + esc(id) + '"' + (st.conn === id ? " selected" : "") + ">" + esc(connNames[id]) + "</option>"; }).join("") + "</select>" +
          '<button class="btn ghost" id="sh-reload">' + T("Tải lại") + "</button></div>" +
        '<div class="sh-row"><span class="sh-muted" id="sh-selinfo"></span>' +
          '<button class="btn ghost sh-danger" id="sh-remove">' + T("Gỡ rule của Raccoon") + "</button>" +
          '<button class="btn primary" id="sh-apply">' + T("Xem trước & áp dụng") + "</button></div></div>" +
        '<div class="pbody" style="padding:0"><div class="tbl-wrap sh-tbl" style="border:0;border-radius:0"><table><thead><tr>' +
          '<th style="width:34px"><input type="checkbox" id="sh-all"></th><th>' + T("Tên miền") + "</th><th>" + T("Tài khoản CF") + "</th><th>" + T("Gói") + "</th><th>" + T("Rule của Raccoon") + "</th><th>" + T("Custom rule") + "</th><th>Under Attack Mode</th></tr></thead>" +
          '<tbody id="sh-rows"></tbody></table></div></div></div>';

    $("#sh-q", section).oninput = function () { st.q = this.value; rows(); };
    $("#sh-c", section).onchange = function () { st.conn = this.value; rows(); };
    $("#sh-reload", section).onclick = function () { st.sel = {}; st.ready = false; render(); load(true); };
    $("#sh-all", section).onchange = function () { var on = this.checked; shown().forEach(function (z) { if (on) st.sel[z.id] = true; else delete st.sel[z.id]; }); rows(); };
    $("#sh-apply", section).onclick = startApply;
    $("#sh-remove", section).onclick = startRemove;
    $("#sh-rows", section).addEventListener("click", function (e) {
      var u = e.target.closest("[data-uam]");
      if (u) toggleUam(u.getAttribute("data-uam"), u.getAttribute("data-on") === "1");
    });
    $("#sh-rows", section).addEventListener("change", function (e) {
      var cb = e.target.closest("[data-z]");
      if (!cb) return;
      if (cb.checked) st.sel[cb.getAttribute("data-z")] = true; else delete st.sel[cb.getAttribute("data-z")];
      selInfo();
    });
    rows();
  }

  function shown() {
    var q = st.q.trim().toLowerCase();
    return st.zones.filter(function (z) { return (!q || z.name.indexOf(q) >= 0) && (!st.conn || z.connId === st.conn); });
  }
  function selected() { return st.zones.filter(function (z) { return st.sel[z.id]; }); }
  function selInfo() {
    var el = $("#sh-selinfo", section);
    var n = selected().length;
    if (el) el.textContent = n ? T("Đã chọn") + ": " + n : "";
  }

  function rows() {
    var body = $("#sh-rows", section);
    if (!body) return;
    var list = shown();
    body.innerHTML = list.length ? list.map(function (z) {
      var s = st.status[z.id];
      var rulesCell, countCell, uamCell;
      if (!s) {
        rulesCell = countCell = uamCell = '<span class="sh-muted">' + (st.loadingStatus ? SPIN : "…") + "</span>";
      } else {
        if (!s.rulesOk) {
          rulesCell = '<span class="badge b-crit" title="' + esc(M(s.rulesError) || "") + '">' + T("Không đọc được") + "</span>";
          countCell = '<span class="sh-muted">—</span>';
        } else {
          var keys = Object.keys(s.managed || {});
          rulesCell = keys.length ? '<div class="sh-tags">' + RULES.filter(function (r) { return r[0] in s.managed; }).map(function (r) {
            return '<span class="badge ' + (s.managed[r[0]] ? "b-ok" : "sh-off") + '">' + T(r[3]) + "</span>";
          }).join("") + "</div>" : '<span class="sh-muted">' + T("Chưa có") + "</span>";
          countCell = '<span class="tnum' + (s.customCount >= s.limit ? " sh-danger" : "") + '">' + s.customCount + " / " + s.limit + "</span>";
        }
        if (!s.levelOk) {
          uamCell = '<span class="badge b-crit" title="' + esc(M(s.levelError) || "") + '">' + T("Không đọc được") + "</span>";
        } else if (s.uam) {
          uamCell = '<div class="sh-row"><span class="badge b-warn">' + T("BẬT") + '</span><button class="btn ghost sh-uam" data-uam="' + esc(z.id) + '" data-on="0">' + T("Tắt đi") + "</button></div>";
        } else {
          uamCell = '<div class="sh-row"><span class="sh-muted">' + T("Tắt") + '</span><button class="btn ghost sh-uam" data-uam="' + esc(z.id) + '" data-on="1">' + T("Bật") + "</button></div>";
        }
      }
      return '<tr><td><input type="checkbox" data-z="' + esc(z.id) + '"' + (st.sel[z.id] ? " checked" : "") + '></td>' +
        '<td><b class="sh-mono" style="font-size:.8rem">' + esc(z.name) + "</b>" + (z.status !== "active" ? ' <span class="badge b-warn">' + esc(z.status) + "</span>" : "") + "</td>" +
        '<td class="sh-muted">' + esc(z.connName) + '</td><td class="sh-muted">' + esc(String(z.plan || "").replace(/ Website$/i, "")) + "</td>" +
        "<td>" + rulesCell + "</td><td>" + countCell + "</td><td>" + uamCell + "</td></tr>";
    }).join("") : '<tr><td colspan="7" class="sh-muted" style="text-align:center;padding:24px">' + T("Không có mục khớp") + "</td></tr>";
    var all = $("#sh-all", section);
    if (all) all.checked = list.length > 0 && list.every(function (z) { return st.sel[z.id]; });
    selInfo();
  }

  /* ================= Xem trước & áp dụng ================= */
  function opLabel(c) {
    var name = T(SHORT[c.key] || c.key);
    if (c.op === "add") return '<span class="badge b-ok">+ ' + name + "</span>";
    if (c.op === "update") return '<span class="badge b-info">~ ' + name + "</span>";
    if (c.op === "remove") return '<span class="badge b-crit">− ' + name + "</span>";
    return '<span class="badge sh-off">= ' + name + "</span>";
  }
  function notesHtml(r) {
    var out = (r.issues || []).map(function (m) { return '<div class="x">' + esc(M(m)) + "</div>"; })
      .concat((r.warnings || []).map(function (m) { return '<div class="w">' + esc(M(m)) + "</div>"; }));
    if (r.ips && r.ips.length) out.push('<div class="sh-muted">' + T("IP server gốc được loại trừ:") + " " + esc(r.ips.join(", ")) + "</div>");
    if (r.loginPaths && r.loginPaths.length) out.push('<div class="sh-muted">' + T("Link đăng nhập riêng:") + " " + esc(r.loginPaths.join(", ")) + "</div>");
    if (r.otherRules && r.otherRules.length) out.push('<div class="sh-muted">' + T("Rule khác của domain (giữ nguyên):") + " " + esc(r.otherRules.join(" · ")) + "</div>");
    return '<div class="sh-iss">' + out.join("") + "</div>";
  }
  function planTable(rowsData) {
    return '<div class="tbl-wrap" style="max-height:52vh;overflow:auto"><table><thead><tr><th>' + T("Tên miền") + "</th><th>" + T("Thay đổi") + "</th><th>" + T("Ghi chú") + "</th></tr></thead><tbody>" +
      rowsData.map(function (r) {
        return '<tr><td><b class="sh-mono" style="font-size:.8rem">' + esc(r.name) + "</b></td><td><div class=\"sh-tags\">" + (r.changes || []).map(opLabel).join("") + "</div></td><td>" + notesHtml(r) + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  async function runBatches(path, ids, extra, onProgress) {
    var groups = chunk(ids, 10), out = [];
    for (var i = 0; i < groups.length; i++) {
      var d = await api("POST", path, Object.assign({ zoneIds: groups[i] }, extra || {}));
      out = out.concat(d.rows || []);
      if (onProgress) onProgress(out.length, ids.length, d);
    }
    return out;
  }
  function progressHtml(text) { return '<div class="sh-muted">' + SPIN + " " + esc(text) + '</div><div class="sh-bar"><i style="width:0%"></i></div>'; }
  function setBar(box, done, total) { var i = $(".sh-bar i", box); if (i) i.style.width = Math.round((done / Math.max(total, 1)) * 100) + "%"; }

  async function startApply() {
    var sel = selected();
    if (!sel.length) return toast(T("Chọn ít nhất 1 domain"));
    var opt = options();
    var ids = sel.map(function (z) { return z.id; });
    var back = modal(T("Xem trước"), progressHtml(T("Đang đọc hiện trạng trên Cloudflare…")), true);
    var box = $(".sh-mbody", back);
    var bad = [];
    var plan;
    try {
      plan = await runBatches("/shield/preview", ids, { options: opt }, function (done, total, d) { setBar(box, done, total); bad = d.badLoginLines || bad; });
    } catch (e) {
      box.innerHTML = '<div class="note sh-bad">' + ICON_INFO + "<div>" + esc(e.message) + '</div></div><div class="sh-row" style="justify-content:flex-end;margin-top:16px"><button class="btn ghost" data-x="0">' + T("Đóng") + "</button></div>";
      $("[data-x]", box).onclick = back.close;
      return;
    }
    var okRows = plan.filter(function (r) { return !(r.issues || []).length; });
    var change = okRows.filter(function (r) { return !r.unchanged; });
    var same = okRows.length - change.length, fail = plan.length - okRows.length;
    box.innerHTML =
      '<div class="sh-row" style="margin-bottom:12px"><span class="badge b-ok">' + change.length + " " + T("sẽ thay đổi") + '</span><span class="badge sh-off">' + same + " " + T("đã đúng, bỏ qua") + "</span>" +
        (fail ? '<span class="badge b-crit">' + fail + " " + T("không áp được") + "</span>" : "") + "</div>" +
      (bad.length ? '<div class="note sh-warn" style="margin-bottom:12px">' + ICON_INFO + "<div>" + T("Dòng link đăng nhập không hợp lệ, đã bỏ qua:") + " " + esc(bad.join(" · ")) + "</div></div>" : "") +
      planTable(plan) +
      '<div class="sh-row" style="justify-content:flex-end;margin-top:16px"><button class="btn ghost" data-x="0">' + T("Hủy") + "</button>" +
        '<button class="btn primary" data-x="1"' + (change.length ? "" : " disabled") + ">" + T("Áp dụng cho") + " " + change.length + " " + T("domain") + "</button></div>";
    $('[data-x="0"]', box).onclick = back.close;
    $('[data-x="1"]', box).onclick = function () { doApply(back, "/shield/apply", change.map(function (r) { return r.zoneId; }), { options: opt }); };
  }

  async function doApply(back, path, ids, extra) {
    var box = $(".sh-mbody", back);
    $(".phead h2", back).textContent = T("Đang áp dụng…");
    box.innerHTML = progressHtml(T("Đang áp dụng…"));
    var res;
    try {
      res = await runBatches(path, ids, extra, function (done, total) { setBar(box, done, total); });
    } catch (e) {
      res = null;
      box.innerHTML = '<div class="note sh-bad">' + ICON_INFO + "<div>" + esc(e.message) + "</div></div>";
    }
    if (res) {
      var ok = res.filter(function (r) { return r.ok; }).length;
      $(".phead h2", back).textContent = T("Kết quả");
      box.innerHTML = '<div class="sh-row" style="margin-bottom:12px"><span class="badge b-ok">' + ok + " " + T("thành công") + "</span>" +
        (res.length - ok ? '<span class="badge b-crit">' + (res.length - ok) + " " + T("lỗi") + "</span>" : "") + "</div>" +
        planTable(res) + '<div class="sh-muted" style="margin-top:12px">' + T("Cloudflare thường áp dụng trong vòng 1 phút. Nên mở thử trang chủ, một bài viết và trang đăng nhập của vài domain để kiểm tra.") + "</div>";
    }
    box.insertAdjacentHTML("beforeend", '<div class="sh-row" style="justify-content:flex-end;margin-top:16px"><button class="btn primary" data-x="0">' + T("Đóng") + "</button></div>");
    $('[data-x="0"]', box).onclick = back.close;
    ids.forEach(function (id) { delete st.status[id]; });
    rows();
    loadStatus(ids);
  }

  async function startRemove() {
    var sel = selected();
    if (!sel.length) return toast(T("Chọn ít nhất 1 domain"));
    var ok = await confirmBox("<p>" + T("Gỡ toàn bộ rule do Raccoon tạo trên") + " <b>" + sel.length + "</b> " + T("domain") + "?</p><p class=\"sh-muted\">" + T("Rule bạn tự viết trên Cloudflare vẫn giữ nguyên.") + "</p>", T("Gỡ rule của Raccoon"), true);
    if (!ok) return;
    var back = modal(T("Đang áp dụng…"), "", true);
    doApply(back, "/shield/remove", sel.map(function (z) { return z.id; }), null);
  }

  /* ================= Under Attack Mode ================= */
  async function toggleUam(zoneId, on) {
    var z = st.zones.filter(function (x) { return x.id === zoneId; })[0];
    if (!z) return;
    var s = st.status[zoneId] || {};
    var html = on
      ? "<p>" + T("Bật Under Attack Mode cho") + " <b>" + esc(z.name) + "</b>?</p><p class=\"sh-muted\">" + T("Mọi khách vào web sẽ thấy màn kiểm tra của Cloudflare vài giây. Chỉ nên bật khi web đang bị tấn công.") + "</p>" +
        (s.rulesOk && !(s.managed && s.managed.bots) ? '<div class="note sh-warn" style="margin-top:10px">' + ICON_INFO + "<div>" + T("Domain này chưa có rule “Cho bot tìm kiếm đi qua” — Googlebot cũng sẽ bị chặn trong lúc bật.") + "</div></div>" : "")
      : "<p>" + T("Tắt Under Attack Mode cho") + " <b>" + esc(z.name) + "</b>?</p>";
    if (!(await confirmBox(html, on ? T("Bật") : T("Tắt đi"), false))) return;
    try {
      var r = await api("POST", "/shield/uam", { zoneId: zoneId, on: on });
      if (st.status[zoneId]) { st.status[zoneId].uam = r.uam; st.status[zoneId].level = r.level; st.status[zoneId].levelOk = true; }
      toast(r.uam ? T("Đã bật Under Attack Mode") : T("Đã tắt Under Attack Mode"));
    } catch (e) { toast(e.message); }
    rows();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();
