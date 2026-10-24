/* Raccoon — Giám sát domain: chọn nhiều & xoá hàng loạt (file riêng, không sửa _app.js) */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  function LANG() { try { return localStorage.getItem("rc_lang") === "en" ? "en" : "vi"; } catch (e) { return "vi"; } }
  var EN = {
    "Chọn tất cả đang hiển thị": "Select all shown", "Đã chọn": "Selected", "Bỏ chọn": "Clear",
    "Xoá các domain đã chọn": "Delete selected", "Xoá tất cả domain “Không truy cập”": "Delete all “Unreachable” domains",
    "Đang xoá": "Deleting", "Đã xoá": "Deleted", "lỗi": "failed",
    "Xoá {n} domain khỏi giám sát?\n\nCác domain này sẽ không còn được quét và không còn báo Telegram. Có thể thêm lại bất cứ lúc nào.": "Remove {n} domains from monitoring?\n\nThey will no longer be scanned or alerted on Telegram. You can add them back any time.",
    "Không có domain nào đang “Không truy cập”.": "No domain is currently “Unreachable”.",
    "Đang xem lần quét cũ — quay về “Mới nhất” để xoá.": "Viewing an old scan — switch back to “Latest” to delete.",
    "Chọn": "Select",
  };
  function T(s) { return LANG() === "en" && EN[s] ? EN[s] : s; }

  var selected = new Set();
  var busy = false;

  function past() { var tb = tableEl(); return !!(tb && tb.classList.contains("sw-past")); }
  function tableEl() { var r = $("#sw-rows"); return r ? r.closest("table") : null; }
  function rowDomain(tr) { var a = tr.querySelector("td a[href^='https://']"); return a ? a.textContent.trim().toLowerCase() : null; }

  function css() {
    if ($("#swb-css")) return;
    var st = document.createElement("style"); st.id = "swb-css";
    st.textContent =
      ".swb-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:10px 0 12px}" +
      ".swb-bar .btn{padding:6px 12px;font-size:.78rem}.swb-count{color:var(--muted);font-size:.8rem;margin-right:4px}" +
      ".swb-danger{color:var(--crit)!important;border-color:var(--crit)!important}.swb-danger:disabled{opacity:.45}" +
      "th.swb-c,td.swb-c{width:34px;padding-right:0!important;text-align:center}td.swb-c input,th.swb-c input{width:16px;height:16px;accent-color:var(--accent);cursor:pointer;vertical-align:middle}" +
      "tr.swb-on td{background:var(--accent-soft)}";
    document.head.appendChild(st);
  }

  function ensureBar() {
    var tb = tableEl(); if (!tb) return null;
    var wrap = tb.closest(".tbl-wrap") || tb;
    var bar = $("#swb-bar");
    if (!bar) {
      bar = document.createElement("div"); bar.id = "swb-bar"; bar.className = "swb-bar";
      wrap.parentNode.insertBefore(bar, wrap);
      bar.addEventListener("click", onBar);
    }
    return bar;
  }

  function drawBar() {
    var bar = ensureBar(); if (!bar) return;
    if (past()) { bar.innerHTML = '<span class="swb-count">' + T("Đang xem lần quét cũ — quay về “Mới nhất” để xoá.") + "</span>"; return; }
    var n = selected.size;
    bar.innerHTML =
      '<button class="btn ghost" data-swb="all">' + T("Chọn tất cả đang hiển thị") + "</button>" +
      (n ? '<span class="swb-count">' + T("Đã chọn") + ": <b>" + n + '</b></span><button class="btn ghost" data-swb="none">' + T("Bỏ chọn") + "</button>" : "") +
      '<button class="btn ghost swb-danger" data-swb="del"' + (n && !busy ? "" : " disabled") + ">" + T("Xoá các domain đã chọn") + (n ? " (" + n + ")" : "") + "</button>" +
      '<button class="btn ghost swb-danger" data-swb="deldown"' + (busy ? " disabled" : "") + ">" + T("Xoá tất cả domain “Không truy cập”") + "</button>" +
      '<span class="swb-count" id="swb-prog"></span>';
  }

  // Thêm cột ô tick vào bảng sau mỗi lần Raccoon vẽ lại
  function decorate() {
    var tb = tableEl(); if (!tb) return;
    css();
    var off = past();
    var headRow = tb.querySelector("thead tr");
    if (headRow && !headRow.querySelector(".swb-c")) {
      var th = document.createElement("th"); th.className = "swb-c";
      th.innerHTML = '<input type="checkbox" id="swb-head" title="' + T("Chọn tất cả đang hiển thị") + '">';
      headRow.insertBefore(th, headRow.firstChild);
      th.firstChild.addEventListener("change", function () { toggleAll(this.checked); });
    }
    var shown = [];
    $$("#sw-rows > tr").forEach(function (tr) {
      if (tr.querySelector(".swb-c")) { var d0 = rowDomain(tr); if (d0) shown.push(d0); return; }
      var only = tr.children.length === 1 && tr.children[0].hasAttribute("colspan");
      if (only) { var c = tr.children[0]; c.setAttribute("colspan", (+c.getAttribute("colspan") || 7) + 1); tr.insertBefore(document.createElement("td"), c).className = "swb-c"; return; }
      var d = rowDomain(tr);
      var td = document.createElement("td"); td.className = "swb-c";
      if (d && !off) {
        td.innerHTML = '<input type="checkbox" aria-label="' + T("Chọn") + " " + d + '">';
        var cb = td.firstChild; cb.checked = selected.has(d);
        cb.addEventListener("change", function () { if (cb.checked) selected.add(d); else selected.delete(d); tr.classList.toggle("swb-on", cb.checked); syncHead(); drawBar(); });
        tr.classList.toggle("swb-on", cb.checked);
        shown.push(d);
      }
      tr.insertBefore(td, tr.firstChild);
    });
    // chỉ giữ lựa chọn của các dòng đang hiển thị (đổi bộ lọc / tìm kiếm thì không xoá nhầm domain bị ẩn)
    if (!off && !busy) { var vis = new Set(shown); Array.from(selected).forEach(function (d) { if (!vis.has(d)) selected.delete(d); }); }
    var hb = $("#swb-head"); if (hb) hb.disabled = off;
    syncHead(); drawBar();
  }
  function shownDomains() { return $$("#sw-rows > tr").map(rowDomain).filter(Boolean); }
  function syncHead() {
    var hb = $("#swb-head"); if (!hb) return;
    var s = shownDomains(), k = s.filter(function (d) { return selected.has(d); }).length;
    hb.checked = !!s.length && k === s.length; hb.indeterminate = k > 0 && k < s.length;
  }
  function toggleAll(on) {
    $$("#sw-rows > tr").forEach(function (tr) {
      var d = rowDomain(tr), cb = tr.querySelector("td.swb-c input"); if (!d || !cb) return;
      cb.checked = on; tr.classList.toggle("swb-on", on);
      if (on) selected.add(d); else selected.delete(d);
    });
    syncHead(); drawBar();
  }

  // Danh sách domain "Không truy cập" lấy thẳng từ máy chủ (không phụ thuộc bộ lọc/tìm kiếm đang bật)
  async function downDomains() {
    var r = await fetch("/api/sitewatch", { headers: { accept: "application/json" } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    var d = await r.json();
    return ((d && d.sites) || []).filter(function (s) { return s.status === "down"; }).map(function (s) { return s.domain; });
  }

  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  async function delOne(domain) {
    for (var attempt = 0; attempt < 4; attempt++) {
      var r = await fetch("/api/sitewatch/" + encodeURIComponent(domain), { method: "DELETE" });
      if (r.status === 429) { await sleep(8000 * (attempt + 1)); continue; } // giới hạn 60 lệnh/phút của Raccoon
      return r.ok;
    }
    return false;
  }
  function toast(m) {
    var el = $("#toast"); if (!el) return;
    el.textContent = m; el.classList.add("show"); clearTimeout(toast._t); toast._t = setTimeout(function () { el.classList.remove("show"); }, 3200);
  }
  function reload() { var nav = $(".nav-item[data-view='sitewatch']"); if (nav) nav.click(); }

  async function removeMany(list) {
    if (!list.length || busy) return;
    if (!confirm(T("Xoá {n} domain khỏi giám sát?\n\nCác domain này sẽ không còn được quét và không còn báo Telegram. Có thể thêm lại bất cứ lúc nào.").replace("{n}", list.length) + "\n\n" + list.slice(0, 15).join("\n") + (list.length > 15 ? "\n…" : ""))) return;
    busy = true; drawBar();
    var ok = 0, fail = [];
    for (var i = 0; i < list.length; i++) {
      var p = $("#swb-prog"); if (p) p.textContent = T("Đang xoá") + " " + (i + 1) + "/" + list.length + "…";
      var good = false;
      try { good = await delOne(list[i]); } catch (e) {}
      if (good) { ok++; selected.delete(list[i]); } else fail.push(list[i]);
    }
    busy = false;
    toast(T("Đã xoá") + " " + ok + " domain" + (fail.length ? " · " + fail.length + " " + T("lỗi") + ": " + fail.slice(0, 3).join(", ") : ""));
    reload();
  }

  async function onBar(e) {
    var b = e.target.closest("[data-swb]"); if (!b || b.disabled) return;
    var a = b.getAttribute("data-swb");
    if (a === "all") toggleAll(true);
    else if (a === "none") { selected.clear(); toggleAll(false); }
    else if (a === "del") removeMany(Array.from(selected));
    else if (a === "deldown") {
      try { var l = await downDomains(); if (!l.length) return toast(T("Không có domain nào đang “Không truy cập”.")); removeMany(l); }
      catch (er) { toast(er.message); }
    }
  }

  function start() {
    var rows = $("#sw-rows"); if (!rows) return;
    var tb = tableEl();
    new MutationObserver(function () { decorate(); }).observe(rows, { childList: true });
    if (tb) new MutationObserver(function () { decorate(); }).observe(tb, { attributes: true, attributeFilter: ["class"] });
    decorate();
    // đổi ngôn ngữ → vẽ lại thanh công cụ
    ["#lang-toggle"].forEach(function (id) { var el = $(id); if (el) el.addEventListener("click", function () { setTimeout(function () { var th = $("th.swb-c"); if (th) th.remove(); $$("#sw-rows td.swb-c").forEach(function (td) { td.remove(); }); decorate(); }, 50); }); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
