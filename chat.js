// chat.js

import { getCustomerByPhone } from "./customerService.js";
import {
  buildPriceText,
  formatCurrency,
  computeCustomerFinalPrice,
} from "./pricing.js";
import { calcRfmDiscount, computeRfmInputsFromHistory } from "./rfm.js";
import { searchCatalog, suggestByPriceBand } from "./inventory.js";
import { extractBudgetHints } from "./vnd.js";
import { buildOnlineRacketSpecAddendum } from "./onlineSpecs.js";

function foldName(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const QUERY_STOPWORDS = new Set([
  "check",
  "tu",
  "van",
  "gia",
  "giam",
  "cho",
  "ve",
  "voi",
  "mua",
  "ban",
  "bao",
  "báo",
  "em",
  "chi",
  "anh",
  "sp",
  "san",
  "pham",
  "hang",
  "nhu",
  "cau",
  "hoi",
  "the",
  "nao",
  "gi",
  "tra",
  "loi",
  "xin",
  "cam",
  "on",
  "a",
  "ạ",
  "ạc",
  "nhe",
  "giup",
  "minh",
  "toi",
  "là",
  "la",
  "của",
  "cua",
  "về",
  "ve",
  "thông",
  "thong",
  "tin",
  "sdt",
  "sđt",
]);

/** Bỏ từ dư trong tin nhắn nhân viên để token search khớp sản phẩm. */
function cleanProductQueryText(s) {
  return String(s || "")
    .split(/\s+/)
    .map(w => foldName(w.replace(/[^\w\u00C0-\u024F]/g, "")))
    .filter(w => w.length > 0 && !QUERY_STOPWORDS.has(w))
    .join(" ")
    .trim();
}

/** Gộp dòng trùng tên hiển thị (cùng ten_sp, khác mã vạch) — ưu tiên SKU tồn cao hơn. */
function dedupePicksByTitle(picks) {
  if (!picks || !picks.length) return picks;
  const bestByTitle = new Map();
  for (const r of picks) {
    const k = foldName(r.ten_sp || r.ten_hoa_don || "");
    if (!k) continue;
    const prev = bestByTitle.get(k);
    if (!prev || Number(r._ton_kho) > Number(prev._ton_kho)) bestByTitle.set(k, r);
  }
  const seen = new Set();
  const ordered = [];
  for (const r of picks) {
    const k = foldName(r.ten_sp || r.ten_hoa_don || "");
    if (!k) continue;
    if (seen.has(k)) continue;
    seen.add(k);
    ordered.push(bestByTitle.get(k));
  }
  const untitled = picks.filter(r => !foldName(r.ten_sp || r.ten_hoa_don || ""));
  return [...ordered, ...untitled];
}

/** Một dòng tư vấn ngắn theo tên SP — chỉ thêm khi khớp, tránh lan man. */
const QUICK_ADVICE_RULES = [
  {
    test: ten => foldName(ten).includes("turbo charging") && foldName(ten).includes("20d"),
    line:
      "Lining Turbo Charging 20D: đặt trong dòng Turbo Charging — thường hướng lối tấn công, ép cầu, đập liên tục hơn; hợp người thích đánh nặng tay, chủ động lên lưới.",
  },
  {
    test: ten => foldName(ten).includes("hc1200"),
    line:
      "Lining HC1200: tầm giá mềm hơn, thường dễ tiếp cận cho người chơi phong trào / mới lên vợt carbon; phù hợp khách cần vợt ổn định, không quá “nặng đầu” so với dòng Turbo Charging.",
  },
];

function buildQuickConsultBlock(rows) {
  if (!rows || !rows.length) return "";
  const seen = new Set();
  const lines = [];
  for (const r of rows) {
    const ten = r.ten_sp || r.name || "";
    for (const { test, line } of QUICK_ADVICE_RULES) {
      if (test(ten) && !seen.has(line)) {
        seen.add(line);
        lines.push(`• ${line}`);
      }
    }
  }
  if (!lines.length) return "";
  return `\n⚡ Tư vấn nhanh\n${lines.join("\n")}`;
}

/**
 * Danh sách giá theo từng SKU — trọng tâm: tên SP, tồn, giá bán, giá sau giảm (khi có RFM).
 */
function buildProductPriceList(rows, rfmNominalPercent, maxItems = 5) {
  if (!rows || !rows.length) {
    return "\n📦 Chưa lọc được mẫu trong kho. Nhập rõ tên / mã vạch (vd: Turbo Charging 20D, HC1200).\n";
  }

  let block = `\n💰 Báo giá từng sản phẩm\n`;
  block += `────────────\n`;

  rows.slice(0, maxItems).forEach(r => {
    const ban = r._don_gia_ban;
    const nhap = r._don_gia_nhap;
    const ten = r.ten_sp || r.name || "—";
    const p = computeCustomerFinalPrice(ban, nhap, rfmNominalPercent, ten);
    block += `\n🏸 ${ten}\n`;
    block += `   📦 Tồn: ${r._ton_kho}\n`;
    block += `   💵 Giá bán: ${formatCurrency(ban)} đ\n`;
    if (rfmNominalPercent > 0) {
      block += `   ✨ Giá sau giảm: ${formatCurrency(p.finalPrice)} đ\n`;
    }
    if (r._photo_url) {
      block += `   🖼️ ${r._photo_url}\n`;
    }
  });

  return block;
}

function extractBarcodeLike(message) {
  const m = String(message || "").match(/\b([A-Z]{2,}\d{2,}[-\dA-Z]{4,})\b/i);
  return m ? m[1] : "";
}

/**
 * Phần tin nhắn còn lại sau khi bỏ SĐT / giá / ký hiệu tiền → dùng tìm ten_sp
 */
function extractProductQuery(message, phone) {
  let s = String(message || "");
  if (phone) s = s.split(phone).join(" ");
  s = s.replace(/(?:\+84|0084|84)(\d{9})\b/g, " ");
  s = s.replace(/\b0\d{9}\b/g, " ");
  s = s.replace(/\b\d{9}\b/g, " ");
  s = s.replace(/\b\d{6,}\b/g, " ");
  s = s.replace(/\b\d+(?:[.,]\d+)?\s*[-–]\s*\d+(?:[.,]\d+)?\s*tr(?:iệu)?\b/gi, " ");
  s = s.replace(/\b\d+(?:[.,]\d+)?\s*tr(?:iệu)?\b/gi, " ");
  s = s.replace(/\b\d+(?:[.,]\d+)?\s*k\b/gi, " ");
  s = s.replace(/\b[A-Z]{2,}\d{2,}[-\dA-Z]{4,}\b/gi, " ");
  s = s.replace(/[^\w\s\u00C0-\u024F]/gi, " ");
  return s.replace(/\s+/g, " ").trim();
}

/**
 * Lấy SĐT VN từ tin nhắn (hỗ trợ 0xx, +84, 84, hoặc 9 số)
 */
function extractPhone(message) {
  const m84 = message.match(/(?:\+84|0084|84)(?:\s*)(\d{9})\b/);
  if (m84) return "0" + m84[1];

  const m10 = message.match(/\b(0\d{9})\b/);
  if (m10) return m10[1];

  const m9 = message.match(/\b(\d{9})\b/);
  if (m9) return "0" + m9[1];

  return null;
}

/**
 * Tìm giá trong tin (bỏ qua dãy số trùng / là phần của SĐT)
 */
function extractPrice(message, phoneNormalized) {
  const pDigits = (phoneNormalized || "").replace(/\D/g, "");
  const candidates = message.match(/\d{6,}/g) || [];

  for (const c of candidates) {
    const cd = String(c).replace(/\D/g, "");
    if (cd === pDigits) continue;
    if (pDigits.length === 10 && cd === pDigits.slice(1)) continue;
    if (pDigits.length === 10 && cd === pDigits) continue;
    if (pDigits.length === 10 && pDigits === "0" + cd) continue;
    const n = Number(c);
    if (n > 0) return n;
  }
  return null;
}

function resolvePicksForMessage(message, phone) {
  const basePrice = extractPrice(message, phone);
  const budget = extractBudgetHints(message);
  const priceMid = basePrice != null ? basePrice : budget.mid;
  const priceMin = basePrice != null ? Math.round(basePrice * 0.88) : budget.min;
  const priceMax = basePrice != null ? Math.round(basePrice * 1.12) : budget.max;
  const queryText = extractProductQuery(message, phone);
  const barcodeHint = extractBarcodeLike(message);

  let picks = [];
  if (barcodeHint.length >= 6) {
    picks = searchCatalog({
      queryText: "",
      barcodeHint,
      limit: 5,
      oldestStockFirst: true,
    });
  }
  if (!picks.length && queryText.length >= 2) {
    picks = searchCatalog({
      queryText: cleanProductQueryText(queryText),
      priceMin: priceMin || 0,
      priceMax: priceMax || 0,
      limit: 5,
      oldestStockFirst: true,
      tokenMatch: "all",
    });
  }
  if (!picks.length && priceMid > 0) {
    picks = suggestByPriceBand(priceMid, 0.22, 5);
  }
  return picks;
}

/** Tách nhiều cụm từ khóa (hai mẫu trong một tin) rồi gộp kết quả lọc kho. */
function resolvePicksMultiQuery(message, phone) {
  let s = extractProductQuery(message, phone);
  if (s.length < 2) return [];

  const chunks = s
    .split(/\s+(?:và|va|,)\s+|\s+vs\.?\s+/i)
    .map(c => cleanProductQueryText(c.trim()))
    .filter(c => c.length >= 2);

  if (chunks.length < 2) return [];

  const basePrice = extractPrice(message, phone);
  const budget = extractBudgetHints(message);
  const priceMid = basePrice != null ? basePrice : budget.mid;
  const priceMin = basePrice != null ? Math.round(basePrice * 0.88) : budget.min;
  const priceMax = basePrice != null ? Math.round(basePrice * 1.12) : budget.max;
  const barcodeHint = extractBarcodeLike(message);

  const seen = new Set();
  const merged = [];
  for (const chunk of chunks) {
    let part = [];
    if (barcodeHint.length >= 6) {
      part = searchCatalog({
        queryText: chunk,
        barcodeHint,
        limit: 5,
        oldestStockFirst: true,
        tokenMatch: "all",
      });
    }
    if (!part.length) {
      part = searchCatalog({
        queryText: chunk,
        priceMin: priceMin || 0,
        priceMax: priceMax || 0,
        limit: 5,
        oldestStockFirst: true,
        tokenMatch: "all",
      });
    }
    for (const row of part) {
      const key = row.ma_vach || row.id || row.sp_id || row.ten_sp;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(row);
      }
    }
    if (merged.length >= 5) break;
  }
  return merged.slice(0, 5);
}

