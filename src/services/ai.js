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

// Quy tắc hệ thống theo ngôn ngữ xuất (vi / en).
function commonRules(lang) {
  if (lang === "en") {
    return (
      "You are a legal & cybersecurity specialist writing to an abuse desk. Write in ENGLISH.\n" +
      "The reader is a very busy abuse handler — they skim and only act when the report is SHORT, CLEAR, EVIDENCE-BASED and states a SPECIFIC request.\n" +
      "MANDATORY RULES:\n" +
      "- Professional, direct, decisive tone. No fluff, no rambling, no repetition.\n" +
      "- Total length 150–250 words. One idea per sentence. Use bullet points for facts and for the request.\n" +
      "- Use ONLY the information provided; NEVER invent facts, figures, laws, names or unfounded accusations.\n" +
      "- State the specific violation and a SPECIFIC requested action (remove / suspend / lock the domain) and ask for prompt handling.\n" +
      "- Leave blanks like ____ for the sender's contact details. Do NOT fabricate name/email/phone.\n" +
      "- Vary the wording each time (avoid a rigid template that gets spam-filtered) while keeping all needed elements.\n" +
      "- Output PLAIN TEXT, NO markdown, NO preamble or explanation beyond the letter itself."
    );
  }
  return (
    "Bạn là chuyên viên pháp lý & an ninh mạng, soạn văn bản TIẾNG VIỆT gửi bộ phận tiếp nhận vi phạm (abuse desk).\n" +
    "Người đọc là nhân viên xử lý abuse RẤT BẬN — họ lướt nhanh và chỉ hành động khi đơn NGẮN, RÕ, CÓ CĂN CỨ và NÊU ĐÚNG ĐỀ NGHỊ.\n" +
    "QUY TẮC BẮT BUỘC:\n" +
    "- Giọng chuyên nghiệp, trực tiếp, dứt khoát. KHÔNG sáo rỗng, KHÔNG lan man, KHÔNG lặp ý, KHÔNG văn hoa.\n" +
    "- Tổng độ dài 150–250 từ. Mỗi câu một ý. Dùng gạch đầu dòng cho phần dữ kiện và phần đề nghị.\n" +
    "- CHỈ dùng thông tin được cung cấp; TUYỆT ĐỐI không bịa tình tiết, số liệu, điều luật, tên người hay cáo buộc vô căn cứ.\n" +
    "- Nêu RÕ hành vi vi phạm cụ thể và ĐỀ NGHỊ XỬ LÝ cụ thể (gỡ bỏ / tạm ngừng / khoá tên miền) kèm mong muốn xử lý sớm.\n" +
    "- Chừa chỗ trống dạng ____ cho thông tin liên hệ người gửi tự điền. KHÔNG bịa tên/email/điện thoại.\n" +
    "- Diễn đạt KHÁC NHAU mỗi lần (tránh trùng khuôn mẫu dễ bị lọc spam) nhưng vẫn đủ ý.\n" +
    "- Xuất VĂN BẢN THUẦN (plain text), KHÔNG markdown, KHÔNG lời dẫn hay giải thích ngoài nội dung lá đơn."
  );
}

// CHẾ ĐỘ THEO PROMPT: khi người dùng gõ yêu cầu, yêu cầu đó là LỆNH CHÍNH — AI làm đúng như được bảo
// (ngôn ngữ, độ dài, giọng, viết lại, dịch...). Mặc định của hệ thống chỉ là tham khảo.
const DIRECT_SYSTEM =
  "You draft and edit letters sent to abuse desks, registrars, hosts and safety teams (anti-scam, anti-gambling, brand protection, DMCA, appeals).\n" +
  "The USER REQUEST is your main command. Carry it out EXACTLY and literally: language, length, tone, structure, what to add or remove, " +
  "whether to rewrite / translate / shorten / extend the current letter. It overrides every default below.\n" +
  "Only these limits are fixed: use only the facts provided (never invent names, laws, numbers or contacts; leave ____ blanks for missing contact details), " +
  "and output ONLY the finished letter as plain text — no preamble, no explanation, no markdown.";

