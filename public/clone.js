/* Raccoon — module "Clone & 301"
 * Clone droplet WordPress sang domain mới + 301 domain cũ, xoá droplet có kiểm tra an toàn (DigitalOcean + Cloudflare).
 * Tự chèn mục menu + trang (giống module DNS); không sửa _app.js / defense.js. Song ngữ theo localStorage "rc_lang".
 */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  function LANG() { try { return localStorage.getItem("rc_lang") === "en" ? "en" : "vi"; } catch (e) { return "vi"; } }
  function L(vi, en) { return LANG() === "en" ? en : vi; }
  function M(o) { return o && typeof o === "object" ? L(o.vi, o.en) : o; }

  async function api(method, path, body) {
    var res;
    try {
      res = await fetch("/api/defense/clone" + path, {
        method: method, headers: Object.assign({ "x-rc-lang": LANG(), accept: "application/json" }, body ? { "content-type": "application/json" } : {}),
        body: body ? JSON.stringify(body) : undefined, credentials: "same-origin",
      });
    } catch (e) { throw new Error(L("Lỗi mạng", "Network error")); }
    var d = await res.json().catch(function () { return {}; });
    if (res.status === 401) throw new Error(L("Cần đăng nhập để dùng tính năng này.", "Please log in to use this feature."));
    if (!res.ok) throw new Error(d.error || "HTTP " + res.status);
    return d;
  }
  var toastT;
  function toast(m) {
    var el = $("#toast"); if (!el) { alert(m); return; }
    el.textContent = m; el.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove("show"); }, 3200);
  }
  var INFO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>';
  var SPIN = '<span class="cl-spin"></span>';
  function note(html, cls) { return '<div class="note ' + (cls || "") + '" style="margin-bottom:10px">' + INFO + "<div>" + html + "</div></div>"; }
  function loading(t) { return '<div style="padding:26px;text-align:center;color:var(--muted)">' + SPIN + " " + (t || "") + "</div>"; }
  function usd(n) { return n == null ? "?" : (Math.round(n * 100) / 100) + " USD"; }
  function time(t) { try { return new Date(t).toLocaleString(LANG() === "en" ? "en-GB" : "vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); } catch (e) { return t; } }
  function modal(title) {
    var b = document.createElement("div"); b.className = "cl-back";
    b.innerHTML = '<div class="panel cl-modal"><div class="phead"><h2>' + esc(title) + '</h2></div><div class="pbody cl-mbody"></div></div>';
    document.body.appendChild(b); b.box = $(".cl-mbody", b); b.close = function () { b.remove(); }; return b;
  }
  function chk(id, on, title, sub) { return '<label class="cl-chk"><input type="checkbox" id="' + id + '"' + (on ? " checked" : "") + "><span><b>" + title + "</b>" + (sub ? "<i>" + sub + "</i>" : "") + "</span></label>"; }
  // Ô gõ lại để xác nhận: 1 máy → tên máy, nhiều máy → số lượng
  function typed(names) {
    return '<label class="fld" style="margin-top:12px"><span>' + (names.length === 1
      ? L("Gõ lại tên droplet để xác nhận xoá: ", "Type the droplet name to confirm deletion: ") + '<b class="cl-mono">' + esc(names[0]) + "</b>"
      : L("Gõ số lượng droplet sẽ xoá để xác nhận: ", "Type the number of droplets to delete: ") + "<b>" + names.length + "</b>") + '</span><input class="inp" id="cl-typed" autocomplete="off"></label>';
  }

  var section, timer;
  var st = { tab: "run", cfg: null, err: null, form: { mode: "both", text: "", deleteSource: false, keepSnap: true, rename: true }, jobs: null, open: {}, drops: null, dropErr: null, sel: {}, q: "", log: null };
  // Hai mục menu dùng chung một trang: "Clone & 301" và "Tạo web mới"
  st.page = "clone"; st.forms = { clone: st.form, wp: { mode: "wp", text: "" } };
  function go(p) { if (st.page === p) return; keep(); st.page = p; st.form = st.forms[p]; st.tab = "run"; }
  var MODES = [["both", "Clone + 301", "Clone + 301"], ["clone", "Chỉ clone", "Clone only"], ["redirect", "Chỉ 301", "301 only"], ["sub", "Subdomain", "Subdomain"], ["wp", "Tạo web mới", "New site"]];

  function mount() {
    var nav = $("#nav"), scroll = $(".scroll");
    if (!nav || !scroll || $("#view-clone")) return;
    var css = document.createElement("style");
    css.textContent = ".cl-row{display:flex;gap:9px;flex-wrap:wrap;align-items:center}#view-clone a,.cl-mbody a{color:var(--accent)}.cl-mbody .tbl-wrap{margin-bottom:12px}.cl-end{justify-content:flex-end;margin-top:16px}.cl-muted{color:var(--muted);font-size:.76rem}.cl-mono{font-family:'IBM Plex Mono',monospace;font-size:.76rem;word-break:break-all}" +
      ".cl-tabs{display:flex;gap:4px;flex-wrap:wrap;border-bottom:1px solid var(--line);margin-bottom:16px}.cl-tabs button{background:none;border:0;border-bottom:2px solid transparent;color:var(--muted);padding:9px 12px;cursor:pointer;font:inherit;font-size:.84rem}.cl-tabs button.on{color:var(--fg,inherit);border-color:var(--accent);font-weight:600}" +
      ".cl-seg{display:inline-flex;border:1px solid var(--line);border-radius:9px;overflow:hidden}.cl-seg button{background:none;border:0;color:var(--muted);padding:8px 14px;cursor:pointer;font:inherit;font-size:.82rem}.cl-seg button.on{background:var(--accent);color:#04121f;font-weight:600}" +
      ".cl-chk{display:flex;gap:10px;align-items:flex-start;cursor:pointer;font-size:.82rem;margin-top:10px}.cl-chk input{margin-top:3px;accent-color:var(--accent)}.cl-chk b{display:block;font-weight:600}.cl-chk i{display:block;font-style:normal;color:var(--muted);font-size:.74rem;line-height:1.45;margin-top:2px}" +
      ".cl-spin{width:13px;height:13px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;display:inline-block;animation:clspin .7s linear infinite;vertical-align:-2px}@keyframes clspin{to{transform:rotate(360deg)}}" +
      ".cl-back{position:fixed;inset:0;background:rgba(3,6,14,.65);display:grid;place-items:center;z-index:70;padding:16px}.cl-modal{width:min(880px,100%);max-height:92vh;display:flex;flex-direction:column}.cl-mbody{overflow:auto}" +
      ".cl-bad{background:var(--crit-soft)!important;border-color:#5a2328!important;color:var(--crit)!important}.cl-warn{background:var(--warn-soft)!important;border-color:#5a4512!important;color:var(--warn)!important}.cl-danger{color:var(--crit)!important}" +
      ".cl-item{border:1px solid var(--line);border-radius:10px;margin-top:8px}.cl-item>button{width:100%;display:flex;gap:10px;align-items:center;background:none;border:0;color:inherit;font:inherit;font-size:.82rem;text-align:left;padding:10px 12px;cursor:pointer}.cl-item>button span:nth-child(2){flex:1;min-width:0;word-break:break-word}" +
      ".cl-steps{margin:0;padding:0 12px 10px 38px;list-style:none;font-size:.78rem;line-height:1.7;overflow-wrap:anywhere}.cl-steps time{color:var(--muted);margin-right:8px;font-size:.72rem}.cl-steps .err{color:var(--crit)}.cl-steps .warn{color:var(--warn)}.cl-steps .ok{color:var(--ok,#34d399)}" +
      ".cl-tbl{max-height:560px;overflow:auto}.cl-tbl thead th{position:sticky;top:0;z-index:1}.cl-l{font-size:.76rem;line-height:1.5}.cl-l .e{color:var(--crit)}.cl-l .w{color:var(--warn)}" +
      "@media (max-width:700px){.cl-stack thead{display:none}.cl-stack tr{display:block;border-bottom:1px solid var(--line);padding:6px 0}.cl-stack td{display:block;border:0;padding:3px 10px}.cl-seg{display:flex}.cl-seg button{flex:1;padding:8px 6px}}";
    document.head.appendChild(css);
    var btn = document.createElement("button");
    btn.className = "nav-item"; btn.setAttribute("data-view", "clone");
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><span>Clone &amp; 301</span>';
    var after = $('.nav-item[data-view="dns"]', nav) || $('.nav-item[data-view="shield"]', nav);
    if (after) nav.insertBefore(btn, after.nextSibling); else nav.appendChild(btn);
    var btn2 = document.createElement("button");
    btn2.className = "nav-item"; btn2.setAttribute("data-view", "newsite");
    btn2.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M12 12v5M9.5 14.5h5"/></svg><span></span>';
    var name2 = function () { $("span", btn2).textContent = L("Tạo web mới", "New site"); }; name2();
    nav.insertBefore(btn2, btn.nextSibling);
    section = document.createElement("section");
    section.id = "view-clone"; section.className = "page wide"; section.hidden = true; scroll.appendChild(section);
    nav.addEventListener("click", function (e) {
      var b = e.target.closest(".nav-item"); if (!b) return;
      if (b === btn || b === btn2) {
        $$("section.page", scroll).forEach(function (s) { if (s !== section) s.hidden = true; });
        $$(".nav-item", nav).forEach(function (x) { x.classList.toggle("active", x === b); });
        go(b === btn2 ? "wp" : "clone"); section.hidden = false; open();
      } else section.hidden = true;
    });
    ["#lang-toggle", "#login-lang"].forEach(function (id) { var el = $(id); if (el) el.addEventListener("click", function () { setTimeout(function () { name2(); if (!section.hidden) render(); }, 0); }); });
  }

  async function open() {
    render();
    try { st.cfg = await api("GET", "/config"); st.err = null; } catch (e) { st.err = e.message; }
    render(); loadJobs();
  }
  async function loadJobs() {
    try { st.jobs = (await api("GET", "/jobs")).jobs; } catch (e) { if (!st.jobs) st.jobs = []; }
    renderJobs(); poll();
  }
  function poll() {
    clearTimeout(timer);
    if ((st.jobs || []).some(function (j) { return j.status === "running"; })) timer = setTimeout(function () { if (section.hidden || document.hidden) poll(); else loadJobs(); }, 5000);
  }

  function keep() {
    var t = $("#cl-text", section); if (!t) return;
    st.form.text = t.value;
    if ($("#cl-del", section)) { st.form.deleteSource = $("#cl-del", section).checked; st.form.keepSnap = $("#cl-keep", section).checked; }
    if ($("#cl-idx", section)) st.form.index = $("#cl-idx", section).checked;
    if ($("#cl-ren", section)) st.form.rename = $("#cl-ren", section).checked;
  }
  function render() {
    if (!section) return;
    keep();
    var wp = st.page === "wp";
    var head = '<div style="margin-bottom:14px"><h2 style="font-size:1.25rem">' + (wp ? L("Tạo web mới", "New site") : "Clone &amp; 301") + '</h2><p class="cl-muted" style="margin:6px 0 0;max-width:86ch">' +
      (wp ? L("Tạo web WordPress trống cho domain mới: Raccoon tạo droplet, trỏ DNS, cài WordPress và SSL. Trên Telegram: ", "Create a blank WordPress site for a new domain: Raccoon creates the droplet, sets DNS and installs WordPress with SSL. On Telegram: ") + '<code>/wp domain-a.com</code>' : L("Clone web WordPress sang domain mới trên droplet riêng, chuyển 301 domain cũ, và xoá droplet không dùng nữa.", "Clone a WordPress site to a new domain on its own droplet, 301 the old domain, and delete droplets you no longer need.")) + "</p></div>";
    if (st.err) { section.innerHTML = head + note(esc(st.err), "cl-bad"); return; }
    if (!st.cfg) { section.innerHTML = head + loading(); return; }
    var tabs = wp ? [["run", L("Tạo web", "Create")], ["cfg", L("Cài đặt", "Settings")]] : [["run", L("Clone & 301", "Clone & 301")], ["drops", "Droplet"], ["log", L("Nhật ký", "Log")], ["cfg", L("Cài đặt", "Settings")]];
    section.innerHTML = head + '<div class="cl-tabs">' + tabs.map(function (t) { return '<button data-t="' + t[0] + '"' + (st.tab === t[0] ? ' class="on"' : "") + ">" + esc(t[1]) + "</button>"; }).join("") + '</div><div id="cl-main"></div>';
    $$(".cl-tabs button", section).forEach(function (b) { b.onclick = function () { keep(); st.tab = b.getAttribute("data-t"); if (st.tab === "log") st.log = null; render(); }; });
    ({ run: tabRun, drops: tabDrops, log: tabLog, cfg: wp ? tabWpCfg : tabCfg })[st.tab]($("#cl-main", section));
  }
  var needToken = function () { return note(L("Chưa có token DigitalOcean. Thêm ở Clone &amp; 301 › Cài đặt trước.", "No DigitalOcean token yet. Add it in Clone &amp; 301 › Settings first."), "cl-warn"); };

  function cmdBox(c) { return '<div class="cl-row" style="margin-top:8px;flex-wrap:nowrap;align-items:flex-start"><code class="cl-mono cl-cmd" style="flex:1;min-width:0">' + esc(c) + '</code><button class="btn ghost" data-copy="' + esc(c) + '">' + L("Chép", "Copy") + "</button></div>"; }
  function bindCopy(box) {
    $$("[data-copy]", box).forEach(function (x) { x.onclick = async function () { try { await navigator.clipboard.writeText(x.getAttribute("data-copy")); toast(L("Đã chép", "Copied")); } catch (e) { var r = document.createRange(); r.selectNodeContents($(".cl-cmd", x.parentNode)); getSelection().removeAllRanges(); getSelection().addRange(r); toast(L("Bấm Ctrl+C để chép", "Press Ctrl+C to copy")); } }; });
  }

  /* ---------- Clone & 301 ---------- */
  function tabRun(box) {
    var f = st.form, m = f.mode;
    var desc = {
      both: L("Chụp snapshot → tạo droplet mới → trỏ DNS → chờ web đích trả 200 → 301 domain cũ (cả www).", "Snapshot → new droplet → DNS → wait for the target to return 200 → 301 the old domain (www too)."),
      clone: L("Tạo bản sao chạy trên domain đích. Domain nguồn giữ nguyên.", "Creates a copy on the target domain. The source is untouched."),
      redirect: L("Đặt 301 nguồn → đích (cả www) và bật proxy cho nguồn. Không tạo máy.", "Sets a 301 source → target (www too) and turns on the source's proxy. No server is created."),
      sub: L("Đổi tên web ngay trên droplet đang chạy, không tạo máy mới, không tốn thêm tiền: DNS → sửa máy qua SSH → chờ tên mới trả 200 → 301 tên cũ.", "Renames the site on its current droplet, no new server, no extra cost: DNS → update the server over SSH → wait for 200 → 301 the old name."),
      wp: L("Tạo droplet mới có sẵn WordPress trống cho domain, trỏ DNS và chờ web trả 200. Loại máy chọn ở tab Cài đặt.", "Creates a new droplet with a blank WordPress for the domain, sets DNS and waits for 200. Pick the server size in Settings."),
    }[m];
    box.innerHTML = (m !== "redirect" && !st.cfg.connected ? needToken() : (m === "sub" || m === "wp") && !st.cfg.ssh ? note(L("Cần SSH key. Vào Clone &amp; 301 › Cài đặt bấm Tạo SSH key trước.", "An SSH key is needed. Create it in Clone &amp; 301 › Settings first."), "cl-warn") : "") +
      '<div class="panel"><div class="pbody">' + (m === "wp" ? "" : '<div class="cl-seg">' + MODES.slice(0, 4).map(function (x) { return '<button data-m="' + x[0] + '"' + (m === x[0] ? ' class="on"' : "") + ">" + L(x[1], x[2]) + "</button>"; }).join("") + "</div>") +
      '<p class="cl-muted" style="margin:' + (m === "wp" ? "0 0 10px" : "10px 0") + '">' + desc + '</p><label class="fld"><span>' + (m === "wp" ? L("Mỗi dòng một domain", "One domain per line") : L("Mỗi dòng một cặp: nguồn - đích (có dấu cách hai bên dấu -)", "One pair per line: source - target (with spaces around the -)")) + '</span><textarea class="inp cl-mono" id="cl-text" rows="7" spellcheck="false" placeholder="' + (m === "wp" ? "domain-a.com" : m === "sub" ? "domain-a.com - m.domain-a.com" : "domain-a.com - domain-b.com&#10;domain-c.com - domain-d.com") + '">' + esc(f.text) + "</textarea></label>" +
      (m === "both" ? chk("cl-del", f.deleteSource, L("Xoá droplet nguồn sau khi 301 xong", "Delete the source droplet after the 301"), L("Chỉ xoá khi web đích đã trả 200, 301 chạy đúng và không còn domain nào khác cần máy này.", "Only when the target returns 200, the 301 works and no other domain needs the server.")) +
        '<div id="cl-keepbox" style="margin-left:24px"' + (f.deleteSource ? "" : " hidden") + ">" + chk("cl-keep", f.keepSnap, L("Giữ snapshot dự phòng trước khi xoá", "Keep a backup snapshot before deleting"), L("Dùng luôn snapshot vừa chụp để clone.", "Reuses the snapshot taken for the clone.")) + "</div>" : "") +
      (m === "sub" ? chk("cl-ren", f.rename, L("Đổi tên droplet theo tên mới", "Rename the droplet to match"), L("Nên bật: Raccoon tìm máy theo tên wp-<domain>-seo cho các lần clone sau.", "Recommended: Raccoon finds servers by the name wp-<domain>-seo.").replace(/</g, "&lt;")) : "") +
      (m === "wp" ? "" : chk("cl-idx", f.index, L("Ép index các page của domain đích", "Force-index the target domain's pages"), L("Gửi sang SpeedyIndex sau khi web đích trả 200, tốn 100 token mỗi page. Không gửi domain nguồn.", "Sent to SpeedyIndex once the target returns 200, 100 tokens per page. The source domain is never sent."))) +
      '<div class="cl-row cl-end"><button class="btn primary" id="cl-prev">' + L("Xem trước", "Preview") + '</button></div></div></div><div id="cl-jobs"></div>';
    $$("[data-m]", box).forEach(function (b) { b.onclick = function () { keep(); f.mode = b.getAttribute("data-m"); render(); }; });
    if ($("#cl-del", box)) $("#cl-del", box).onchange = function () { $("#cl-keepbox", box).hidden = !this.checked; };
    $("#cl-prev", box).onclick = preview;
    renderJobs();
  }
  async function preview() {
    keep();
    if (!st.form.text.trim()) return toast(L("Nhập danh sách trước", "Enter the list first"));
    var inp = Object.assign({}, st.form);
    var b = modal(L("Xem trước", "Preview")), p;
    b.box.innerHTML = loading(L("Đang đọc DigitalOcean và Cloudflare…", "Reading DigitalOcean and Cloudflare…"));
    var close = '<button class="btn ghost" data-x>' + L("Đóng", "Close") + "</button>";
    var bind = function () { $$("[data-x]", b.box).forEach(function (x) { x.onclick = b.close; }); };
    try { p = await api("POST", "/preview", inp); } catch (e) { b.box.innerHTML = note(esc(e.message), "cl-bad") + '<div class="cl-row cl-end">' + close + "</div>"; return bind(); }
    var ok = p.rows.filter(function (r) { return !r.issues.length; });
    var sub = p.mode === "sub", clone = p.mode !== "redirect", names = ok.map(function (r) { return r.droplet && r.droplet.name; });
    b.box.innerHTML = '<div class="cl-row" style="margin-bottom:12px"><span class="badge b-ok">' + ok.length + " " + L("dòng chạy được", "ready") + "</span>" +
      (p.rows.length - ok.length ? '<span class="badge b-crit">' + (p.rows.length - ok.length) + " " + L("dòng bị bỏ qua", "skipped") + "</span>" : "") + "</div>" +
      (sub && ok.length ? note("<b>" + L("Không tốn thêm tiền", "No extra cost") + "</b>. " + L("Database và cấu hình web server được sao lưu trong /root của máy trước khi đổi.", "The database and web server config are backed up in /root before the change.")) : "") +
      (p.rows.some(function (r) { return r.needKey; }) ? note(L("Máy chưa cho Raccoon vào: mở Web Console của droplet đó trên DigitalOcean, dán dòng này một lần rồi Xem trước lại.", "The server lacks Raccoon's key: open the droplet's Web Console on DigitalOcean, paste this line once, then preview again.") + cmdBox(p.sshCmd), "cl-warn") : "") +
      (clone && !sub && ok.length ? note("<b>" + L("Chi phí thêm: ", "Added cost: ") + usd(p.monthly) + L("/tháng", "/month") + "</b> (" + p.newDroplets + " droplet)" + (p.deleteSource ? "<br>" + L("Droplet nguồn xoá được thì hết tính tiền máy cũ.", "Source droplets stop billing once deleted.") : "")) : "") +
      (p.idx && ok.length ? note("<b>" + L("Ép index", "Force index") + "</b> · " + L("còn ", "balance ") + (p.idx.balance == null ? "?" : p.idx.balance) + " token<br>" + p.idx.rows.map(function (r) { return esc(r.domain) + ": " + (r.pages == null ? L("chưa ước tính được số page", "page count unknown") : L("khoảng ", "about ") + r.pages + " page, " + r.tokens + " token"); }).join("<br>") + "<br>" + L("Số thật tính lại khi web đích chạy. Vượt " + p.idx.limit + " URL hoặc thiếu token thì không gửi.", "Recounted once the target is live. Nothing is sent over " + p.idx.limit + " URLs or without enough tokens."), p.idx.rows.some(function (r) { return r.tokens > p.idx.balance || r.pages > p.idx.limit; }) ? "cl-warn" : "") : "") +
      p.warnings.map(function (w) { return note(esc(M(w)), "cl-warn"); }).join("") +
      '<div class="tbl-wrap"><table class="cl-stack"><thead><tr><th>' + (p.mode === "wp" ? "Domain" : L("Nguồn → đích", "Source → target")) + "</th>" + (clone ? "<th>" + (sub ? L("Droplet đang chạy và DNS mới", "Current droplet and new DNS") : L("Droplet và DNS mới", "New droplet and DNS")) + "</th>" : "") + "<th>" + L("Ghi chú", "Notes") + "</th></tr></thead><tbody>" +
      p.rows.map(function (r) {
        var d = r.droplet;
        return "<tr><td>" + (p.mode === "wp" ? "" : "<b>" + esc(r.src) + "</b> → ") + "<b>" + esc(r.dst || "?") + "</b>" + (r.kind ? '<div class="cl-muted">' + (r.kind === "sub" ? (p.mode === "wp" ? L("Subdomain của ", "Subdomain of ") : L("Đích: subdomain của ", "Target: subdomain of ")) + esc(r.zone) : p.mode === "wp" ? L("Domain gốc", "Root domain") : L("Đích: domain mới", "Target: new domain")) + "</div>" : "") + (r.hosts ? '<div class="cl-muted">301: ' + r.hosts.map(function (n) { return esc(n) + "/*"; }).join(", ") + " → https://" + esc(r.dst) + "/$1</div>" : "") + "</td>" + (clone ? "<td>" + (d && r.newName ? '<div class="cl-mono">' + (sub ? esc(d.name) + " (" + esc(d.ip) + ")" + (r.rename ? "<br>→ " + esc(r.newName) : "") : esc(r.newName)) + "</div>" + '<div class="cl-mono">' + (r.dns || []).map(function (n) { return "A " + esc(n); }).join("<br>") + '</div><div class="cl-muted">' + esc(d.vcpus + " vCPU · " + d.memory / 1024 + " GB · " + d.disk + " GB · " + d.region) + (d.tags.length ? " · " + esc(d.tags.join(", ")) : "") + "</div>" + (sub ? "" : "<b>" + usd(d.price) + L("/tháng", "/month") + "</b>") : "") + "</td>" : "") +
          '<td class="cl-l">' + r.issues.map(function (i) { return '<div class="e">' + esc(M(i)) + "</div>"; }).join("") + r.warns.map(function (i) { return '<div class="w">' + esc(M(i)) + "</div>"; }).join("") + "</td></tr>";
      }).join("") + "</tbody></table></div>" +
      (p.deleteSource && ok.length ? note(L("Sau khi 301 chạy đúng, các droplet này sẽ bị xoá vĩnh viễn: ", "Once the 301 works, these droplets are permanently deleted: ") + "<b>" + esc(names.join(", ")) + "</b>" + (p.keepSnap ? "" : "<br>" + L("Không giữ snapshot nên không khôi phục được.", "No snapshot is kept, so this cannot be undone.")), "cl-bad") + typed(names) : "") +
      '<div class="cl-row cl-end">' + close + '<button class="btn primary" id="cl-go"' + (ok.length ? "" : " disabled") + ">" + L("Áp dụng cho ", "Apply to ") + ok.length + " " + L("dòng", "lines") + "</button></div>";
    bind(); bindCopy(b.box);
    $("#cl-go", b.box).onclick = async function () {
      var g = this; g.disabled = true; g.innerHTML = SPIN;
      try {
        // Chỉ gửi đúng các dòng vừa xem trước là chạy được
        var j = await api("POST", "/apply", Object.assign({}, inp, { text: ok.map(function (r) { return (r.src ? r.src + " " : "") + r.dst; }).join("\n"), confirm: $("#cl-typed", b.box) ? $("#cl-typed", b.box).value : undefined }));
        b.close(); $("#cl-text", section).value = ""; if ($("#cl-del", section)) $("#cl-del", section).checked = false; started(j);
      } catch (e) { toast(e.message); g.disabled = false; g.textContent = L("Áp dụng", "Apply"); }
    };
  }
  function started(j) {
    toast(L("Đã bắt đầu, có thể rời trang", "Started, you can leave this page"));
    j.items.forEach(function (_, i) { if (j.items.length <= 3) st.open[j.id + ":" + i] = true; });
    st.jobs = [j].concat((st.jobs || []).filter(function (x) { return x.id !== j.id; }));
    st.tab = "run"; render(); poll();
  }
  var ICON = { waiting: "○", running: SPIN, done: '<span style="color:var(--ok,#34d399)">✓</span>', warn: '<span style="color:var(--warn)">!</span>', error: '<span style="color:var(--crit)">✕</span>' };
  function renderJobs() {
    var box = $("#cl-jobs", section); if (!box) return;
    if (!st.jobs) { box.innerHTML = ""; return; }
    var list = st.jobs.filter(function (j) { return (j.mode === "wp") === (st.page === "wp"); });
    if (!list.length) { box.innerHTML = '<p class="cl-muted" style="margin-top:18px">' + L("Chưa có lượt chạy nào.", "No runs yet.") + "</p>"; return; }
    box.innerHTML = '<h3 style="font-size:.95rem;margin:22px 0 10px">' + L("Các lượt chạy", "Runs") + "</h3>" + list.map(function (j) {
      var m = j.kind === "resize" ? L("Đổi cấu hình", "Resize") : j.kind === "delete" ? L("Xoá droplet", "Delete droplets") : (MODES.filter(function (x) { return x[0] === j.mode; })[0] || ["", ""])[LANG() === "en" ? 2 : 1];
      var again = j.kind === "clone" && j.status !== "running" && j.items.some(function (i) { return i.status === "error" || i.status === "warn"; });
      return '<div class="panel" style="margin-bottom:12px"><div class="pbody"><div class="cl-row"><b>' + esc(m) + '</b><span class="cl-muted">' + time(j.createdAt) + " · " + esc(j.by) + "</span>" +
        (j.status === "running" ? '<span class="badge">' + SPIN + " " + L("đang chạy", "running") + "</span>" : "") + (again ? '<button class="btn ghost" data-re="' + esc(j.id) + '" style="margin-left:auto">' + L("Chạy tiếp dòng lỗi", "Resume failed lines") + "</button>" : "") + "</div>" +
        j.items.map(function (i, n) {
          var k = j.id + ":" + n, last = i.log[i.log.length - 1];
          return '<div class="cl-item"><button data-k="' + esc(k) + '" aria-expanded="' + !!st.open[k] + '"><span>' + ICON[i.status] + "</span><span><b>" + (j.kind === "resize" ? esc(i.dst || i.name) + ": " + i.from.vcpus + "-" + i.from.memory / 1024 + " → " + i.to.vcpus + "-" + i.to.memory / 1024 + " GB" : j.kind === "delete" ? esc(i.name) : (i.src ? esc(i.src) + " → " : "") + esc(i.dst)) + "</b>" + (i.ip ? ' <span class="cl-muted">' + esc(i.ip) + "</span>" : "") +
            (!st.open[k] && last ? '<br><span class="cl-muted">' + esc(M(last)) + "</span>" : "") + '</span><span class="cl-muted">' + (st.open[k] ? "▴" : "▾") + "</span></button>" +
            (st.open[k] ? '<ul class="cl-steps">' + i.log.map(function (l) { return '<li class="' + esc(l.lv) + '"><time>' + new Date(l.t).toLocaleTimeString("vi-VN", { hour12: false }) + "</time>" + esc(M(l)) + "</li>"; }).join("") + "</ul>" : "") +
            (j.mode === "wp" && i.status === "done" ? '<div class="cl-row" style="padding:0 12px 12px 38px"><a href="https://' + esc(i.dst) + '/wp-admin" target="_blank" rel="noopener" class="cl-mono">' + esc(i.dst) + '/wp-admin</a><button class="btn ghost" data-pw="' + esc(k) + '">' + L("Lấy mật khẩu", "Get password") + "</button></div>" : "") + "</div>";
        }).join("") + "</div></div>";
    }).join("");
    $$("[data-k]", box).forEach(function (b) { b.onclick = function () { var k = b.getAttribute("data-k"); st.open[k] = !st.open[k]; renderJobs(); }; });
    $$("[data-pw]", box).forEach(function (b) { b.onclick = function () { wpLogin(b.getAttribute("data-pw")); }; });
    $$("[data-re]", box).forEach(function (b) { b.onclick = async function () { b.disabled = true; try { await api("POST", "/jobs/" + encodeURIComponent(b.getAttribute("data-re")) + "/retry"); loadJobs(); } catch (e) { toast(e.message); b.disabled = false; } }; });
  }

  // Mật khẩu chỉ hiện trong hộp này, Raccoon không lưu
  function wpLogin(k) {
    var i = k.lastIndexOf(":"), b = modal(L("Đăng nhập WordPress", "WordPress login"));
    var close = '<button class="btn ghost" data-x>' + L("Đóng", "Close") + "</button>";
    var bind = function () { $$("[data-x]", b.box).forEach(function (x) { x.onclick = b.close; }); };
    b.box.innerHTML = note(L("Raccoon sẽ đặt mật khẩu admin mới cho web này và hiện một lần. Mật khẩu đang dùng (nếu có) sẽ hết hiệu lực.", "Raccoon sets a new admin password for this site and shows it once. The current password, if any, stops working.")) + '<div class="cl-row cl-end">' + close + '<button class="btn primary" id="cl-pwgo">' + L("Đặt mật khẩu mới", "Set a new password") + "</button></div>";
    bind();
    $("#cl-pwgo", b.box).onclick = async function () {
      this.disabled = true; this.innerHTML = SPIN;
      try {
        var r = await api("POST", "/jobs/" + encodeURIComponent(k.slice(0, i)) + "/wp-login", { item: +k.slice(i + 1) });
        b.box.innerHTML = '<p style="margin-top:0"><a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.url) + "</a></p>" + L("Tài khoản", "Username") + cmdBox(r.user) + '<div style="height:12px"></div>' + L("Mật khẩu", "Password") + cmdBox(r.pass) + '<p class="cl-muted">' + L("Lưu lại trước khi đóng, Raccoon không giữ mật khẩu này.", "Save it before closing. Raccoon does not keep it.") + '</p><div class="cl-row cl-end">' + close + "</div>";
        bindCopy(b.box);
      } catch (e) { b.box.innerHTML = note(esc(e.message), "cl-bad") + '<div class="cl-row cl-end">' + close + "</div>"; }
      bind();
    };
  }

  /* ---------- Xoá droplet ---------- */
  async function loadDrops(refresh) {
    st.drops = null; st.dropErr = null; if (refresh) tabDrops($("#cl-main", section));
    try { st.drops = (await api("GET", "/droplets" + (refresh ? "?refresh=1" : ""))).droplets; } catch (e) { st.dropErr = e.message; }
    if (st.tab === "drops") tabDrops($("#cl-main", section));
  }
  function tabDrops(box) {
    if (!box) return;
    if (!st.cfg.connected) { box.innerHTML = needToken(); return; }
    if (st.dropErr) { box.innerHTML = note(esc(st.dropErr), "cl-bad") + '<button class="btn ghost" id="cl-rl">' + L("Tải lại", "Reload") + "</button>"; $("#cl-rl", box).onclick = function () { loadDrops(true); }; return; }
    if (!st.drops) { box.innerHTML = loading(); if (!tabDrops.busy) { tabDrops.busy = true; loadDrops(false).finally(function () { tabDrops.busy = false; }); } return; }
    box.innerHTML = '<div class="cl-row" style="margin-bottom:10px"><input class="inp" id="cl-q" style="width:260px" placeholder="' + L("Lọc tên, IP, tag…", "Filter name, IP, tag…") + '" value="' + esc(st.q) + '"><button class="btn ghost" id="cl-rl">' + L("Tải lại", "Reload") + '</button><button class="btn cl-danger" id="cl-delgo" style="margin-left:auto"></button></div><div class="tbl-wrap cl-tbl"><table class="cl-stack"><thead><tr><th></th><th>' + L("Tên", "Name") + "</th><th>IP</th><th>Tag</th><th>" + L("Giá", "Price") + '</th><th></th></tr></thead><tbody id="cl-rows"></tbody></table></div>';
    var btn = $("#cl-delgo", box);
    function count() { var n = Object.keys(st.sel).length; btn.textContent = L("Xoá ", "Delete ") + n + " droplet"; btn.disabled = !n; }
    function rows() {
      var q = st.q.toLowerCase(), l = st.drops.filter(function (d) { return !q || (d.name + " " + d.ip + " " + d.tags.join(" ")).toLowerCase().indexOf(q) >= 0; });
      $("#cl-rows", box).innerHTML = l.length ? l.map(function (d) {
        return '<tr><td><input type="checkbox" aria-label="' + esc(d.name) + '" data-id="' + esc(d.id) + '"' + (st.sel[d.id] ? " checked" : "") + '></td><td><b>' + esc(d.name) + '</b><div class="cl-muted">' + esc(d.vcpus + " vCPU · " + d.memory / 1024 + " GB · " + d.region + (d.status !== "active" ? " · " + d.status : "")) + '</div></td><td class="cl-mono">' + esc(d.ip) + "</td><td>" + esc(d.tags.join(", ")) + "</td><td>" + usd(d.price) + L("/tháng", "/mo") + '</td><td><button class="btn ghost" data-rs="' + esc(d.id) + '">' + L("Đổi cấu hình", "Resize") + "</button></td></tr>";
      }).join("") : '<tr><td colspan="6" class="cl-muted">' + L("Không có droplet nào", "No droplets") + "</td></tr>";
      $$("[data-rs]", box).forEach(function (b) { b.onclick = function () { resizeFlow(b.getAttribute("data-rs")); }; });
      $$("[data-id]", box).forEach(function (c) { c.onchange = function () { var id = c.getAttribute("data-id"); if (c.checked) st.sel[id] = 1; else delete st.sel[id]; count(); }; });
    }
    Object.keys(st.sel).forEach(function (id) { if (!st.drops.some(function (d) { return d.id === id; })) delete st.sel[id]; });
    rows(); count();
    $("#cl-q", box).oninput = function () { st.q = this.value; rows(); };
    $("#cl-rl", box).onclick = function () { loadDrops(true); };
    btn.onclick = delFlow;
  }
  async function resizeFlow(id) {
    var b = modal(L("Đổi cấu hình máy", "Resize server")), r;
    var close = '<button class="btn ghost" data-x>' + L("Đóng", "Close") + "</button>";
    var bind = function () { $$("[data-x]", b.box).forEach(function (x) { x.onclick = b.close; }); };
    var sp = function (z) { return z.vcpus + " vCPU · " + z.memory / 1024 + " GB"; };
    b.box.innerHTML = loading();
    try { r = await api("GET", "/droplets/" + encodeURIComponent(id) + "/sizes"); } catch (e) { b.box.innerHTML = note(esc(e.message), "cl-bad") + '<div class="cl-row cl-end">' + close + "</div>"; return bind(); }
    b.box.innerHTML = "<p style=\"margin-top:0\"><b>" + esc(r.droplet.name) + '</b> <span class="cl-mono">' + esc(r.droplet.ip) + "</span><br>" + L("Đang dùng: ", "Current: ") + sp(r.now) + " · " + usd(r.now.price) + L("/tháng", "/month") + "</p>" +
      (r.sizes.length ? '<label class="fld"><span>' + L("Cấu hình mới", "New size") + '</span><select class="inp" id="cl-size">' + r.sizes.map(function (z) { var df = Math.round((z.price - r.now.price) * 100) / 100; return '<option value="' + esc(z.size) + '">' + sp(z) + " · " + usd(z.price) + L("/tháng", "/month") + " (" + (df >= 0 ? "+" : "−") + Math.abs(df) + ")</option>"; }).join("") + "</select></label>" : note(L("Không còn cấu hình nào khác dùng được cho máy này ở khu vực hiện tại.", "No other size is available for this server in its region."), "cl-warn")) +
      '<div style="height:12px"></div>' + note(L("Máy phải tắt để đổi nên web ngừng vài phút. IP, dữ liệu và ổ đĩa giữ nguyên, sau này hạ xuống lại được.", "The server must power off, so the site is down for a few minutes. IP, data and disk stay the same and you can size down later."), "cl-warn") +
      (r.dnsOnly ? note(L("<b>" + esc(r.site) + "</b> đang DNS only: tấn công đi thẳng vào máy, Cloudflare không lọc được. Đang bị DDoS thì bật proxy và Under Attack Mode ở mục DDOS Defense trước, riêng nâng máy không đủ.", "<b>" + esc(r.site) + "</b> is DNS only: attacks reach the server directly and Cloudflare cannot filter them. Under a DDoS, turn on the proxy and Under Attack Mode in DDOS Defense first. A bigger server alone is not enough."), "cl-warn") : "") +
      '<div class="cl-row cl-end">' + close + '<button class="btn primary" id="cl-rsgo"' + (r.sizes.length ? "" : " disabled") + ">" + L("Tắt máy và đổi", "Power off and resize") + "</button></div>";
    bind();
    var up = r.sizes.filter(function (z) { return z.vcpus > r.now.vcpus && z.memory > r.now.memory; })[0]; if (up) $("#cl-size", b.box).value = up.size;
    $("#cl-rsgo", b.box).onclick = async function () {
      this.disabled = true;
      try { var j = await api("POST", "/droplets/resize", { id: id, size: $("#cl-size", b.box).value }); b.close(); st.drops = null; started(j); } catch (e) { toast(e.message); this.disabled = false; }
    };
  }
  async function delFlow() {
    var b = modal(L("Xoá droplet", "Delete droplets")), c, alive = true;
    var foot = '<button class="btn ghost" data-x>' + L("Hủy", "Cancel") + "</button>";
    var close0 = b.close; b.close = function () { alive = false; close0(); };
    var bind = function () { $$("[data-x]", b.box).forEach(function (x) { x.onclick = b.close; }); };
    var show = function (t) { b.box.innerHTML = loading(t) + '<div class="cl-row cl-end">' + foot + "</div>"; bind(); };
    show(L("Đang dò domain Cloudflare còn trỏ về các máy này…", "Looking for Cloudflare domains still pointing to these servers…"));
    try {
      c = await api("POST", "/droplets/check", { ids: Object.keys(st.sel) });
      while (c.status === "running") {
        await new Promise(function (r) { setTimeout(r, 3000); }); if (!alive) return;
        c = await api("GET", "/droplets/check/" + encodeURIComponent(c.id));
        if (c.status === "running" && c.total) show(L("Đang dò domain Cloudflare: ", "Checking Cloudflare domains: ") + c.done + "/" + c.total);
      }
      if (c.status === "error") throw new Error(M(c.error));
    } catch (e) { if (alive) { b.box.innerHTML = note(esc(e.message), "cl-bad") + '<div class="cl-row cl-end">' + foot + "</div>"; bind(); } return; }
    if (!alive) return;
    var names = c.droplets.map(function (d) { return d.name; }), left = [];
    c.droplets.forEach(function (d) { d.domains.forEach(function (x) { if (!x.has301) left.push(x.name + " (" + d.name + ")"); }); });
    var risky = left.length || c.failed.length;
    b.box.innerHTML = (left.length ? note("<b>" + left.length + " " + L("domain còn trỏ về máy sẽ xoá và chưa có 301 — các web này sẽ sập:", "domains still point to these servers without a 301 — these sites will go down:") + '</b><div class="cl-mono" style="max-height:160px;overflow:auto;margin-top:6px">' + left.map(esc).join("<br>") + "</div>", "cl-bad") : "") +
      (c.failed.length ? note(L("Không đọc được DNS của ", "Could not read DNS for ") + c.failed.length + " domain: " + esc(c.failed.slice(0, 5).join("; ")), "cl-warn") : "") +
      (!risky ? note(L("Đã dò " + c.zones + " domain: không còn domain nào cần các máy này.", "Checked " + c.zones + " domains: none still need these servers.")) : "") +
      '<div class="tbl-wrap"><table class="cl-stack"><thead><tr><th>Droplet</th><th>IP</th><th>' + L("Domain đang trỏ về", "Domains pointing here") + "</th></tr></thead><tbody>" + c.droplets.map(function (d) {
        return "<tr><td><b>" + esc(d.name) + '</b></td><td class="cl-mono">' + esc(d.ip) + '</td><td class="cl-l">' + (d.domains.length ? d.domains.map(function (x) { return '<div class="' + (x.has301 ? "" : "e") + '">' + esc(x.name) + " — " + (x.has301 ? L("đã có 301", "has 301") : L("chưa có 301", "no 301")) + "</div>"; }).join("") : '<span class="cl-muted">' + L("không có", "none") + "</span>") + "</td></tr>";
      }).join("") + '</tbody></table></div><p class="cl-muted">' + L("Chỉ thấy domain trong các kết nối Cloudflare của Raccoon. Domain để DNS ở nơi khác không dò được.", "Only domains in Raccoon's Cloudflare connections are visible. Domains with DNS elsewhere cannot be checked.") + "</p>" +
      chk("cl-snap", true, L("Chụp snapshot trước khi xoá", "Take a snapshot before deleting"), L("Chụp lỗi thì không xoá. Snapshot tính phí lưu trên DigitalOcean cho tới khi bạn xoá.", "If the snapshot fails nothing is deleted. DigitalOcean bills snapshot storage until you delete it.")) +
      (risky ? chk("cl-ack", false, L("Tôi đã xem cảnh báo và vẫn muốn xoá", "I have read the warning and still want to delete")) : "") + typed(names) +
      '<div class="cl-row cl-end">' + foot + '<button class="btn cl-danger" id="cl-dgo" disabled>' + L("Xoá vĩnh viễn ", "Permanently delete ") + names.length + " droplet</button></div>";
    bind();
    var go = $("#cl-dgo", b.box), want = names.length === 1 ? names[0] : String(names.length);
    var sync = function () { go.disabled = $("#cl-typed", b.box).value.trim() !== want || !!(risky && !$("#cl-ack", b.box).checked); };
    $("#cl-typed", b.box).oninput = sync; if (risky) $("#cl-ack", b.box).onchange = sync;
    go.onclick = async function () {
      go.disabled = true;
      try {
        var j = await api("POST", "/droplets/delete", { checkId: c.id, confirm: $("#cl-typed", b.box).value, snapshot: $("#cl-snap", b.box).checked, ack: risky ? $("#cl-ack", b.box).checked : undefined });
        b.close(); st.sel = {}; st.drops = null; started(j);
      } catch (e) { toast(e.message); sync(); }
    };
  }

  /* ---------- Nhật ký ---------- */
  var ACT = { "droplet.resize": ["Đổi cấu hình máy", "Server resized"], "droplet.delete": ["Xoá droplet", "Droplet deleted"], "clone.start": ["Bắt đầu lượt chạy", "Run started"], "clone.token": ["Token DigitalOcean", "DigitalOcean token"], "clone.sshkey": ["Tạo SSH key", "SSH key created"], "clone.wppass": ["Đặt mật khẩu WordPress", "WordPress password set"] };
  async function tabLog(box) {
    if (!st.log) {
      box.innerHTML = loading();
      try { st.log = (await api("GET", "/log")).log; } catch (e) { box.innerHTML = note(esc(e.message), "cl-bad"); return; }
      box = $("#cl-main", section); if (st.tab !== "log" || !box) return;
    }
    box.innerHTML = '<div class="tbl-wrap cl-tbl"><table class="cl-stack"><thead><tr><th>' + L("Thời điểm", "Time") + "</th><th>" + L("Việc", "Action") + "</th><th>" + L("Chi tiết", "Details") + "</th></tr></thead><tbody>" + (st.log.length ? st.log.map(function (l) {
      return "<tr><td>" + time(l.created_at) + "</td><td><b>" + esc(ACT[l.action] ? L(ACT[l.action][0], ACT[l.action][1]) : l.action) + '</b></td><td class="cl-l">' + esc(l.detail) + "</td></tr>";
    }).join("") : '<tr><td colspan="3" class="cl-muted">' + L("Chưa có gì", "Nothing yet") + "</td></tr>") + "</tbody></table></div>";
  }

  /* ---------- Cài đặt máy cho web mới ---------- */
  function tabWpCfg(box) {
    var c = st.cfg;
    var w = c.wp || {}, SZ = { "s-1vcpu-2gb-amd": "1 vCPU · 2 GB", "s-2vcpu-4gb-amd": "2 vCPU · 4 GB", "s-4vcpu-8gb-amd": "4 vCPU · 8 GB" }, RG = { sgp1: "Singapore", blr1: "Bangalore", syd1: "Sydney", lon1: "London", fra1: "Frankfurt", nyc3: "New York", sfo3: "San Francisco" };
    var sel = function (id, l, m, v) { return '<select class="inp" id="' + id + '">' + (l || []).map(function (x) { return '<option value="' + esc(x) + '"' + (x === v ? " selected" : "") + ">" + esc(m[x] || x) + "</option>"; }).join("") + "</select>"; };
    box.innerHTML = ('<div class="panel" style="max-width:640px"><div class="phead"><h2>' + L("Máy cho web WordPress mới", "Server for new WordPress sites") + '</h2></div><div class="pbody"><p class="cl-muted" style="margin-top:0">' + L("Dùng cho trang này và lệnh /wp trên Telegram. Giá hiện ở bước Xem trước.", "Used by this page and the /wp Telegram command. The price is shown in the preview.") + "</p>" +
      '<label class="fld"><span>' + L("Loại máy", "Size") + "</span>" + sel("cl-wsize", c.wpSizes, SZ, w.size) + '</label><label class="fld" style="margin-top:12px"><span>' + L("Khu vực", "Region") + "</span>" + sel("cl-wreg", c.wpRegions, RG, w.region) + '</label><label class="fld" style="margin-top:12px"><span>' + L("Tag trên DigitalOcean (không bắt buộc)", "DigitalOcean tag (optional)") + '</span><input class="inp" id="cl-wtag" value="' + esc(w.tag) + '" placeholder="mcw-seo"></label>' +
      '<div class="cl-row cl-end"><button class="btn primary" id="cl-wsave">' + L("Lưu", "Save") + "</button></div></div></div>");
    $("#cl-wsave", box).onclick = async function () {
      this.disabled = true;
      try { st.cfg = await api("POST", "/config", { wp: { size: $("#cl-wsize", box).value, region: $("#cl-wreg", box).value, tag: $("#cl-wtag", box).value } }); toast(L("Đã lưu", "Saved")); } catch (e) { toast(e.message); }
      this.disabled = false;
    };
  }

  /* ---------- Cài đặt ---------- */
  function tabCfg(box) {
    var c = st.cfg, i = c.info || {};
    box.innerHTML = (c.connected ? note("<b>" + L("Đã kết nối DigitalOcean", "DigitalOcean connected") + "</b>" + (i.account ? " · " + esc(i.account) : "") + (i.droplets != null ? " · " + i.droplets + (i.limit ? "/" + i.limit : "") + " droplet" : "")) : "") +
      (c.connected && i.hasKey === false ? note(L("Tài khoản chưa có SSH key tên “do-admin” nên chưa clone được. Thêm key trên DigitalOcean rồi lưu lại token.", "The account has no SSH key named “do-admin”, so cloning is blocked. Add it on DigitalOcean, then save the token again."), "cl-warn") : "") +
      '<div class="panel" style="max-width:640px"><div class="pbody"><label class="fld"><span>' + (c.connected ? L("Thay token DigitalOcean", "Replace DigitalOcean token") : "Token DigitalOcean") + '</span><input class="inp cl-mono" id="cl-tok" type="password" autocomplete="new-password" placeholder="dop_v1_…"></label>' +
      '<p class="cl-muted">' + L('Tạo ở <a href="https://cloud.digitalocean.com/account/api/tokens" target="_blank" rel="noopener">DigitalOcean › API › Tokens</a>, chọn Full Access. Token được mã hoá khi lưu và không hiện lại.', 'Create it at <a href="https://cloud.digitalocean.com/account/api/tokens" target="_blank" rel="noopener">DigitalOcean › API › Tokens</a> with Full Access. It is stored encrypted and never shown again.') + "</p>" +
      '<label class="fld" style="margin-top:14px"><span>' + L("Email đăng ký SSL trên máy mới", "Email for SSL certificates on new servers") + '</span><input class="inp" id="cl-mail" type="email" value="' + esc(c.email) + '"></label>' +
      '<div class="cl-row cl-end">' + (c.connected ? '<button class="btn ghost cl-danger" id="cl-rm">' + L("Gỡ token", "Remove token") + "</button>" : "") + '<button class="btn primary" id="cl-save">' + L("Lưu", "Save") + "</button></div></div></div>" +
      '<div class="panel" style="max-width:640px;margin-top:16px"><div class="phead"><h2>' + L("SSH key của Raccoon", "Raccoon\'s SSH key") + '</h2></div><div class="pbody"><p class="cl-muted" style="margin-top:0">' + L("Dùng cho chế độ Subdomain: Raccoon vào droplet để đổi tên web. Private key được mã hoá và không hiện ra. Key này có quyền root trên các máy được gắn.", "Used by the Subdomain mode: Raccoon enters the droplet to rename the site. The private key is encrypted and never shown. This key has root access on the servers that carry it.") + "</p>" +
      (c.ssh ? note("<b>" + L("Đã có SSH key", "SSH key ready") + "</b> · " + time(c.ssh.at) + "<br>" + L("Droplet tạo từ giờ tự nhận Raccoon. Droplet cũ: dán dòng này vào Web Console của máy một lần, hiện chữ “active” là xong. Lệnh mở cổng 2222 chỉ nhận key của Raccoon.", "Droplets created from now on accept Raccoon. Older droplets: paste this line into the server's Web Console once; “active” means done. It opens port 2222 for Raccoon's key only.") + cmdBox(c.ssh.cmd)) :
        '<div class="cl-row cl-end"><button class="btn primary" id="cl-key"' + (c.connected ? "" : " disabled") + ">" + L("Tạo SSH key", "Create SSH key") + "</button></div>") + "</div></div>";
    bindCopy(box);
    if ($("#cl-key", box)) $("#cl-key", box).onclick = async function () {
      this.disabled = true;
      try { st.cfg = await api("POST", "/ssh", {}); toast(L("Đã tạo và đăng ký key lên DigitalOcean", "Key created and registered on DigitalOcean")); render(); } catch (e) { toast(e.message); this.disabled = false; }
    };
    $("#cl-save", box).onclick = async function () {
      this.disabled = true;
      try { st.cfg = await api("POST", "/config", { token: $("#cl-tok", box).value, email: $("#cl-mail", box).value }); st.drops = null; toast(L("Đã lưu", "Saved")); render(); } catch (e) { toast(e.message); this.disabled = false; }
    };
    if ($("#cl-rm", box)) $("#cl-rm", box).onclick = async function () {
      if (this.dataset.sure !== "1") { this.dataset.sure = "1"; this.textContent = L("Bấm lần nữa để gỡ", "Click again to remove"); return; }
      try { st.cfg = await api("DELETE", "/config"); st.drops = null; render(); } catch (e) { toast(e.message); }
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();
