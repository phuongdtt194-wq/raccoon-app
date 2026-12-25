/* Raccoon — module "Search Console": kết nối Google, theo dõi các lần cài GSC tự động.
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
    try { res = await fetch("/api/defense/gsc" + path, { method: method, headers: Object.assign({ "x-rc-lang": LANG(), accept: "application/json" }, body ? { "content-type": "application/json" } : {}), body: body ? JSON.stringify(body) : undefined, credentials: "same-origin" }); } catch (e) { throw new Error(L("Lỗi mạng", "Network error")); }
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
  function time(t) { try { return new Date(t).toLocaleString(LANG() === "en" ? "en-GB" : "vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); } catch (e) { return t; } }

  var section, st = { tab: "res", cfg: null, err: null, tasks: null };
  function mount() {
    var nav = $("#nav"), scroll = $(".scroll");
    if (!nav || !scroll || $("#view-gsc")) return;
    var css = document.createElement("style");
    css.textContent = "#view-gsc a{color:var(--accent)}#view-gsc details summary{cursor:pointer;color:var(--accent)}#view-gsc ol{padding-left:20px;line-height:1.7}#view-gsc li{margin-bottom:8px}";
    document.head.appendChild(css);
    var btn = document.createElement("button");
    btn.className = "nav-item"; btn.setAttribute("data-view", "gsc");
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 6-7"/></svg><span></span>';
    var name = function () { $("span", btn).textContent = "Search Console"; }; name();
    var after = $('.nav-item[data-view="index"]', nav) || $('.nav-item[data-view="newsite"]', nav) || $('.nav-item[data-view="clone"]', nav) || $('.nav-item[data-view="dns"]', nav);
    if (after) nav.insertBefore(btn, after.nextSibling); else nav.appendChild(btn);
    section = document.createElement("section");
    section.id = "view-gsc"; section.className = "page wide"; section.hidden = true; scroll.appendChild(section);
    nav.addEventListener("click", function (e) {
      var b = e.target.closest(".nav-item"); if (!b) return;
      if (b === btn) {
        $$("section.page", scroll).forEach(function (s) { if (s !== section) s.hidden = true; });
        $$(".nav-item", nav).forEach(function (x) { x.classList.toggle("active", x === b); });
        section.hidden = false; open();
      } else section.hidden = true;
    });
    ["#lang-toggle", "#login-lang"].forEach(function (id) { var el = $(id); if (el) el.addEventListener("click", function () { setTimeout(function () { name(); if (!section.hidden) render(); }, 0); }); });
    if (location.hash === "#gsc") { history.replaceState(null, "", location.pathname); st.tab = "cfg"; setTimeout(function () { btn.click(); }, 300); }
  }
  async function open() { st.tasks = null; render(); await loadCfg(); render(); }
  async function loadCfg() { try { st.cfg = await api("GET", "/config"); st.err = null; } catch (e) { st.err = e.message; } }
  function render() {
    if (!section) return;
    var head = '<div style="margin-bottom:14px"><h2 style="font-size:1.25rem">Search Console</h2><p class="cl-muted" style="margin:6px 0 0;max-width:86ch">' + L("Tạo web mới, clone hoặc đổi subdomain xong thì Raccoon tự thêm domain vào Google Search Console: đặt bản ghi TXT trên Cloudflare, xác minh, gửi sitemap, rồi ép index toàn bộ page. Kết quả báo về Telegram.", "After a new site, a clone or a subdomain change, Raccoon adds the domain to Google Search Console: TXT record on Cloudflare, verification, sitemap, then force-indexes every page. The result is sent to Telegram.") + "</p></div>";
    if (st.err) { section.innerHTML = head + note(esc(st.err), "cl-bad"); return; }
    if (!st.cfg) { section.innerHTML = head + loading(); return; }
    section.innerHTML = head + '<div class="cl-tabs">' + [["res", L("Đã cài", "Setups")], ["cfg", L("Cài đặt", "Settings")]].map(function (t) { return '<button data-t="' + t[0] + '"' + (st.tab === t[0] ? ' class="on"' : "") + ">" + t[1] + "</button>"; }).join("") + '</div><div id="gs-main"></div>';
    $$(".cl-tabs button", section).forEach(function (b) { b.onclick = function () { st.tab = b.getAttribute("data-t"); if (st.tab === "res") st.tasks = null; render(); }; });
    (st.tab === "res" ? tabRes : tabCfg)($("#gs-main", section));
  }
  function status() {
    var c = st.cfg;
    if (c.connected) return note("<b>" + L("Đã kết nối Google", "Google connected") + "</b> · " + esc(c.email) + (c.sites != null ? " · " + c.sites + "/" + c.max + L(" web", " sites") : "") + (c.auto ? "" : "<br>" + L("Đang tắt tự cài.", "Automatic setup is off.")) + (c.error ? "<br>" + esc(M(c.error)) : ""), c.error || (c.sites != null && c.sites > c.max - 50) ? "cl-warn" : "");
    return note(c.dead ? L("Kết nối Google đã hết hiệu lực. Bấm Kết nối Google ở tab Cài đặt.", "The Google connection has expired. Click Connect Google in Settings.") : L("Chưa kết nối Google nên chưa tự cài được. Làm theo hướng dẫn ở tab Cài đặt.", "Google is not connected, so nothing is set up automatically. Follow the guide in Settings."), "cl-warn");
  }
  var STATE = { running: ["Đang cài", "In progress"], done: ["Xong", "Done"], warn: ["Xong, có lưu ý", "Done, with notes"], error: ["Lỗi", "Failed"] };
  async function tabRes(box) {
    if (!st.tasks) {
      box.innerHTML = loading();
      try { st.tasks = (await api("GET", "/tasks")).tasks; } catch (e) { box.innerHTML = note(esc(e.message), "cl-bad"); return; }
      box = $("#gs-main", section); if (st.tab !== "res" || !box) return;
    }
    box.innerHTML = status() + (st.tasks.length ? '<div class="tbl-wrap"><table class="cl-stack"><thead><tr><th>Domain</th><th>' + L("Trạng thái", "Status") + "</th><th>Sitemap</th><th>" + L("Ép index", "Force index") + "</th><th>" + L("Ghi chú", "Notes") + "</th><th></th></tr></thead><tbody>" + st.tasks.map(function (t) {
      return "<tr><td><b>" + esc(t.domain) + '</b><div class="cl-muted">' + time(t.at) + "<br>" + esc(t.by) + "</div></td><td>" + (t.status === "running" ? SPIN + " " : "") + L(STATE[t.status][0], STATE[t.status][1]) + '</td><td class="cl-l">' + (t.sitemap ? esc(t.sitemap) : "") + "</td><td>" + (t.idx ? (t.idx.urls ? t.idx.urls + " page<div class=\"cl-muted\">" + t.idx.tokens + " token</div>" : L("Đã gửi trong 7 ngày", "Sent within 7 days")) : "") + '</td><td class="cl-l">' + (t.error ? '<div class="e">' + esc(M(t.error)) + "</div>" : "") + (t.warns || []).map(function (w) { return '<div class="w">' + esc(M(w)) + "</div>"; }).join("") + (t.note ? '<div class="cl-muted">' + esc(M(t.note)) + "</div>" : "") + (t.owners && t.owners.length ? '<div class="cl-muted">' + L("Đã thêm: ", "Added: ") + esc(t.owners.join(", ")) + "</div>" : "") + "</td><td>" + (t.status === "error" || t.status === "warn" ? '<button class="btn ghost" data-r="' + esc(t.id) + '">' + L("Cài lại", "Set up again") + "</button>" : "") + "</td></tr>";
    }).join("") + "</tbody></table></div>" : '<p class="cl-muted">' + L("Chưa cài web nào.", "No sites set up yet.") + "</p>");
    $$("[data-r]", box).forEach(function (b) { b.onclick = async function () { b.disabled = true; try { await api("POST", "/tasks/" + encodeURIComponent(b.getAttribute("data-r")) + "/retry", {}); st.tasks = null; tabRes(box); } catch (e) { toast(e.message); b.disabled = false; } }; });
    clearTimeout(st.timer);
    if (st.tasks.some(function (t) { return t.status === "running"; })) st.timer = setTimeout(async function () { if (section.hidden || st.tab !== "res") return; try { st.tasks = (await api("GET", "/tasks")).tasks; } catch (e) { return; } if (st.tab === "res" && $("#gs-main", section)) tabRes($("#gs-main", section)); }, 10000);
  }
  function guide() {
    var a = function (u, t) { return '<a href="' + u + '" target="_blank" rel="noopener">' + t + "</a>"; }, G = "https://console.cloud.google.com/", uri = '<br><code class="cl-mono" style="word-break:break-all">' + esc(st.cfg.redirectUri) + "</code>";
    return "<details" + (st.cfg.hasClient ? "" : " open") + "><summary>" + L("Hướng dẫn lấy Client ID (làm một lần)", "How to get the client ID (once)") + "</summary><ol>" + [
      L("Đăng nhập Gmail sẽ giữ các web, vào " + a(G + "projectcreate", "Google Cloud") + " tạo một project.", "Sign in to the Gmail that will hold the sites and create a project in " + a(G + "projectcreate", "Google Cloud") + "."),
      L("Bật 2 API: ", "Enable 2 APIs: ") + a(G + "apis/library/searchconsole.googleapis.com", "Google Search Console API") + L(" và ", " and ") + a(G + "apis/library/siteverification.googleapis.com", "Site Verification API") + ".",
      L("Vào " + a(G + "auth/overview", "Google Auth Platform") + " bấm Get started, chọn External, điền tên và email.", "Open " + a(G + "auth/overview", "Google Auth Platform") + ", click Get started, choose External, fill in the name and email."),
      L("Vào " + a(G + "auth/audience", "Audience") + " bấm <b>Publish app</b> để thành In production. Để ở Testing thì sau 7 ngày kết nối tự ngắt.", "Open " + a(G + "auth/audience", "Audience") + " and click <b>Publish app</b> so it is In production. In Testing the connection drops after 7 days."),
      L("Vào " + a(G + "auth/clients", "Clients") + " › Create client › Web application. Ở Authorized redirect URIs dán đúng dòng này:", "Open " + a(G + "auth/clients", "Clients") + " › Create client › Web application. Under Authorized redirect URIs paste exactly:") + uri,
      L("Chép Client ID và Client secret vào hai ô dưới, bấm Lưu, rồi bấm Kết nối Google. Google báo “chưa xác minh ứng dụng” thì bấm Advanced › Go to…, và tick hết các ô quyền.", "Copy the client ID and secret into the two fields below, click Save, then Connect Google. If Google says the app is not verified, click Advanced › Go to…, and tick every permission box."),
    ].map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ol></details>";
  }
  function tabCfg(box) {
    var c = st.cfg;
    box.innerHTML = status() + '<div class="panel" style="max-width:720px"><div class="phead"><h2>' + L("Tài khoản Google", "Google account") + '</h2></div><div class="pbody">' + guide() +
      '<label class="fld" style="margin-top:14px"><span>Client ID</span><input class="inp cl-mono" id="gs-id" autocomplete="off" placeholder="' + (c.hasClient ? L("Đã lưu, chỉ nhập khi muốn thay", "Saved, enter only to replace") : "….apps.googleusercontent.com") + '"></label><label class="fld" style="margin-top:12px"><span>Client secret</span><input class="inp cl-mono" id="gs-sec" type="password" autocomplete="new-password"></label><p class="cl-muted">' + L("Được mã hoá khi lưu và không hiện lại.", "Stored encrypted and never shown again.") + '</p><div class="cl-row cl-end">' + (c.connected ? '<button class="btn ghost cl-danger" id="gs-rm">' + L("Ngắt kết nối", "Disconnect") + "</button>" : "") + '<button class="btn ghost" id="gs-save">' + L("Lưu", "Save") + '</button><button class="btn primary" id="gs-go"' + (c.hasClient ? "" : " disabled") + ">" + (c.connected ? L("Kết nối lại", "Reconnect") : L("Kết nối Google", "Connect Google")) + "</button></div></div></div>" +
      '<div class="panel" style="max-width:720px;margin-top:16px"><div class="phead"><h2>' + L("Khi cài", "On setup") + '</h2></div><div class="pbody"><label class="cl-chk"><input type="checkbox" id="gs-auto"' + (c.auto ? " checked" : "") + "><span><b>" + L("Tự cài sau khi tạo web, clone, đổi subdomain", "Set up automatically after a new site, clone or subdomain change") + "</b><i>" + L("Gồm cả lệnh Telegram /wp, /clone, /clone301, /subdomain.", "Includes the /wp, /clone, /clone301 and /subdomain Telegram commands.") + '</i></span></label><label class="cl-chk"><input type="checkbox" id="gs-idx"' + (c.index ? " checked" : "") + "><span><b>" + L("Ép index toàn bộ page sau khi gửi sitemap", "Force-index every page after the sitemap") + "</b><i>" + L("Dùng SpeedyIndex, 100 token mỗi page. Thiếu token hoặc vượt giới hạn ở Ép index › Cài đặt thì không gửi và báo lại.", "Uses SpeedyIndex, 100 tokens per page. Nothing is sent when tokens are short or the limit in Force index › Settings is exceeded.") + '</i></span></label><label class="fld" style="margin-top:14px"><span>' + L("Thêm các email này vào Search Console (không bắt buộc)", "Add these emails to Search Console (optional)") + '</span><textarea class="inp cl-mono" id="gs-own" rows="3" placeholder="nhanvien@gmail.com">' + esc(c.owners.join("\n")) + '</textarea></label>' +
      note(L("<b>Các email này có quyền chủ sở hữu, không phải chỉ xem.</b> Họ sửa được cài đặt và thêm, gỡ người khác. Google không cho phần mềm thêm người chỉ xem; muốn chỉ xem thì thêm tay trong Search Console › Settings › Users and permissions.", "<b>These emails become owners, not viewers.</b> They can change settings and add or remove people. Google does not let software add view-only users; for that, add them by hand in Search Console › Settings › Users and permissions."), "cl-warn") + '<div class="cl-row cl-end"><button class="btn primary" id="gs-save2">' + L("Lưu", "Save") + "</button></div></div></div>";
    var send = function (id, data) { $(id, box).onclick = async function () { this.disabled = true; try { st.cfg = await api("POST", "/config", data()); toast(L("Đã lưu", "Saved")); render(); } catch (e) { toast(e.message); this.disabled = false; } }; };
    send("#gs-save", function () { return { clientId: $("#gs-id", box).value, clientSecret: $("#gs-sec", box).value }; });
    send("#gs-save2", function () { return { auto: $("#gs-auto", box).checked, index: $("#gs-idx", box).checked, owners: $("#gs-own", box).value }; });
    $("#gs-go", box).onclick = async function () { this.disabled = true; try { location.href = (await api("POST", "/connect", {})).url; } catch (e) { toast(e.message); this.disabled = false; } };
    if ($("#gs-rm", box)) $("#gs-rm", box).onclick = async function () {
      if (this.dataset.sure !== "1") { this.dataset.sure = "1"; this.textContent = L("Bấm lần nữa để ngắt", "Click again to disconnect"); return; }
      try { st.cfg = await api("DELETE", "/config"); render(); } catch (e) { toast(e.message); }
    };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();
