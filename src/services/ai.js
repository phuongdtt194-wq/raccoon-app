// Soạn đơn báo cáo / kháng cáo bằng AI (tuỳ chọn).
// Hỗ trợ Anthropic (Claude) và OpenAI — cắm key nào dùng key đó.
// Mục tiêu: mỗi lần tạo ra một bản diễn đạt KHÁC NHAU theo đúng bối cảnh,
// tránh hàng loạt người gửi nội dung giống hệt (bị coi là spam/bị bỏ qua).
// KHÔNG tự gửi đi — chỉ trả về văn bản để người dùng xem lại, chỉnh, rồi gửi.

const config = require("../config");

// Nhãn người tiếp nhận theo từng loại kênh (để model viết đúng giọng).
const TARGET_LABEL = {
  registrar: "bộ phận chống lạm dụng (abuse) của nhà đăng ký tên miền (registrar)",
  host: "bộ phận abuse của nhà cung cấp hosting/hạ tầng",
  cloudflare: "bộ phận Trust & Safety của Cloudflare",
  google: "Google Safe Browsing",
  spamhaus: "Spamhaus (đề nghị niêm yết DBL)",
  dmca: "DMCA Designated Agent / bộ phận bản quyền",
  scam: "bộ phận abuse của registrar/hosting (website cờ bạc trái phép / lừa đảo)",
  urlhaus: "URLhaus / abuse.ch",
};

function pickProvider() {
  const p = (config.aiProvider || "").toLowerCase();
  if (p === "anthropic" && config.anthropicKey) return "anthropic";
  if (p === "openai" && config.openaiKey) return "openai";
  if (config.anthropicKey) return "anthropic";
  if (config.openaiKey) return "openai";
  return null;
}

function buildPrompt({ kind, domain, brand, evidence, receiver, target }) {
  const label = TARGET_LABEL[target] || receiver || "bộ phận tiếp nhận vi phạm";
  const common =
    "Bạn là trợ lý pháp lý/bảo mật, soạn văn bản TIẾNG VIỆT trang trọng, rõ ràng, lịch sự, đúng mực.\n" +
    "QUY TẮC BẮT BUỘC:\n" +
    "- Chỉ dựa trên thông tin được cung cấp; KHÔNG bịa thêm tình tiết, số liệu, hay cáo buộc không có căn cứ.\n" +
    "- Diễn đạt tự nhiên và KHÁC BIỆT mỗi lần (không dùng khuôn mẫu cứng), nhưng vẫn giữ đủ các yếu tố cần thiết.\n" +
    "- Chừa chỗ trống (dấu gạch ____) cho thông tin liên hệ mà người gửi sẽ tự điền.\n" +
    "- Xuất ra VĂN BẢN THUẦN (plain text), KHÔNG markdown, KHÔNG giải thích thêm ngoài nội dung lá đơn.";

  if (kind === "appeal") {
    return {
      system: common,
      user:
        "Soạn THƯ KHÁNG CÁO / yêu cầu gỡ cờ (false positive) gửi " + label + ".\n" +
        "Tên miền/website: " + domain + "\n" +
        (brand ? "Chủ sở hữu/thương hiệu: " + brand + "\n" : "") +
        "Bằng chứng kèm theo: " + (evidence || "(giấy tờ sở hữu hợp pháp, kết quả rà soát sạch)") + "\n\n" +
        "Nội dung cần nêu: khẳng định đây là dịch vụ/website hợp pháp, không vi phạm; đề nghị xem xét lại và gỡ cảnh báo/khôi phục trạng thái; nêu các biện pháp đã thực hiện phù hợp với kênh tiếp nhận.",
    };
  }

  // report (mặc định)
  const dmcaExtra =
    target === "dmca"
      ? "\nĐÂY LÀ THÔNG BÁO DMCA: phải có song ngữ phần tuyên bố bắt buộc: (1) tuyên bố thiện chí (good faith belief), (2) tuyên bố chính xác và chịu trách nhiệm trước pháp luật (under penalty of perjury) rằng người gửi là chủ sở hữu hoặc được uỷ quyền. Có dòng chữ ký điện tử và ngày."
      : "";
  const scamExtra =
    target === "scam"
      ? "\nĐÂY LÀ TỐ CÁO WEBSITE CỜ BẠC TRÁI PHÉP / LỪA ĐẢO: nêu rõ dấu hiệu tổ chức/quảng bá cờ bạc trái phép và/hoặc lừa đảo chiếm đoạt tài sản, vi phạm pháp luật Việt Nam và chính sách AUP của nhà cung cấp; đề nghị kiểm tra, gỡ bỏ/tạm ngừng dịch vụ; ghi chú vụ việc đã/đang được trình báo cơ quan chức năng có thẩm quyền."
      : "";

  return {
    system: common,
    user:
      "Soạn ĐƠN BÁO CÁO VI PHẠM (abuse report) gửi " + label + ".\n" +
      "Tên miền/website vi phạm: " + domain + "\n" +
      (brand ? "Thương hiệu bị giả mạo (nếu có): " + brand + "\n" : "") +
      "Bằng chứng kèm theo: " + (evidence || "(ảnh chụp trang giả mạo, so sánh trang gốc, bản ghi WHOIS/DNS)") + "\n" +
      "Có tiêu đề đơn, kính gửi, ngày tháng, phần nội dung mô tả hành vi vi phạm, đề nghị xử lý, mục bằng chứng, và phần thông tin liên hệ để trống cho người gửi điền." +
      dmcaExtra + scamExtra,
  };
}

async function callAnthropic({ system, user }) {
  const model = config.aiModel || "claude-3-5-haiku-latest";
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        "content-type": "application/json",
        "x-api-key": config.anthropicKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 1200,
        temperature: 0.85,
        system,
        messages: [{ role: "user", content: user }],
      }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, reason: (data && data.error && data.error.message) || ("HTTP " + res.status) };
    const text = (data.content || []).map((b) => b.text || "").join("").trim();
    if (!text) return { ok: false, reason: "AI không trả về nội dung" };
    return { ok: true, text, provider: "anthropic", model };
  } catch (e) {
    return { ok: false, reason: e && e.name === "AbortError" ? "Hết thời gian chờ AI" : String(e && e.message || e) };
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenAI({ system, user }) {
  const model = config.aiModel || "gpt-4o-mini";
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + config.openaiKey,
      },
      body: JSON.stringify({
        model,
        max_tokens: 1200,
        temperature: 0.85,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, reason: (data && data.error && data.error.message) || ("HTTP " + res.status) };
    const text = ((((data.choices || [])[0] || {}).message || {}).content || "").trim();
    if (!text) return { ok: false, reason: "AI không trả về nội dung" };
    return { ok: true, text, provider: "openai", model };
  } catch (e) {
    return { ok: false, reason: e && e.name === "AbortError" ? "Hết thời gian chờ AI" : String(e && e.message || e) };
  } finally {
    clearTimeout(timer);
  }
}

// kind: "report" | "appeal"
async function aiDraft({ kind, domain, brand, evidence, receiver, target }) {
  if (!domain) return { ok: false, reason: "Thiếu tên miền" };
  const provider = pickProvider();
  if (!provider) return { ok: false, reason: "Chưa cấu hình AI key (ANTHROPIC_API_KEY hoặc OPENAI_API_KEY) ở backend" };
  const prompt = buildPrompt({ kind: kind === "appeal" ? "appeal" : "report", domain, brand, evidence, receiver, target });
  return provider === "anthropic" ? callAnthropic(prompt) : callOpenAI(prompt);
}

module.exports = { aiDraft };