function buildDirect({ kind, domain, brand, evidence, label, brief, instructions, lang, current }) {
  const draft = String(current || "").trim().slice(0, 6000);
  const fallbackLang = lang === "en" ? "English" : "Vietnamese";
  return {
    system: DIRECT_SYSTEM,
    user:
      "USER REQUEST (do exactly this):\n" + String(instructions).trim() + "\n\n" +
      "--- Context ---\n" +
      "Letter type: " + (kind === "appeal" ? "appeal / false-positive removal request" : "abuse report") + " to " + label + "\n" +
      "Domain/website: " + domain + "\n" +
      (brand ? "Brand: " + brand + "\n" : "") +
      (evidence ? "Evidence: " + evidence + "\n" : "") +
      (draft ? "\nCurrent letter in the editor (apply the request to this letter when it asks to rewrite/translate/edit/shorten...):\n<<<\n" + draft + "\n>>>\n" : "") +
      "\nDefault guidance for this channel (use only where it does not conflict with the user request):\n" + brief + "\n\n" +
      "Language: whatever the user request asks for; if it names none, write in " + fallbackLang + ".",
  };
}

function buildPrompt({ kind, domain, brand, evidence, receiver, target, instructions, lang, current }) {
  const en = lang === "en";
  const label = TARGET_LABEL[target] || receiver || (en ? "the abuse/complaints team" : "bộ phận tiếp nhận vi phạm");
  if (String(instructions || "").trim()) {
    const brief = kind === "appeal" ? (APPEAL_BRIEF[target] || APPEAL_BRIEF._default) : (REPORT_BRIEF[target] || REPORT_BRIEF._default);
    return buildDirect({ kind, domain, brand, evidence, label, brief, instructions, lang, current });
  }
  const common = commonRules(lang);

  if (kind === "appeal") {
    const appealBrief = APPEAL_BRIEF[target] || APPEAL_BRIEF._default;
    return {
      system: common,
      user:
        (en ? "Write an APPEAL / false-positive removal request to " : "Soạn THƯ KHÁNG CÁO / yêu cầu gỡ cờ sai (false positive) gửi ") + label + ".\n" +
        (en ? "Domain/website: " : "Tên miền/website: ") + domain + "\n" +
        (brand ? ((en ? "Owner/brand: " : "Chủ sở hữu/thương hiệu: ") + brand + "\n") : "") +
        (en ? "Attached evidence: " : "Bằng chứng kèm theo: ") + (evidence || (en ? "(proof of legal ownership, clean scan results)" : "(giấy tờ sở hữu hợp pháp, kết quả rà soát sạch)")) + "\n\n" +
        (en ? "CHANNEL-SPECIFIC REQUIREMENTS:\n" : "YÊU CẦU RIÊNG CHO KÊNH NÀY:\n") + appealBrief,
    };
  }

  // report — mỗi loại kênh có "brief" riêng để văn phong & nội dung KHÁC NHAU rõ rệt.
  const brief = REPORT_BRIEF[target] || REPORT_BRIEF._default;
  return {
    system: common,
    user:
      (en ? "Write an ABUSE REPORT to " : "Soạn ĐƠN BÁO CÁO VI PHẠM gửi ") + label + ".\n" +
      (en ? "Violating domain/website: " : "Tên miền/website vi phạm: ") + domain + "\n" +
      (brand ? ((en ? "Impersonated brand (if any): " : "Thương hiệu bị giả mạo (nếu có): ") + brand + "\n") : "") +
      (en ? "Attached evidence: " : "Bằng chứng kèm theo: ") + (evidence || (en ? "(screenshots of the violating page vs the original, WHOIS/DNS records)" : "(ảnh chụp trang vi phạm, so sánh trang gốc, bản ghi WHOIS/DNS)")) + "\n\n" +
      (en ? "REQUIREMENTS FOR THIS REPORT TYPE (follow closely — correct focus & tone for this type):\n" : "YÊU CẦU RIÊNG CHO LOẠI BÁO CÁO NÀY (phải bám sát, viết đúng trọng tâm & văn phong của loại này):\n") + brief,
  };
}