/** Ưu tiên tách nhiều mẫu (A và B); nếu không thì tìm một cụm từ. */
function resolvePicksForStaff(message, phone) {
  const multi = resolvePicksMultiQuery(message, phone);
  const picks = multi.length ? multi : resolvePicksForMessage(message, phone);
  return dedupePicksByTitle(picks);
}

function buildInventoryOnlyAdvice(message, phone = "") {
  const picks = resolvePicksForStaff(message, phone);

  let response = "🛍️ Chưa có SĐT — giá niêm theo kho (chưa áp RFM).";
  response += buildProductPriceList(picks, 0, 5);
  response += buildQuickConsultBlock(picks);
  if (!picks.length) {
    response += "\n👉 Nhập SĐT khách + tên mẫu rõ (vd: 0707… Lining Turbo Charging 20D và HC1200).\n";
  }
  return response;
}

/**
 * Xử lý chat từ nhân viên
 */
export async function handleChat(message) {
  try {
    if (!message) return "⚠️ Vui lòng nhập nội dung";

    const phone = extractPhone(message);
    if (!phone) {
      let response = buildInventoryOnlyAdvice(message);
      const picks = resolvePicksForStaff(message, "");
      const extra = await buildOnlineRacketSpecAddendum(message, null, picks);
      if (extra) response += `\n\n${extra}`;
      return response;
    }

    const basePrice = extractPrice(message, phone);
    const customer = await getCustomerByPhone(phone);

    if (customer && customer.api_error) {
      const hint =
        customer.api_error === "invalid_api_key"
          ? "\n👉 Kiểm tra đồng bộ ngày giữa server và Apps Script (api_key theo ngày)."
          : "";
      return `⚠️ Lỗi tra cứu API: ${customer.api_error}${hint}`;
    }

    if (!customer || !customer.found) {
      return `
⚠️ Không tìm thấy khách hàng trong hệ thống (Sheet / API)
👉 Kiểm tra SĐT hoặc cấu hình CUSTOMER_API_URL / Apps Script

📌 Ví dụ:
${phone} 3200000
`;
    }

    const result = customer.result || {};
    const name = result.name || "Khách";

    const rfmInput = computeRfmInputsFromHistory(result.history || []);
    const rfm = calcRfmDiscount(rfmInput);
    const nominalPct = rfm.discount.percent;

    let response = `👤 ${name}`;

    const picks = resolvePicksForStaff(message, phone);

    response += buildProductPriceList(picks, nominalPct, 5);
    response += buildQuickConsultBlock(picks);

    if (basePrice != null) {
      response += `\n📌 Giá khách nhắc trong tin: ${formatCurrency(basePrice)} đ`;
      response += buildPriceText(basePrice, nominalPct);
    } else if (!picks.length) {
      response += "\n👉 Nhập tên mẫu rõ hơn hoặc giá (số) để lọc kho.\n";
    }

    const extra = await buildOnlineRacketSpecAddendum(message, phone, picks);
    if (extra) response += `\n\n${extra}`;

    return response;
  } catch (err) {
    console.error("CHAT ERROR:", err);

    return "❌ Lỗi xử lý, vui lòng thử lại";
  }
}
