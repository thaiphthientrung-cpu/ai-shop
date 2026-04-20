/**
 * Bổ sung mô tả / thông số tổng hợp từ nguồn công khai (DuckDuckGo Instant Answer).
 * Không thay thế dữ liệu kho; chỉ là tham khảo khi db.json không có cột thông số.
 */

const DEFAULT_UA = "ai-sales-shop/1.0 (retail consultation; +https://localhost)";

function compactWhitespace(s) {
  return String(s || "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * @param {string} query
 * @param {{ timeoutMs?: number, userAgent?: string }} [opts]
 * @returns {Promise<string | null>}
 */
export async function fetchDdgInstantSummary(query, opts = {}) {
  const q = compactWhitespace(query);
  if (q.length < 2) return null;

  const timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : 6500;
  const userAgent = opts.userAgent || DEFAULT_UA;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": userAgent, Accept: "application/json" },
    });
    if (!res.ok) return null;
    const j = await res.json();

    const parts = [];
    if (j.AbstractText) parts.push(String(j.AbstractText).trim());
    if (j.Answer) parts.push(String(j.Answer).trim());

    if (Array.isArray(j.RelatedTopics)) {
      for (const t of j.RelatedTopics) {
        if (parts.length >= 4) break;
        if (t && typeof t === "object" && t.Text) {
          parts.push(String(t.Text).trim());
        }
      }
    }

    const merged = parts.filter(Boolean).join("\n");
    if (!merged) return null;
    return merged.length > 1800 ? merged.slice(0, 1800) + "…" : merged;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function foldVi(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function messageImpliesRacketSpecQuestion(message) {
  const m = foldVi(message);
  const hasRacket =
    m.includes("vot") ||
    m.includes("cau long") ||
    m.includes("badminton") ||
    m.includes("racket");
  const specIntent =
    m.includes("thong so") ||
    m.includes("spec") ||
    m.includes("trong luong") ||
    m.includes("can nang") ||
    m.includes("diem can bang") ||
    m.includes("balance") ||
    m.includes("dau nang") ||
    m.includes("dau nhe") ||
    m.includes("stiff") ||
    m.includes("flex") ||
    m.includes("cung") ||
    m.includes("mem") ||
    m.includes("khung") ||
    m.includes("than vot") ||
    /\b[3456]u\b/.test(m) ||
    /\bg[23456]\b/.test(m) ||
    m.includes("lbs") ||
    m.includes("cang vot") ||
    m.includes("hay hon") ||
    m.includes("khac nhau") ||
    m.includes("nen chon") ||
    m.includes("co gi hay") ||
    m.includes("review") ||
    m.includes("danh gia");
  return hasRacket && specIntent;
}

export function rowLooksLikeBadmintonRacket(row) {
  const n = foldVi(row?.ten_sp || row?.ten_hoa_don || "");
  if (!n) return false;
  if (n.includes("vot cau long")) return true;
  if (n.startsWith("vot ") && (n.includes("yonex") || n.includes("lining") || n.includes("victor") || n.includes("mizuno"))) {
    return true;
  }
  if (n.includes("khung vot") || n.includes("vot -")) return true;
  return false;
}

/**
 * @param {string} message
 * @param {string | null} phone
 * @param {object[]} picks - hàng đã normalize từ inventory
 * @returns {Promise<string>} đoạn text để nối vào reply (có thể rỗng)
 */
export async function buildOnlineRacketSpecAddendum(message, phone, picks) {
  if (process.env.DISABLE_ONLINE_SPECS === "1") return "";

  if (!messageImpliesRacketSpecQuestion(message)) return "";

  const firstRacket = Array.isArray(picks) ? picks.find(rowLooksLikeBadmintonRacket) : null;

  let seed = "";
  if (firstRacket && rowLooksLikeBadmintonRacket(firstRacket)) {
    seed = String(firstRacket.ten_sp || firstRacket.ten_hoa_don || "").trim();
  }
  if (!seed) {
    seed = String(message || "").trim();
    if (phone) seed = seed.split(phone).join(" ").trim();
  }
  seed = seed.replace(/\b0\d{9}\b/g, " ").replace(/\s+/g, " ").trim();
  if (seed.length < 3) return "";

  const queries = [
    `${seed} badminton racket specifications`,
    `${seed} vợt cầu lông thông số`,
  ];

  let body = null;
  for (const q of queries) {
    body = await fetchDdgInstantSummary(q);
    if (body) break;
  }
  if (!body) {
    return `
📡 Tham khảo online: em không lấy được đoạn tóm tắt công khai lúc này (mạng/DuckDuckGo trả về trống). Anh/chị có thể gửi lại tên mẫu chính xác hoặc thử sau giúp em.
`.trimEnd();
  }

  return `
📎 Tham khảo nhanh (tổng hợp online — không thay cho thông số trên tem sản phẩm; giá & tồn kho lấy từ kho shop):
${body}
`.trimEnd();
}
