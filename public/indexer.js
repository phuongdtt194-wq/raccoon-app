/* Raccoon — module "Ép index": gửi các page WordPress sang SpeedyIndex, xem trước, theo dõi báo cáo ngày thứ 7.
 * Nạp sau clone.js (dùng chung các lớp giao diện .cl-*). Song ngữ theo localStorage "rc_lang".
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
    try { res = await fetch("/api/defense/index" + path, { method: method, headers: Object.assign({ "x-rc-lang": LANG(), accept: "application/json" }, body ? { "content-type": "application/json" } : {}), body: body ? JSON.stringify(body) : undefined, credentials: "same-origin" }); } catch (e) { throw new Error(L("Lỗi mạng", "Network error")); }
    var d = await res.json().catch(function () { return {}; });
    if (res.status === 401) throw new Error(L("Cần đăng nhập để dùng tính năng này.", "Please log in to use this feature."));
    if (!res.ok) throw new Error(d.error || "HTTP " + res.status);
    return d;
  }
  var tt;
  function toast(m) { var el = $("#toast"); if (!el) { alert(m); return; } el.textContent = m; el.classList.add("show"); clearTimeout(tt); tt = setTimeout(function () { el.classList.remove("show"); }, 3500); }
  var INFO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>';
  var SPIN = '<span class="cl-spin"></span>';
  function note(html, cls) { return '<div class="note ' + (cls || "") + '" style="margin-bottom:10px">' + INFO + "<div>" + html + "</div></div>"; }
  function loading(t) { return '<div style="padding:26px;text-align:center;color:var(--muted)">' + SPIN + " " + (t || "") + "</div>"; }
  function num(n) { return n == null ? "?" : Number(n).toLocaleString(LANG() === "en" ? "en-US" : "vi-VN"); }
  function time(t) { try { return new Date(t).toLocaleString(LANG() === "en" ? "en-GB" : "vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); } catch (e) { return t; } }

  var section, st = { tab: "run", cfg: null, err: null, text: "", pv: null, busy: false, tasks: null, open: {} };
  function mount() {
    var nav = $("#nav"), scroll = $(".scroll");
    if (!nav || !scroll || $("#view-index")) return;
    var css = document.createElement("style");
    css.textContent = "#view-index a{color:var(--accent)}#view-index details summary{cursor:pointer;color:var(--accent);font-size:.78rem}.ix-urls{max-height:220px;overflow:auto;margin-top:6px;line-height:1.6}";
    document.head.appendChild(css);
    var btn = document.createElement("button");
    btn.className = "nav-item"; btn.setAttribute("data-view", "index");
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M11 8v6M8 11h6"/></svg><span></span>';
    var name = function () { $("span", btn).textContent = L("Ép index", "Force index"); }; name();
    var after = $('.nav-item[data-view="newsite"]', nav) || $('.nav-item[data-view="clone"]', nav) || $('.nav-item[data-view="dns"]', nav);
    if (after) nav.insertBefore(btn, after.nextSibling); else nav.appendChild(btn);
    section = document.createElement("section");
    section.id = "view-index"; section.className = "page wide"; section.hidden = true; scroll.appendChild(section);
    nav.addEventListener("click", function (e) {
      var b = e.target.closest(".nav-item"); if (!b) return;
      if (b === btn) {
        $$("section.page", scroll).forEach(function (s) { if (s !== section) s.hidden = true; });
        $$(".nav-item", nav).forEach(function (x) { x.classList.toggle("active", x === b); });
        section.hidden = false; open();
      } else section.hidden = true;
    });
    ["#lang-toggle", "#login-lang"].forEach(function (id) { var el = $(id); if (el) el.addEventListener("click", function () { setTimeout(function () { name(); if (!section.hidden) render(); }, 0); }); });
  }
  async function open() { render(); await loadCfg(); render(); }
  async function loadCfg() { try { st.cfg = await api("GET", "/config"); st.err = null; } catch (e) { st.err = e.message; } }
  function keep() { var t = $("#ix-text", section); if (t) st.text = t.value; }
  function render() {
    if (!section) return;
    keep();
    var head = '<div style="margin-bottom:14px"><h2 style="font-size:1.25rem">' + L("Ép index", "Force index") + '</h2><p class="cl-muted" style="margin:6px 0 0;max-width:86ch">' + L("Gửi trang chủ và các page WordPress sang SpeedyIndex để Google vào đọc nhanh hơn. Không gửi bài viết, category, tag. Trang nào có vào index hay không vẫn do Google quyết định.", "Sends the homepage and WordPress pages to SpeedyIndex so Google crawls them sooner. Posts, categories and tags are never sent. Google still decides what gets indexed.") + "</p></div>";
    if (st.err) { section.innerHTML = head + note(esc(st.err), "cl-bad"); return; }
    if (!st.cfg) { section.innerHTML = head + loading(); return; }
    var tabs = [["run", L("Gửi", "Submit")], ["res", L("Kết quả", "Results")], ["cfg", L("Cài đặt", "Settings")]];
    section.innerHTML = head + '<div class="cl-tabs">' + tabs.map(function (t) { return '<button data-t="' + t[0] + '"' + (st.tab === t[0] ? ' class="on"' : "") + ">" + esc(t[1]) + "</button>"; }).join("") + '</div><div id="ix-main"></div>';
    $$(".cl-tabs button", section).forEach(function (b) { b.onclick = function () { keep(); st.tab = b.getAttribute("data-t"); if (st.tab === "res") st.tasks = null; render(); }; });
    ({ run: tabRun, res: tabRes, cfg: tabCfg })[st.tab]($("#ix-main", section));
  }
  function balanceNote() {
    var c = st.cfg;
    if (!c.connected) return note(L("Chưa có API key SpeedyIndex. Thêm ở tab Cài đặt trước.", "No SpeedyIndex API key yet. Add it in the Settings tab first."), "cl-warn");
    if (c.error) return note(esc(M(c.error)), "cl-bad");
    return note(L("Số dư: ", "Balance: ") + "<b>" + num(c.balance) + " token</b> · " + c.cost + L(" token mỗi page, hoàn lại nếu sau 7 ngày chưa index", " tokens per page, refunded if not indexed after 7 days"));
  }
  function urls(l) { return '<div class="cl-mono ix-urls">' + l.map(esc).join("<br>") + "</div>"; }

  function tabRun(box) {
    box.innerHTML = balanceNote() + '<div class="panel"><div class="pbody"><label class="fld"><span>' + L("Mỗi dòng một domain", "One domain per line") + '</span><textarea class="inp cl-mono" id="ix-text" rows="6" spellcheck="false" placeholder="domain-a.com">' + esc(st.text) + '</textarea></label><div class="cl-row cl-end"><button class="btn primary" id="ix-prev"' + (st.cfg.connected && !st.busy ? "" : " disabled") + ">" + L("Xem trước", "Preview") + '</button></div></div></div><div id="ix-pv" style="margin-top:16px"></div>';
    $("#ix-prev", box).onclick = async function () {
      keep(); if (!st.text.trim()) return toast(L("Nhập domain trước", "Enter domains first"));
      st.busy = true; st.pv = null; render();
      try { st.pv = await api("POST", "/preview", { text: st.text }); } catch (e) { st.pv = { error: e.message }; }
      st.busy = false; render();
    };
    drawPv($("#ix-pv", box));
  }
  function drawPv(box) {
    var p = st.pv;
    if (st.busy) { box.innerHTML = loading(L("Đang đọc danh sách page…", "Reading page lists…")); return; }
    if (!p) return;
    if (p.error) { box.innerHTML = note(esc(p.error), "cl-bad"); return; }
    var ok = p.rows.filter(function (r) { return !r.issues.length; });
    box.innerHTML = p.blocks.map(function (b) { return note("<b>" + esc(M(b)) + "</b>", "cl-bad"); }).join("") +
      '<div class="tbl-wrap"><table class="cl-stack"><thead><tr><th>Domain</th><th>' + L("Page sẽ gửi", "Pages to send") + "</th><th>Token</th><th>" + L("Ghi chú", "Notes") + "</th></tr></thead><tbody>" + p.rows.map(function (r) {
        var good = !r.issues.length;
        return "<tr><td><b>" + esc(r.domain) + "</b>" + (r.source ? '<div class="cl-muted">' + esc(r.source) + "</div>" : "") + "</td><td>" + (good ? "<details" + (ok.length === 1 ? " open" : "") + "><summary>" + r.urls.length + " page</summary>" + urls(r.urls) + "</details>" : "0") + "</td><td>" + (good ? num(r.urls.length * st.cfg.cost) : "0") + '</td><td class="cl-l">' + r.issues.map(function (i) { return '<div class="e">' + esc(M(i)) + "</div>"; }).join("") + (good && r.skipped ? '<div class="w">' + L("Bỏ qua " + r.skipped + " page đã gửi trong 7 ngày", r.skipped + " pages sent in the last 7 days are skipped") + "</div>" : "") + r.warns.map(function (i) { return '<div class="w">' + esc(M(i)) + "</div>"; }).join("") + "</td></tr>";
      }).join("") + '</tbody></table></div><div class="cl-row" style="margin-top:14px"><span>' + L("Tổng: ", "Total: ") + "<b>" + num(p.total) + " page</b> · <b>" + num(p.tokens) + " token</b> · " + L("số dư ", "balance ") + num(p.balance) + (p.tokens <= p.balance ? L(", còn lại ", ", leaving ") + num(p.balance - p.tokens) : "") + '</span><button class="btn primary" id="ix-send" style="margin-left:auto"' + (p.total && !p.blocks.length ? "" : " disabled") + ">" + L("Gửi " + num(p.total) + " page", "Send " + num(p.total) + " pages") + "</button></div>";
    $("#ix-send", box).onclick = async function () {
      this.disabled = true; this.innerHTML = SPIN;
      try {
        var r = await api("POST", "/send", { id: p.id }), bad = r.tasks.filter(function (t) { return !t.taskId; });
        toast(L("Đã gửi " + r.urls + " page, dùng " + r.tokens + " token", "Sent " + r.urls + " pages, " + r.tokens + " tokens used") + (bad.length ? L(". Lỗi: ", ". Failed: ") + bad.map(function (t) { return t.domain; }).join(", ") : ""));
        st.pv = null; if (!bad.length) { st.text = ""; $("#ix-text", section).value = ""; } st.tab = "res"; st.tasks = null; render(); loadCfg();
      } catch (e) { st.pv = { error: e.message }; render(); }
    };
  }

  var STATE = { sent: ["Đang chờ báo cáo", "Waiting for report"], done: ["Đã có báo cáo", "Report ready"], error: ["Lỗi, chưa gửi", "Failed, not sent"], unknown: ["Đang kiểm tra lại", "Being rechecked"], sending: ["Đang gửi", "Sending"] };
  async function tabRes(box) {
    if (!st.tasks) {
      box.innerHTML = loading();
      try { st.tasks = (await api("GET", "/tasks")).tasks; } catch (e) { box.innerHTML = note(esc(e.message), "cl-bad"); return; }
      box = $("#ix-main", section); if (st.tab !== "res" || !box) return;
    }
    if (!st.tasks.length) { box.innerHTML = '<p class="cl-muted">' + L("Chưa gửi lần nào.", "Nothing submitted yet.") + "</p>"; return; }
    box.innerHTML = '<div class="tbl-wrap"><table class="cl-stack"><thead><tr><th>Domain</th><th>' + L("Đã gửi", "Sent") + "</th><th>" + L("Kết quả", "Result") + "</th><th>" + L("Chi tiết", "Details") + "</th><th></th></tr></thead><tbody>" + st.tasks.map(function (t) {
      var r = t.report, due = new Date(new Date(t.at).getTime() + 7 * 864e5);
      return "<tr><td><b>" + esc(t.domain) + '</b><div class="cl-muted">' + (t.taskId ? "task " + esc(t.taskId) : "") + "</div></td><td>" + t.urls.length + ' page<div class="cl-muted">' + time(t.at) + "<br>" + esc(t.by) + "</div></td><td>" + L(STATE[t.status][0], STATE[t.status][1]) + (t.status === "sent" ? '<div class="cl-muted">' + time(due) + "</div>" : "") + (t.error ? '<div class="cl-l"><div class="e">' + esc(M(t.error)) + "</div></div>" : "") +
        (r ? "<div><b>" + r.indexed.length + "/" + t.urls.length + "</b> " + L("đã index", "indexed") + "</div>" : "") + (t.refund != null ? '<div class="cl-muted">' + L("hoàn khoảng ", "about ") + num(t.refund) + L(" token", " tokens refunded") + "</div>" : "") + "</td><td>" +
        (r ? (r.unindexed.length ? "<details><summary>" + L("Chưa index", "Not indexed") + " (" + r.unindexed.length + ")</summary>" + urls(r.unindexed.map(function (x) { return x.url + (x.code === -1 ? " (noindex)" : x.code > 0 ? " (HTTP " + x.code + ")" : ""); })) + "</details>" : "") + (r.indexed.length ? "<details><summary>" + L("Đã index", "Indexed") + " (" + r.indexed.length + ")</summary>" + urls(r.indexed) + "</details>" : "") + '<div class="cl-muted">' + L("cập nhật ", "updated ") + time(r.at) + "</div>" : "<details><summary>" + L("Danh sách URL", "URL list") + "</summary>" + urls(t.urls) + "</details>") + "</td><td>" +
        (t.status === "sent" ? '<button class="btn ghost" data-r="' + esc(t.id) + '">' + L("Xem ngay", "Check now") + "</button>" : "") + "</td></tr>";
    }).join("") + '</tbody></table></div><p class="cl-muted">' + L("Báo cáo chính thức tự lấy sau 7 ngày và gửi về Telegram. SpeedyIndex không cho biết số token hoàn, Raccoon tính theo số page chưa index × " + st.cfg.cost + ".", "The final report is fetched after 7 days and sent to Telegram. SpeedyIndex does not return the refunded amount, so Raccoon counts pages not indexed × " + st.cfg.cost + ".") + "</p>";
    $$("[data-r]", box).forEach(function (b) { b.onclick = async function () { b.disabled = true; b.innerHTML = SPIN; try { var n = await api("POST", "/tasks/" + encodeURIComponent(b.getAttribute("data-r")) + "/refresh", {}); st.tasks = st.tasks.map(function (t) { return t.id === n.id ? n : t; }); tabRes($("#ix-main", section)); } catch (e) { toast(e.message); b.disabled = false; b.textContent = L("Xem ngay", "Check now"); } }; });
  }

  function tabCfg(box) {
    var c = st.cfg;
    box.innerHTML = (c.connected ? balanceNote() : "") + '<div class="panel" style="max-width:640px"><div class="pbody"><label class="fld"><span>' + (c.connected ? L("Thay API key SpeedyIndex", "Replace SpeedyIndex API key") : "API key SpeedyIndex") + '</span><input class="inp cl-mono" id="ix-key" type="password" autocomplete="new-password"></label><p class="cl-muted">' + L('Lấy ở <a href="https://app.speedyindex.com/cabinet/api" target="_blank" rel="noopener">trang API của SpeedyIndex</a>. Key được mã hoá khi lưu và không hiện lại.', 'Get it on the <a href="https://app.speedyindex.com/cabinet/api" target="_blank" rel="noopener">SpeedyIndex API page</a>. It is stored encrypted and never shown again.') + '</p><label class="fld" style="margin-top:14px"><span>' + L("Số URL tối đa mỗi lượt", "Maximum URLs per run") + '</span><input class="inp" id="ix-limit" type="number" min="1" max="10000" value="' + esc(c.limit) + '"></label><p class="cl-muted">' + L("Vượt số này thì chặn, không gửi. Áp dụng cả cho Telegram và Clone & 301.", "Anything over this is blocked. Also applies to Telegram and Clone & 301.").replace("&", "&amp;") + '</p><div class="cl-row cl-end">' + (c.connected ? '<button class="btn ghost cl-danger" id="ix-rm">' + L("Gỡ key", "Remove key") + "</button>" : "") + '<button class="btn primary" id="ix-save">' + L("Lưu", "Save") + "</button></div></div></div>";
    $("#ix-save", box).onclick = async function () { this.disabled = true; try { st.cfg = await api("POST", "/config", { key: $("#ix-key", box).value, limit: $("#ix-limit", box).value }); toast(L("Đã lưu", "Saved")); render(); } catch (e) { toast(e.message); this.disabled = false; } };
    if ($("#ix-rm", box)) $("#ix-rm", box).onclick = async function () {
      if (this.dataset.sure !== "1") { this.dataset.sure = "1"; this.textContent = L("Bấm lần nữa để gỡ", "Click again to remove"); return; }
      try { st.cfg = await api("DELETE", "/config"); render(); } catch (e) { toast(e.message); }
    };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();
