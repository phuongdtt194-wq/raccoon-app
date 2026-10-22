/* Raccoon — Quên mật khẩu (tự chèn vào khung đăng nhập; không sửa _app.js) */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  function LANG() { try { return localStorage.getItem("rc_lang") === "en" ? "en" : "vi"; } catch (e) { return "vi"; } }
  var EN = {
    "Quên mật khẩu?": "Forgot password?",
    "Raccoon — Quên mật khẩu": "Raccoon — Forgot password",
    "Nhập email bạn dùng để đăng nhập. Chúng tôi sẽ gửi link đặt lại mật khẩu.": "Enter the email you log in with. We'll send you a password reset link.",
    "Email": "Email", "Gửi link đặt lại": "Send reset link", "Quay lại đăng nhập": "Back to log in",
    "Raccoon — Đặt mật khẩu mới": "Raccoon — Set a new password",
    "Nhập mật khẩu mới cho tài khoản của bạn.": "Enter a new password for your account.",
    "Mật khẩu mới (tối thiểu 8 ký tự)": "New password (at least 8 characters)", "Nhập lại mật khẩu mới": "Repeat new password",
    "Lưu mật khẩu mới": "Save new password", "Hai mật khẩu không khớp": "Passwords do not match",
    "Mật khẩu tối thiểu 8 ký tự": "Password must be at least 8 characters", "Đang gửi…": "Sending…", "Lỗi mạng": "Network error",
    "Link đặt lại đã hết hạn hoặc đã được dùng. Hãy yêu cầu link mới.": "This reset link has expired or was already used. Please request a new one.",
    "Yêu cầu link mới": "Request a new link", "Hiện": "Show", "Ẩn": "Hide",
  };
  function T(s) { return LANG() === "en" && EN[s] ? EN[s] : s; }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  async function post(path, body) {
    var r = await fetch("/api/recover" + path, { method: "POST", headers: { "content-type": "application/json", "x-rc-lang": LANG() }, body: JSON.stringify(Object.assign({ lang: LANG() }, body)) });
    var d = await r.json().catch(function () { return {}; });
    return { status: r.status, data: d };
  }
  function show(el, on) { if (!el) return; el.hidden = !on; el.style.display = on ? "block" : "none"; }

  var token = null;
  try { token = new URLSearchParams(location.search).get("reset"); } catch (e) {}
  if (token && !/^[a-f0-9]{64}$/.test(token)) token = null;

  function mount() {
    var overlay = $("#login-overlay"), loginBox = $("#login-box");
    if (!overlay || !loginBox || $("#fp-box")) return;
    var parent = loginBox.parentNode;

    // Link "Quên mật khẩu?" ngay dưới nút Đăng nhập
    var link = document.createElement("div");
    link.style.cssText = "text-align:center;margin-top:10px;font-size:.85rem";
    link.innerHTML = '<a href="#" id="fp-open" style="color:var(--muted)"></a>';
    var loginBtn = $("#login-btn");
    if (loginBtn && loginBtn.parentNode === loginBox) loginBox.insertBefore(link, loginBtn.nextSibling); else loginBox.appendChild(link);

    var fp = document.createElement("div");
    fp.id = "fp-box"; fp.style.display = "none";
    parent.appendChild(fp);
    var rs = document.createElement("div");
    rs.id = "rs-box"; rs.style.display = "none";
    parent.appendChild(rs);

    function drawForgot(prefill) {
      fp.innerHTML =
        '<h2 style="font-size:1.1rem;margin-bottom:4px">' + T("Raccoon — Quên mật khẩu") + "</h2>" +
        '<p style="color:var(--muted);font-size:.85rem;margin-bottom:16px">' + T("Nhập email bạn dùng để đăng nhập. Chúng tôi sẽ gửi link đặt lại mật khẩu.") + "</p>" +
        '<label class="fld"><span>' + T("Email") + '</span><input class="inp" id="fp-email" type="email" autocomplete="email" placeholder="ban@congty.com" value="' + esc(prefill || "") + '"></label>' +
        '<div id="fp-msg" style="font-size:.82rem;min-height:18px;margin:4px 0"></div>' +
        '<button class="btn primary" id="fp-send" style="width:100%;justify-content:center">' + T("Gửi link đặt lại") + "</button>" +
        '<div style="text-align:center;margin-top:14px;font-size:.85rem"><a href="#" class="fp-back" style="color:var(--accent)">' + T("Quay lại đăng nhập") + "</a></div>";
      $("#fp-send").onclick = sendLink;
      $("#fp-email").addEventListener("keydown", function (e) { if (e.key === "Enter") sendLink(); });
      wireBack(fp);
    }
    async function sendLink() {
      var btn = $("#fp-send"), msg = $("#fp-msg"), email = ($("#fp-email").value || "").trim();
      msg.style.color = "var(--crit)"; msg.textContent = "";
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg.textContent = LANG() === "en" ? "Invalid email" : "Email không hợp lệ"; return; }
      var old = btn.textContent; btn.disabled = true; btn.textContent = T("Đang gửi…");
      try {
        var r = await post("/request", { email: email });
        msg.style.color = r.data.ok ? "var(--ok)" : "var(--crit)";
        msg.textContent = r.data.message || "";
        if (r.data.ok) { btn.disabled = true; btn.textContent = "✓"; return; }
      } catch (e) { msg.textContent = T("Lỗi mạng"); }
      btn.disabled = false; btn.textContent = old;
    }

    function drawReset(valid) {
      if (!valid) {
        rs.innerHTML = '<h2 style="font-size:1.1rem;margin-bottom:10px">' + T("Raccoon — Đặt mật khẩu mới") + "</h2>" +
          '<p style="color:var(--crit);font-size:.86rem">' + T("Link đặt lại đã hết hạn hoặc đã được dùng. Hãy yêu cầu link mới.") + "</p>" +
          '<button class="btn primary" id="rs-again" style="width:100%;justify-content:center;margin-top:10px">' + T("Yêu cầu link mới") + "</button>" +
          '<div style="text-align:center;margin-top:14px;font-size:.85rem"><a href="#" class="fp-back" style="color:var(--accent)">' + T("Quay lại đăng nhập") + "</a></div>";
        $("#rs-again").onclick = function () { clearToken(); go("forgot"); };
        wireBack(rs);
        return;
      }
      rs.innerHTML = '<h2 style="font-size:1.1rem;margin-bottom:4px">' + T("Raccoon — Đặt mật khẩu mới") + "</h2>" +
        '<p style="color:var(--muted);font-size:.85rem;margin-bottom:16px">' + T("Nhập mật khẩu mới cho tài khoản của bạn.") + "</p>" +
        '<label class="fld"><span>' + T("Mật khẩu mới (tối thiểu 8 ký tự)") + '</span><div style="position:relative"><input class="inp" id="rs-p1" type="password" autocomplete="new-password" style="padding-right:56px">' +
          '<button type="button" class="btn ghost" id="rs-eye" style="position:absolute;right:4px;top:50%;transform:translateY(-50%);padding:3px 8px;font-size:.72rem">' + T("Hiện") + "</button></div></label>" +
        '<label class="fld"><span>' + T("Nhập lại mật khẩu mới") + '</span><input class="inp" id="rs-p2" type="password" autocomplete="new-password"></label>' +
        '<div id="rs-msg" style="font-size:.82rem;min-height:18px;margin:4px 0"></div>' +
        '<button class="btn primary" id="rs-save" style="width:100%;justify-content:center">' + T("Lưu mật khẩu mới") + "</button>" +
        '<div style="text-align:center;margin-top:14px;font-size:.85rem"><a href="#" class="fp-back" style="color:var(--accent)">' + T("Quay lại đăng nhập") + "</a></div>";
      $("#rs-eye").onclick = function () {
        var on = $("#rs-p1").type === "password";
        $("#rs-p1").type = $("#rs-p2").type = on ? "text" : "password";
        this.textContent = T(on ? "Ẩn" : "Hiện");
      };
      $("#rs-p2").addEventListener("keydown", function (e) { if (e.key === "Enter") save(); });
      $("#rs-save").onclick = save;
      wireBack(rs);
      setTimeout(function () { $("#rs-p1").focus(); }, 50);
    }
    async function save() {
      var p1 = $("#rs-p1").value, p2 = $("#rs-p2").value, msg = $("#rs-msg"), btn = $("#rs-save");
      msg.style.color = "var(--crit)";
      if (p1.length < 8) { msg.textContent = T("Mật khẩu tối thiểu 8 ký tự"); return; }
      if (p1 !== p2) { msg.textContent = T("Hai mật khẩu không khớp"); return; }
      btn.disabled = true;
      try {
        var r = await post("/reset", { token: token, password: p1 });
        msg.style.color = r.data.ok ? "var(--ok)" : "var(--crit)";
        msg.textContent = r.data.message || "";
        if (r.data.ok) {
          var user = r.data.username;
          clearToken();
          setTimeout(function () {
            go("login");
            if ($("#login-user") && user) $("#login-user").value = user;
            if ($("#login-pass")) { $("#login-pass").value = ""; $("#login-pass").focus(); }
            var le = $("#login-err"); if (le) { le.style.color = "var(--ok)"; le.textContent = r.data.message; }
          }, 900);
          return;
        }
      } catch (e) { msg.textContent = T("Lỗi mạng"); }
      btn.disabled = false;
    }

    function clearToken() {
      token = null;
      try { var u = new URL(location.href); u.searchParams.delete("reset"); history.replaceState(null, "", u.pathname + u.search + u.hash); } catch (e) {}
    }
    function wireBack(box) {
      box.querySelectorAll(".fp-back").forEach(function (a) { a.onclick = function (e) { e.preventDefault(); clearToken(); go("login"); }; });
    }
    var current = "login";
    function go(which) {
      current = which;
      show(loginBox, which === "login");
      show($("#reg-box"), false);
      show(fp, which === "forgot");
      show(rs, which === "reset");
      if (which === "forgot") { drawForgot(($("#login-user") || {}).value && /@/.test($("#login-user").value) ? $("#login-user").value.trim() : ""); setTimeout(function () { $("#fp-email").focus(); }, 50); }
    }
    function label() { var a = $("#fp-open"); if (a) a.textContent = T("Quên mật khẩu?"); }
    $("#fp-open").onclick = function (e) { e.preventDefault(); go("forgot"); };
    label();

    // Đổi ngôn ngữ → vẽ lại phần đang mở
    var lt = $("#login-lang");
    if (lt) lt.addEventListener("click", function () {
      setTimeout(function () {
        label();
        if (current === "forgot") drawForgot(($("#fp-email") || {}).value);
        if (current === "reset") checkAndDraw();
      }, 0);
    });

    async function checkAndDraw() {
      var valid = false;
      try { valid = !!(await post("/check", { token: token })).data.valid; } catch (e) {}
      drawReset(valid);
    }
    // Mở từ link trong email (?reset=...)
    if (token) {
      overlay.style.display = "flex";
      go("reset");
      checkAndDraw();
      // nếu _app.js ẩn overlay vì đang đăng nhập sẵn, vẫn giữ form đặt lại hiển thị
      setTimeout(function () { if (token) overlay.style.display = "flex"; }, 800);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();