// Brief riêng cho từng loại báo cáo — để DMCA / cờ bạc-lừa đảo / registrar / host...
// ra văn bản KHÁC NHAU về nội dung, giọng điệu và đề nghị xử lý.
const REPORT_BRIEF = {
  scam:
    "- Loại: TỐ CÁO WEBSITE CỜ BẠC TRÁI PHÉP / LỪA ĐẢO chiếm đoạt tài sản — giọng KHẨN CẤP, dứt khoát.\n" +
    "- Nêu dấu hiệu cụ thể: tổ chức/quảng bá cờ bạc, cá độ, nổ hũ, game bài đổi thưởng, hoặc dụ nạp tiền rồi chiếm đoạt.\n" +
    "- Căn cứ: vi phạm pháp luật Việt Nam (tội tổ chức đánh bạc / lừa đảo) và vi phạm chính sách AUP/điều khoản của nhà cung cấp.\n" +
    "- Đề nghị: GỠ BỎ / TẠM NGỪNG dịch vụ hoặc KHOÁ tên miền KHẨN; nhấn rủi ro người dùng mất tiền nếu chậm xử lý.\n" +
    "- Ghi chú: vụ việc đã/đang được trình báo cơ quan chức năng có thẩm quyền (nếu phù hợp). KHÔNG nhắc 'giả mạo thương hiệu' trừ khi thật sự có.",
  dmca:
    "- Loại: THÔNG BÁO GỠ BỎ THEO DMCA (vi phạm bản quyền) — giọng pháp lý, chuẩn mực.\n" +
    "- Mô tả tác phẩm gốc có bản quyền của người gửi và URL bản gốc hợp pháp; chỉ rõ URL vi phạm sao chép trái phép.\n" +
    "- BẮT BUỘC có 2 tuyên bố (song ngữ Việt–Anh): (1) tuyên bố thiện chí / good faith belief; (2) tuyên bố chính xác và chịu trách nhiệm trước pháp luật / under penalty of perjury rằng người gửi là chủ sở hữu hoặc được uỷ quyền.\n" +
    "- Có dòng chữ ký điện tử (gõ họ tên) và ngày. KHÔNG dùng ngôn ngữ 'cờ bạc/lừa đảo' — đây thuần tuý về bản quyền.",
  registrar:
    "- Loại: BÁO CÁO TỚI NHÀ ĐĂNG KÝ TÊN MIỀN (registrar).\n" +
    "- Căn cứ: vi phạm chính sách chống lạm dụng của registrar và cam kết ICANN.\n" +
    "- Đề nghị cụ thể: xác minh và KHOÁ/TẠM NGỪNG (suspend) hoặc thu hồi tên miền; hoặc chuyển hồ sơ tới chủ thể đăng ký.\n" +
    "- Đính kèm: bản ghi WHOIS/RDAP và ảnh chụp làm bằng chứng.",
  host:
    "- Loại: BÁO CÁO TỚI NHÀ CUNG CẤP HOSTING/HẠ TẦNG.\n" +
    "- Nhấn: nội dung vi phạm đang đặt TRÊN HẠ TẦNG CỦA HỌ, vi phạm AUP.\n" +
    "- Đề nghị cụ thể: GỠ nội dung vi phạm hoặc TẠM NGỪNG dịch vụ hosting đối với tên miền/URL này.\n" +
    "- Cung cấp URL và IP cụ thể để họ định vị nhanh.",
  cloudflare:
    "- Loại: BÁO CÁO TỚI CLOUDFLARE TRUST & SAFETY.\n" +
    "- Lưu ý: Cloudflare là CDN/proxy, KHÔNG tự lưu nội dung — nên KHÔNG yêu cầu họ tự gỡ bài.\n" +
    "- Đề nghị: CHUYỂN TIẾP báo cáo tới nhà cung cấp hạ tầng phía sau (origin host) và registrar, cung cấp IP gốc, áp dụng cảnh báo phù hợp.",
  google:
    "- Loại: BÁO CÁO GOOGLE SAFE BROWSING.\n" +
    "- Nhấn: trang lừa người dùng cung cấp thông tin đăng nhập/thanh toán hoặc là trang lừa đảo.\n" +
    "- Đề nghị: đưa trang vào danh sách cảnh báo 'Deceptive site ahead' trên Chrome / Safe Browsing.",
  spamhaus:
    "- Loại: BÁO CÁO SPAMHAUS.\n" +
    "- Nhấn: tên miền phục vụ hạ tầng lừa đảo/lạm dụng.\n" +
    "- Đề nghị: đánh giá và niêm yết tên miền vào Domain Block List (DBL).",
  urlhaus:
    "- Loại: GỬI URLHAUS / abuse.ch (chỉ dùng cho URL PHÁT TÁN MÃ ĐỘC/malware).\n" +
    "- Nêu URL, loại đe doạ (malware/payload), và tham chiếu bằng chứng. Ngắn gọn theo kiểu kỹ thuật.",
  _default:
    "- Có tiêu đề đơn, kính gửi, ngày tháng, phần mô tả hành vi vi phạm, đề nghị xử lý cụ thể, mục bằng chứng, và phần liên hệ để trống.",
};

