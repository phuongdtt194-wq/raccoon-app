/* Raccoon — Gói & Thanh toán (Plans & Billing)
 * USDT (NOWPayments) · PayPal · thẻ quốc tế (Stripe). Tự chèn mục menu + trang; không sửa _app.js.
 */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  function LANG() { try { return localStorage.getItem("rc_lang") === "en" ? "en" : "vi"; } catch (e) { return "vi"; } }
  var EN = {
    "Gói & Thanh toán": "Plans & Billing",
    "Chọn gói phù hợp và thanh toán bằng USDT, PayPal hoặc thẻ quốc tế. Gói được kích hoạt ngay khi cổng thanh toán xác nhận.": "Pick a plan and pay with USDT, PayPal or card. Your plan activates as soon as the payment provider confirms.",
    "Theo tháng": "Monthly", "Theo năm": "Yearly", "tiết kiệm 2 tháng": "2 months free", "/tháng": "/mo", "/năm": "/yr",
    "Phổ biến nhất": "Most popular", "Chọn gói": "Choose plan", "Gia hạn": "Renew", "Gói hiện tại": "Current plan",
    "Bạn đang dùng gói": "You are on", "hiệu lực đến": "valid until", "Chưa có gói trả phí": "No paid plan yet", "đã hết hạn ngày": "expired on",
    "Thanh toán": "Checkout", "Chọn cách thanh toán": "Choose a payment method", "Tổng": "Total", "Hủy": "Cancel", "Tiếp tục thanh toán": "Continue to payment",
    "Thẻ Visa / Mastercard": "Visa / Mastercard card", "Thanh toán qua cổng Stripe — hỗ trợ cả Apple Pay, Google Pay.": "Processed by Stripe — Apple Pay and Google Pay supported.",
    "Thanh toán bằng tài khoản PayPal hoặc thẻ qua PayPal.": "Pay with your PayPal account or a card via PayPal.",
    "Chuyển USDT tới ví do NOWPayments tạo riêng cho đơn này; gói tự kích hoạt khi blockchain xác nhận (thường 1–5 phút).": "Send USDT to the address NOWPayments creates for this order; your plan activates once the blockchain confirms (usually 1–5 minutes).",
    "Mạng": "Network", "Đang chuyển tới cổng thanh toán…": "Redirecting to the payment page…",
    "Lịch sử thanh toán": "Payment history", "Chưa có giao dịch nào.": "No payments yet.", "Ngày": "Date", "Gói": "Plan", "Số tiền": "Amount", "Cổng": "Method", "Trạng thái": "Status",
    "Đã thanh toán": "Paid", "Đang chờ": "Pending", "Đã hủy": "Canceled", "Hết hạn": "Expired", "Thiếu tiền": "Underpaid", "Cần kiểm tra": "Needs review", "Thất bại": "Failed", "Hoàn tiền": "Refunded",
    "Tiếp tục": "Resume", "Kiểm tra lại": "Re-check",
    "Thanh toán thành công — gói đã được kích hoạt.": "Payment successful — your plan is active.",
    "Đang chờ blockchain xác nhận giao dịch USDT. Trang tự cập nhật…": "Waiting for the blockchain to confirm your USDT payment. This page updates automatically…",
    "Chưa nhận được thanh toán. Nếu bạn đã trả tiền, bấm “Kiểm tra lại” sau ít phút.": "Payment not received yet. If you have paid, click “Re-check” in a few minutes.",
    "Bạn đã hủy thanh toán.": "You canceled the payment.",
    "Chưa có cổng thanh toán nào được bật.": "No payment method is enabled yet.",
    "Liên hệ quản trị viên để được kích hoạt gói.": "Contact the administrator to activate a plan.",
    "CHẾ ĐỘ THỬ": "TEST MODE",
    "Quản trị thanh toán": "Billing admin", "Doanh thu": "Revenue", "giao dịch": "payments",
    "Cổng thanh toán": "Payment methods", "đang bật": "enabled", "chưa cấu hình": "not configured", "Biến cần đặt trên DigitalOcean:": "Environment variables to set on DigitalOcean:",
    "Bảng giá": "Pricing", "Lưu bảng giá": "Save pricing", "Đã lưu bảng giá": "Pricing saved", "Thêm gói": "Add plan", "Xoá": "Remove",
    "Mã gói": "Plan id", "Tên gói": "Plan name", "Giá tháng (USD)": "Monthly (USD)", "Giá năm (USD)": "Yearly (USD)", "Nổi bật": "Highlight",
    "Quyền lợi (VI, mỗi dòng 1 ý)": "Features (VI, one per line)", "Quyền lợi (EN, mỗi dòng 1 ý)": "Features (EN, one per line)",
    "Kích hoạt tay": "Manual activation", "Dùng khi khách chuyển khoản ngân hàng hoặc tặng dùng thử.": "For bank transfers or free trials.",
    "Tài khoản": "Username", "Số tháng": "Months", "Ghi chú": "Note", "Kích hoạt": "Activate", "Đã kích hoạt": "Activated",
    "Giao dịch gần đây": "Recent payments", "Khách hàng đang dùng gói": "Subscribers", "Còn hạn": "Active", "Hết hạn ngày": "Expires",
    "Lỗi mạng": "Network error", "Cần đăng nhập để dùng tính năng này.": "Please log in to use this feature.",
    "Thủ công": "Manual",
  };
  function T(s) { return LANG() === "en" && EN[s] ? EN[s] : s; }

  async function api(method, path, body) {
    var res;
    try {
      res = await fetch("/api/billing" + path, {
        method: method, credentials: "same-origin",
        headers: Object.assign({ "x-rc-lang": LANG(), accept: "application/json" }, body ? { "content-type": "application/json" } : {}),
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) { throw new Error(T("Lỗi mạng")); }
    var data = await res.json().catch(function () { return {}; });
    if (res.status === 401) throw new Error(T("Cần đăng nhập để dùng tính năng này."));
    if (!res.ok) throw new Error(data.error || "HTTP " + res.status);
    return data;
  }
  function toast(m) { var el = $("#toast"); if (!el) return alert(m); el.textContent = m; el.classList.add("show"); clearTimeout(toast._t); toast._t = setTimeout(function () { el.classList.remove("show"); }, 3200); }
  function fmtDate(s) { if (!s) return "—"; var d = new Date(s); return isNaN(d) ? esc(s) : d.toLocaleDateString(LANG() === "en" ? "en-GB" : "vi-VN"); }
  function fmtDT(s) { if (!s) return "—"; var d = new Date(s); return isNaN(d) ? esc(s) : d.toLocaleString(LANG() === "en" ? "en-GB" : "vi-VN", { dateStyle: "short", timeStyle: "short" }); }
  var usd = function (n) { return "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
  var PROV = { nowpayments: "USDT", paypal: "PayPal", stripe: "Card", manual: "Thủ công" };
  var STATUS = { paid: ["b-ok", "Đã thanh toán"], pending: ["b-info", "Đang chờ"], canceled: ["", "Đã hủy"], expired: ["", "Hết hạn"], partial: ["b-warn", "Thiếu tiền"],
    review: ["b-warn", "Cần kiểm tra"], failed: ["b-crit", "Thất bại"], refunded: ["b-warn", "Hoàn tiền"] };
  function stBadge(s) { var x = STATUS[s] || ["", s]; return '<span class="badge ' + x[0] + '">' + T(x[1]) + "</span>"; }

  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/></svg>';
  var INFO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>';
  var state = { cycle: "monthly", data: null, admin: null, flash: null };
  var section;

  function mount() {
    var nav = $("#nav"), scroll = $(".scroll");
    if (!nav || !scroll || $("#view-billing")) return;
    var st = document.createElement("style");
    st.textContent =
      ".bl-cycle{display:inline-flex;border:1px solid var(--line);border-radius:999px;padding:3px;gap:3px;background:var(--panel)}" +
      ".bl-cycle button{border:0;background:none;color:var(--muted);padding:7px 16px;border-radius:999px;font:600 .8rem 'Sora',sans-serif;cursor:pointer}" +
      ".bl-cycle button.on{background:var(--accent-soft);color:var(--accent)}.bl-cycle small{font-weight:500;opacity:.8;margin-left:4px}" +
      ".bl-plans{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin:16px 0 20px}" +
      ".bl-plan{position:relative;display:flex;flex-direction:column;gap:10px;padding:22px 20px}" +
      ".bl-plan.hl{border-color:var(--accent)!important;box-shadow:0 0 0 1px var(--accent) inset}" +
      ".bl-tag{position:absolute;top:-10px;left:20px;background:var(--accent);color:#04121f;font:700 .66rem 'Sora',sans-serif;padding:3px 9px;border-radius:999px;text-transform:uppercase;letter-spacing:.05em}" +
      ".bl-name{font:700 1.05rem 'Sora',sans-serif}.bl-price{font:700 2rem 'Sora',sans-serif;letter-spacing:-.02em}.bl-price small{font-size:.85rem;color:var(--muted);font-weight:500}" +
      ".bl-feat{list-style:none;padding:0;margin:4px 0 8px;font-size:.82rem;line-height:1.5;flex:1}.bl-feat li{padding:4px 0 4px 22px;position:relative;color:var(--fg)}" +
      ".bl-feat li:before{content:'✓';position:absolute;left:0;color:var(--ok);font-weight:700}" +
      ".bl-cur{display:flex;align-items:center;gap:14px;flex-wrap:wrap}.bl-cur b{font-size:1rem}" +
      ".bl-pm{display:flex;gap:12px;align-items:flex-start;border:1px solid var(--line);border-radius:10px;padding:12px 14px;cursor:pointer;margin:8px 0}" +
      ".bl-pm:hover{border-color:var(--accent-2)}.bl-pm.on{border-color:var(--accent);background:var(--accent-soft)}.bl-pm input{margin-top:3px;accent-color:var(--accent)}" +
      ".bl-pm b{display:block;font-size:.88rem}.bl-pm span{font-size:.76rem;color:var(--muted)}" +
      ".bl-test{font:700 .62rem 'Sora',sans-serif;color:var(--warn);border:1px solid var(--warn);border-radius:4px;padding:1px 5px;margin-left:6px;vertical-align:1px}" +
      ".bl-modal-back{position:fixed;inset:0;background:rgba(3,6,14,.65);display:grid;place-items:center;z-index:70;padding:16px}.bl-modal{width:min(480px,100%)}" +
      ".bl-admin textarea{min-height:92px;font-size:.78rem}.bl-pgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}" +
      ".bl-pedit{border:1px solid var(--line);border-radius:10px;padding:12px;margin:0 0 12px}" +
      ".bl-muted{color:var(--muted);font-size:.78rem}.bl-mono{font-family:'IBM Plex Mono',monospace;font-size:.74rem}";
    document.head.appendChild(st);

    var btn = document.createElement("button");
    btn.className = "nav-item"; btn.setAttribute("data-view", "billing");
    btn.innerHTML = ICON + '<span id="bl-navlbl"></span>';
    nav.appendChild(btn); // cuối nhóm "Hệ thống"

    section = document.createElement("section");
    section.id = "view-billing"; section.className = "page wide"; section.hidden = true;
    scroll.appendChild(section);

    nav.addEventListener("click", function (e) {
      var b = e.target.closest(".nav-item"); if (!b) return;
      if (b.getAttribute("data-view") === "billing") {
        $$("section.page", scroll).forEach(function (s) { if (s !== section) s.hidden = true; });
        $$(".nav-item", nav).forEach(function (n) { n.classList.toggle("active", n === b); });
        section.hidden = false; load();
      } else section.hidden = true;
    });
    ["#lang-toggle"].forEach(function (id) { var el = $(id); if (el) el.addEventListener("click", function () { setTimeout(function () { label(); if (!section.hidden) render(); }, 0); }); });
    label();
    handleReturn();
  }
  function label() { var l = $("#bl-navlbl"); if (l) l.textContent = T("Gói & Thanh toán"); }
  function open() { var b = $('.nav-item[data-view="billing"]'); if (b) b.click(); }

  // Khách quay về từ cổng thanh toán: /?billing=return&pid=… hoặc /?billing=cancel&pid=…
  function handleReturn() {
    var q; try { q = new URLSearchParams(location.search); } catch (e) { return; }
    var mode = q.get("billing"), pid = q.get("pid");
    if (!mode || !pid || !/^pay_[a-f0-9]{18}$/.test(pid)) return;
    try { var u = new URL(location.href); u.searchParams.delete("billing"); u.searchParams.delete("pid"); history.replaceState(null, "", u.pathname + u.search + u.hash); } catch (e) {}
    var go = async function () {
      open();
      if (mode === "cancel") { try { await api("POST", "/cancel", { pid: pid }); } catch (e) {} state.flash = { kind: "warn", text: "Bạn đã hủy thanh toán." }; return load(); }
      poll(pid, 0);
    };
    // đợi Raccoon kiểm tra đăng nhập xong
    var tries = 0;
    (function wait() {
      var ov = $("#login-overlay");
      if (ov && getComputedStyle(ov).display !== "none") { if (tries++ < 600) return setTimeout(wait, 500); return; }
      if (!$("#nav")) return setTimeout(wait, 300);
      go();
    })();
  }
  async function poll(pid, n) {
    var r;
    try { r = await api("POST", "/confirm", { pid: pid }); } catch (e) { state.flash = { kind: "bad", text: e.message }; return load(); }
    var p = r.payment;
    if (p.status === "paid") state.flash = { kind: "good", text: "Thanh toán thành công — gói đã được kích hoạt." };
    else if (p.provider === "nowpayments" && p.status === "pending" && n < 40) {
      state.flash = { kind: "info", text: "Đang chờ blockchain xác nhận giao dịch USDT. Trang tự cập nhật…" };
      setTimeout(function () { if (!section.hidden) poll(pid, n + 1); }, 15000);
    } else state.flash = { kind: "warn", text: "Chưa nhận được thanh toán. Nếu bạn đã trả tiền, bấm “Kiểm tra lại” sau ít phút." };
    load();
  }

  async function load() {
    section.innerHTML = '<div style="padding:40px;text-align:center;color:var(--muted)">…</div>';
    try {
      state.data = await api("GET", "/");
      state.admin = state.data.isAdmin ? await api("GET", "/admin").catch(function () { return null; }) : null;
      render();
    } catch (e) { section.innerHTML = '<div class="note" style="margin-top:20px">' + INFO + "<div>" + esc(e.message) + "</div></div>"; }
  }

  function render() {
    var d = state.data; if (!d) return;
    var L = LANG(), sub = d.subscription, prov = d.providers, anyProv = prov.nowpayments || prov.paypal || prov.stripe;
    var cur = sub.plan
      ? (sub.active ? T("Bạn đang dùng gói") + " <b>" + esc(sub.planName) + "</b> · " + T("hiệu lực đến") + " <b>" + fmtDate(sub.periodEnd) + "</b>"
                    : "<b>" + esc(sub.planName) + "</b> " + T("đã hết hạn ngày") + " " + fmtDate(sub.periodEnd))
      : T("Chưa có gói trả phí");
    var flash = state.flash ? '<div class="note df-' + (state.flash.kind === "good" ? "good" : state.flash.kind === "bad" ? "bad" : state.flash.kind === "warn" ? "warn" : "info") + '" style="margin:0 0 14px">' + INFO + "<div>" + esc(T(state.flash.text)) + "</div></div>" : "";
    var html =
      '<div style="margin-bottom:16px"><h2 style="font-size:1.25rem">' + T("Gói & Thanh toán") + '</h2><p class="bl-muted" style="margin:6px 0 0;max-width:80ch">' +
        T("Chọn gói phù hợp và thanh toán bằng USDT, PayPal hoặc thẻ quốc tế. Gói được kích hoạt ngay khi cổng thanh toán xác nhận.") + "</p></div>" + flash +
      '<div class="panel"><div class="pbody bl-cur"><span class="badge ' + (sub.active ? "b-ok" : "") + '">' + T("Gói hiện tại") + "</span><span>" + cur + "</span></div></div>" +
      '<div style="margin-top:18px;display:flex;justify-content:center"><div class="bl-cycle">' +
        '<button data-cycle="monthly" class="' + (state.cycle === "monthly" ? "on" : "") + '">' + T("Theo tháng") + "</button>" +
        '<button data-cycle="yearly" class="' + (state.cycle === "yearly" ? "on" : "") + '">' + T("Theo năm") + "<small>· " + T("tiết kiệm 2 tháng") + "</small></button></div></div>" +
      '<div class="bl-plans">' + d.plans.map(function (p) {
        var price = state.cycle === "yearly" ? p.yearly : p.monthly, mine = sub.active && sub.plan === p.id;
        var feats = (p.features && (p.features[L] && p.features[L].length ? p.features[L] : p.features.vi)) || [];
        return '<div class="panel bl-plan' + (p.highlight ? " hl" : "") + '">' + (p.highlight ? '<span class="bl-tag">' + T("Phổ biến nhất") + "</span>" : "") +
          '<div class="bl-name">' + esc(p.name) + '</div><div class="bl-price">' + usd(price) + "<small>" + T(state.cycle === "yearly" ? "/năm" : "/tháng") + "</small></div>" +
          '<ul class="bl-feat">' + feats.map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") + "</ul>" +
          '<button class="btn ' + (p.highlight ? "primary" : "ghost") + '" data-buy="' + esc(p.id) + '" style="justify-content:center"' + (anyProv ? "" : " disabled") + ">" + T(mine ? "Gia hạn" : "Chọn gói") + "</button></div>";
      }).join("") + "</div>" +
      (anyProv ? "" : '<div class="note" style="margin-bottom:16px">' + INFO + "<div>" + T("Chưa có cổng thanh toán nào được bật.") + " " + (d.isAdmin ? "" : T("Liên hệ quản trị viên để được kích hoạt gói.")) + "</div></div>") +
      '<div class="panel"><div class="phead"><h2 style="font-size:1rem">' + T("Lịch sử thanh toán") + '</h2></div><div class="pbody" style="padding:0">' + payTable(d.payments, false) + "</div></div>" +
      (state.admin ? adminHtml(state.admin) : "");
    section.innerHTML = html;
    $$("[data-cycle]", section).forEach(function (b) { b.onclick = function () { state.cycle = b.getAttribute("data-cycle"); render(); }; });
    $$("[data-buy]", section).forEach(function (b) { b.onclick = function () { checkoutModal(b.getAttribute("data-buy")); }; });
    $$("[data-recheck]", section).forEach(function (b) { b.onclick = function () { b.disabled = true; poll(b.getAttribute("data-recheck"), 99); }; });
    if (state.admin) wireAdmin();
  }

  function payTable(list, admin) {
    if (!list.length) return '<p class="bl-muted" style="padding:18px 20px;margin:0">' + T("Chưa có giao dịch nào.") + "</p>";
    return '<div class="tbl-wrap" style="border:0;border-radius:0"><table><thead><tr><th>' + T("Ngày") + "</th>" + (admin ? "<th>" + T("Tài khoản") + "</th>" : "") +
      "<th>" + T("Gói") + '</th><th style="text-align:right">' + T("Số tiền") + "</th><th>" + T("Cổng") + "</th><th>" + T("Trạng thái") + '</th><th></th></tr></thead><tbody>' +
      list.map(function (p) {
        var act = "";
        if (!admin && p.status === "pending" && p.provider !== "manual" && Date.now() - new Date(p.createdAt) < 48 * 3600e3) act = '<button class="lnk" data-recheck="' + esc(p.id) + '">' + T("Kiểm tra lại") + "</button>";
        return "<tr><td>" + fmtDT(p.paidAt || p.createdAt) + "</td>" + (admin ? '<td class="bl-mono">' + esc(p.owner) + "</td>" : "") +
          "<td>" + esc(p.planName || p.plan) + ' <span class="bl-muted">· ' + (p.months === 12 ? "12m" : p.months + "m") + "</span></td>" +
          '<td style="text-align:right;font-variant-numeric:tabular-nums">' + (p.provider === "manual" ? "—" : usd(p.amount)) + "</td>" +
          "<td>" + T(PROV[p.provider] || p.provider) + (p.network ? ' <span class="bl-muted">' + esc(p.network.replace("usdt", "").toUpperCase()) + "</span>" : "") + "</td>" +
          "<td>" + stBadge(p.status) + (admin && p.note ? '<div class="bl-muted">' + esc(p.note) + "</div>" : "") + '</td><td style="text-align:right">' + act + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  function checkoutModal(planId) {
    var d = state.data, p = d.plans.find(function (x) { return x.id === planId; }); if (!p) return;
    var price = state.cycle === "yearly" ? p.yearly : p.monthly, prov = d.providers, test = d.test || {};
    var tag = function (k) { return test[k] ? '<span class="bl-test">' + T("CHẾ ĐỘ THỬ") + "</span>" : ""; };
    var opts = [];
    if (prov.nowpayments) opts.push(["nowpayments", "USDT" + tag("nowpayments"), T("Chuyển USDT tới ví do NOWPayments tạo riêng cho đơn này; gói tự kích hoạt khi blockchain xác nhận (thường 1–5 phút).") +
      '<div style="margin-top:8px"><select class="inp" id="bl-net" style="max-width:260px">' + Object.keys(d.networks).map(function (k) { return '<option value="' + k + '">' + esc(d.networks[k]) + "</option>"; }).join("") + "</select></div>"]);
    if (prov.paypal) opts.push(["paypal", "PayPal" + tag("paypal"), T("Thanh toán bằng tài khoản PayPal hoặc thẻ qua PayPal.")]);
    if (prov.stripe) opts.push(["stripe", T("Thẻ Visa / Mastercard") + tag("stripe"), T("Thanh toán qua cổng Stripe — hỗ trợ cả Apple Pay, Google Pay.")]);
    var back = document.createElement("div"); back.className = "bl-modal-back";
    back.innerHTML = '<div class="panel bl-modal"><div class="phead"><h2 style="font-size:1rem">' + T("Thanh toán") + " · " + esc(p.name) + '</h2></div><div class="pbody">' +
      '<div class="bl-muted">' + T("Chọn cách thanh toán") + "</div>" +
      opts.map(function (o, i) { return '<label class="bl-pm' + (i ? "" : " on") + '"><input type="radio" name="bl-pm" value="' + o[0] + '"' + (i ? "" : " checked") + "><div><b>" + o[1] + "</b><span>" + o[2] + "</span></div></label>"; }).join("") +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin:14px 0 4px"><span class="bl-muted">' + T("Tổng") + " · " + T(state.cycle === "yearly" ? "Theo năm" : "Theo tháng") + '</span><b style="font-size:1.2rem">' + usd(price) + " USD</b></div>" +
      '<div id="bl-err" style="color:var(--crit);font-size:.8rem;min-height:18px"></div>' +
      '<div style="display:flex;gap:9px;justify-content:flex-end;margin-top:6px"><button class="btn ghost" data-x="0">' + T("Hủy") + '</button><button class="btn primary" data-x="1">' + T("Tiếp tục thanh toán") + "</button></div></div></div>";
    document.body.appendChild(back);
    var close = function () { back.remove(); };
    back.addEventListener("click", function (e) { if (e.target === back || e.target.closest('[data-x="0"]')) close(); });
    $$(".bl-pm input", back).forEach(function (r) { r.onchange = function () { $$(".bl-pm", back).forEach(function (l) { l.classList.toggle("on", l.contains(r) && r.checked); }); }; });
    $('[data-x="1"]', back).onclick = async function () {
      var b = this, pm = ($('input[name="bl-pm"]:checked', back) || {}).value, net = $("#bl-net", back);
      b.disabled = true; b.textContent = T("Đang chuyển tới cổng thanh toán…"); $("#bl-err", back).textContent = "";
      try {
        var r = await api("POST", "/checkout", { plan: p.id, cycle: state.cycle, provider: pm, network: pm === "nowpayments" && net ? net.value : undefined });
        location.href = r.url;
      } catch (e) { $("#bl-err", back).textContent = e.message; b.disabled = false; b.textContent = T("Tiếp tục thanh toán"); }
    };
  }

  /* ---------------- Quản trị ---------------- */
  var ENVS = { nowpayments: ["NOWPAYMENTS_API_KEY", "NOWPAYMENTS_IPN_SECRET", "PUBLIC_URL", "NOWPAYMENTS_API_URL (sandbox)"], paypal: ["PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET", "PAYPAL_MODE=live|sandbox"], stripe: ["STRIPE_SECRET_KEY"] };
  function adminHtml(a) {
    var names = { nowpayments: "USDT · NOWPayments", paypal: "PayPal", stripe: "Stripe (Card)" };
    return '<div class="bl-admin" style="margin-top:26px"><h2 style="font-size:1.1rem;margin-bottom:12px">' + T("Quản trị thanh toán") + "</h2>" +
      '<div class="grid2" style="grid-template-columns:1fr 1fr;align-items:start;gap:14px">' +
      '<div class="panel"><div class="phead"><h2 style="font-size:.95rem">' + T("Cổng thanh toán") + '</h2><span class="badge b-info">' + T("Doanh thu") + ": " + usd(a.revenue.usd) + " · " + a.revenue.count + " " + T("giao dịch") + '</span></div><div class="pbody">' +
        Object.keys(names).map(function (k) {
          return '<div style="display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--line-soft)"><div><b style="font-size:.85rem">' + names[k] + "</b>" + (a.providers[k] && a.test[k] ? '<span class="bl-test">' + T("CHẾ ĐỘ THỬ") + "</span>" : "") +
            (a.providers[k] ? "" : '<div class="bl-muted">' + T("Biến cần đặt trên DigitalOcean:") + ' <span class="bl-mono">' + ENVS[k].join(", ") + "</span></div>") + "</div>" +
            '<span class="badge ' + (a.providers[k] ? "b-ok" : "") + '" style="align-self:flex-start">' + T(a.providers[k] ? "đang bật" : "chưa cấu hình") + "</span></div>";
        }).join("") + "</div></div>" +
      '<div class="panel"><div class="phead"><h2 style="font-size:.95rem">' + T("Kích hoạt tay") + '</h2></div><div class="pbody"><p class="bl-muted" style="margin:0 0 10px">' + T("Dùng khi khách chuyển khoản ngân hàng hoặc tặng dùng thử.") + "</p>" +
        '<div class="bl-pgrid"><label class="fld"><span>' + T("Tài khoản") + '</span><input class="inp" id="bl-gu" placeholder="user@cty.com"></label>' +
        '<label class="fld"><span>' + T("Gói") + '</span><select class="inp" id="bl-gp">' + a.plans.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + "</option>"; }).join("") + "</select></label>" +
        '<label class="fld"><span>' + T("Số tháng") + '</span><input class="inp" id="bl-gm" type="number" min="1" max="36" value="1"></label></div>' +
        '<label class="fld" style="margin-top:8px"><span>' + T("Ghi chú") + '</span><input class="inp" id="bl-gn"></label>' +
        '<button class="btn primary" id="bl-grant" style="margin-top:10px">' + T("Kích hoạt") + "</button></div></div></div>" +
      '<div class="panel" style="margin-top:14px"><div class="phead"><h2 style="font-size:.95rem">' + T("Bảng giá") + '</h2><div style="display:flex;gap:8px"><button class="btn ghost" id="bl-padd">' + T("Thêm gói") + '</button><button class="btn primary" id="bl-psave">' + T("Lưu bảng giá") + '</button></div></div><div class="pbody" id="bl-pedit">' +
        a.plans.map(planEditor).join("") + "</div></div>" +
      '<div class="panel" style="margin-top:14px"><div class="phead"><h2 style="font-size:.95rem">' + T("Khách hàng đang dùng gói") + '</h2></div><div class="pbody" style="padding:0">' +
        (a.subs.length ? '<div class="tbl-wrap" style="border:0;border-radius:0"><table><thead><tr><th>' + T("Tài khoản") + "</th><th>" + T("Gói") + "</th><th>" + T("Hết hạn ngày") + "</th><th>" + T("Trạng thái") + "</th></tr></thead><tbody>" +
          a.subs.map(function (s) { var p = a.plans.find(function (x) { return x.id === s.plan; }); return '<tr><td class="bl-mono">' + esc(s.owner) + "</td><td>" + esc(p ? p.name : s.plan) + "</td><td>" + fmtDate(s.periodEnd) + "</td><td>" + (s.active ? '<span class="badge b-ok">' + T("Còn hạn") + "</span>" : stBadge("expired")) + "</td></tr>"; }).join("") +
          "</tbody></table></div>" : '<p class="bl-muted" style="padding:18px 20px;margin:0">—</p>') + "</div></div>" +
      '<div class="panel" style="margin-top:14px"><div class="phead"><h2 style="font-size:.95rem">' + T("Giao dịch gần đây") + '</h2></div><div class="pbody" style="padding:0">' + payTable(a.payments, true) + "</div></div></div>";
  }
  function planEditor(p) {
    return '<div class="bl-pedit" data-plan><div class="bl-pgrid">' +
      '<label class="fld"><span>' + T("Mã gói") + '</span><input class="inp" data-k="id" value="' + esc(p.id) + '"></label>' +
      '<label class="fld"><span>' + T("Tên gói") + '</span><input class="inp" data-k="name" value="' + esc(p.name) + '"></label>' +
      '<label class="fld"><span>' + T("Giá tháng (USD)") + '</span><input class="inp" data-k="monthly" type="number" min="1" step="0.01" value="' + esc(p.monthly) + '"></label>' +
      '<label class="fld"><span>' + T("Giá năm (USD)") + '</span><input class="inp" data-k="yearly" type="number" min="1" step="0.01" value="' + esc(p.yearly) + '"></label></div>' +
      '<div class="bl-pgrid" style="margin-top:8px"><label class="fld"><span>' + T("Quyền lợi (VI, mỗi dòng 1 ý)") + '</span><textarea class="inp" data-k="vi">' + esc(((p.features || {}).vi || []).join("\n")) + "</textarea></label>" +
      '<label class="fld"><span>' + T("Quyền lợi (EN, mỗi dòng 1 ý)") + '</span><textarea class="inp" data-k="en">' + esc(((p.features || {}).en || []).join("\n")) + "</textarea></label></div>" +
      '<div style="display:flex;justify-content:space-between;margin-top:8px"><label class="bl-muted"><input type="checkbox" data-k="highlight"' + (p.highlight ? " checked" : "") + "> " + T("Nổi bật") + '</label><button class="lnk df-danger" data-pdel>' + T("Xoá") + "</button></div></div>";
  }
  function wireAdmin() {
    var box = $("#bl-pedit");
    var wireDel = function () { $$("[data-pdel]", box).forEach(function (b) { b.onclick = function () { b.closest("[data-plan]").remove(); }; }); };
    wireDel();
    $("#bl-padd").onclick = function () { box.insertAdjacentHTML("beforeend", planEditor({ id: "new", name: "New", monthly: 10, yearly: 100, features: { vi: [], en: [] } })); wireDel(); };
    $("#bl-psave").onclick = async function () {
      var b = this;
      var plans = $$("[data-plan]", box).map(function (el) {
        var v = function (k) { return $('[data-k="' + k + '"]', el); };
        return { id: v("id").value, name: v("name").value, monthly: v("monthly").value, yearly: v("yearly").value, highlight: v("highlight").checked, features: { vi: v("vi").value, en: v("en").value } };
      });
      b.disabled = true;
      try { await api("PUT", "/admin/plans", { plans: plans }); toast(T("Đã lưu bảng giá")); await load(); } catch (e) { toast(e.message); b.disabled = false; }
    };
    $("#bl-grant").onclick = async function () {
      var b = this; b.disabled = true;
      try {
        await api("POST", "/admin/grant", { username: $("#bl-gu").value, plan: $("#bl-gp").value, months: $("#bl-gm").value, note: $("#bl-gn").value });
        toast(T("Đã kích hoạt")); await load();
      } catch (e) { toast(e.message); b.disabled = false; }
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();
