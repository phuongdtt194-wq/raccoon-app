// Google chuyển về đây sau khi đăng nhập → gửi mã cho máy chủ bằng phiên Raccoon đang mở, rồi về trang Search Console
(async function () {
  var q = new URLSearchParams(location.search), en = false, m = document.getElementById("m");
  try { en = localStorage.getItem("rc_lang") === "en"; } catch (e) { /* bỏ qua */ }
  history.replaceState(null, "", location.pathname); // không để mã đăng nhập lại trên thanh địa chỉ
  m.textContent = en ? "Connecting Google…" : "Đang kết nối Google…";
  try {
    var r = await fetch("/api/defense/gsc/oauth", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json", "x-rc-lang": en ? "en" : "vi" }, body: JSON.stringify({ code: q.get("code"), state: q.get("state"), error: q.get("error") }) });
    var d = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(d.error || "HTTP " + r.status);
    location.replace("/#gsc");
  } catch (e) { m.textContent = (en ? "Not connected: " : "Chưa kết nối được: ") + e.message; }
})();