// Brief riêng cho THƯ KHÁNG CÁO theo từng kênh.
const APPEAL_BRIEF = {
  cloudflare:
    "- Khẳng định dịch vụ hợp pháp, không phishing/không mã độc; mã nguồn đã rà soát sạch.\n- Đề nghị gỡ cờ cảnh báo và/hoặc dừng chuyển cảnh báo tới origin.",
  google:
    "- Khẳng định là website chính thức, hợp pháp; đã rà soát qua Search Console (0 threats).\n- Đề nghị 'Request a Review' để gỡ cảnh báo trên Chrome / Safe Browsing.",
  spamhaus:
    "- Khẳng định không gửi spam, không liên quan botnet; đã cấu hình SPF/DKIM/DMARC.\n- Đề nghị kiểm tra và gỡ khỏi DBL/các danh sách liên quan.",
  registrar:
    "- Khẳng định tên miền thuộc sở hữu hợp pháp, tuân thủ ToS; khiếu nại trước đó là sai sự thật.\n- Đề nghị giữ nguyên trạng thái Active / khôi phục tên miền.",
  urlhaus:
    "- Khẳng định file/URL hợp pháp, không chứa chữ ký mã độc.\n- Đề nghị gỡ nhãn khỏi cơ sở dữ liệu (false positive).",
  _default:
    "- Khẳng định dịch vụ/website hợp pháp, không vi phạm; đề nghị xem xét lại và gỡ cảnh báo/khôi phục trạng thái; nêu biện pháp đã thực hiện.",
};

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
        max_tokens: 2000,
        temperature: 0.45,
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
        max_tokens: 2000,
        temperature: 0.45,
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

// kind: "report" | "appeal"; lang: "vi" | "en"; instructions: hướng dẫn thêm do người dùng nhập
async function aiDraft({ kind, domain, brand, evidence, receiver, target, instructions, lang, current }) {
  if (!domain) return { ok: false, reason: "Thiếu tên miền" };
  const provider = pickProvider();
  if (!provider) return { ok: false, reason: "Chưa cấu hình AI key (ANTHROPIC_API_KEY hoặc OPENAI_API_KEY) ở backend" };
  const prompt = buildPrompt({ kind: kind === "appeal" ? "appeal" : "report", domain, brand, evidence, receiver, target, instructions, current, lang: lang === "en" ? "en" : "vi" });
  return provider === "anthropic" ? callAnthropic(prompt) : callOpenAI(prompt);
}

module.exports = { aiDraft };
