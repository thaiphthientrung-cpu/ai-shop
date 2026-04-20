// pricing.js

/** Cộng vào giá nhập khi tính C = N+M (đồng bộ `apps-script/CustomerLookup.gs`). */
export const IMPORT_MARKUP_VOT_CAU_LONG_VND = 170000;
export const IMPORT_MARKUP_GIAY_VND = 50000;

/**
 * Chuẩn hóa tên để so khớp tiền tố (không phân biệt hoa thường, bỏ dấu).
 */
function foldProductName(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

/**
 * Phụ phí “quà tặng” cộng vào giá nhập trước khi tính lợi nhuận gốc (B − C) để áp % giảm.
 * - Tên bắt đầu bằng "Vợt cầu lông" hoặc "Combo Vợt cầu lông" → +170.000đ
 * - Tên bắt đầu bằng "Giày" → +50.000đ
 */
export function getImportMarkupBonusVnd(productName) {
  const n = foldProductName(productName);
  if (!n) return 0;
  if (n.startsWith("combo vot cau long") || n.startsWith("vot cau long")) {
    return IMPORT_MARKUP_VOT_CAU_LONG_VND;
  }
  if (n.startsWith("giay")) return IMPORT_MARKUP_GIAY_VND;
  return 0;
}

export function getAdjustedImportForDiscount(baseImport, productName) {
  const base = Math.max(0, Number(baseImport) || 0);
  return base + getImportMarkupBonusVnd(productName);
}

/** Làm tròn lên bội số 10.000đ (vd: 1.367.838 → 1.370.000). */
export function roundFinalPriceUpToTenThousands(vnd) {
  const n = Number(vnd);
  if (!n || n <= 0 || Number.isNaN(n)) return 0;
  return Math.ceil(n / 10000) * 10000;
}

/**
 * Tính giá sau giảm (chưa làm tròn 10k).
 * @param {number} basePrice - giá gốc
 * @param {number} discountPercent - % giảm
 * @returns {number}
 */
export function calculateFinalPrice(basePrice, discountPercent) {
  if (!basePrice || basePrice <= 0) return 0;

  const percent = normalizePercent(discountPercent);
  return Math.round(basePrice * (1 - percent / 100));
}

/**
 * Chuẩn hóa % giảm
 */
function normalizePercent(percent) {
  let p = Number(percent);

  if (isNaN(p)) return 0;

  if (p < 0) p = 0;
  if (p > 50) p = 50; // safety cap

  return p;
}

/**
 * Format tiền VND
 */
export function formatCurrency(value) {
  if (!value) return "0";

  return value.toLocaleString("vi-VN");
}

/**
 * @param {string} [productName] - `ten_sp` để áp markup giá nhập + làm tròn đúng luồng
 * @param {number|null} [importCost] - nếu có + `productName` → dùng `computeCustomerFinalPrice`
 */
export function buildPriceText(basePrice, discountPercent, productName = "", importCost = null) {
  let finalPrice;
  let rawLine = "";

  if (productName && importCost != null && Number(importCost) >= 0) {
    const r = computeCustomerFinalPrice(basePrice, importCost, discountPercent, productName);
    finalPrice = r.finalPrice;
    rawLine = `\n📐 Giá sau giảm (trước làm tròn): ${formatCurrency(r.rawFinal)} đ`;
  } else {
    const raw = calculateFinalPrice(basePrice, discountPercent);
    finalPrice = roundFinalPriceUpToTenThousands(raw);
    rawLine = `\n📐 Giá sau giảm (trước làm tròn): ${formatCurrency(raw)} đ`;
  }

  return `
💰 Giá gốc: ${formatCurrency(basePrice)} đ${rawLine}
🔥 Giá cuối (làm tròn lên 10.000đ): ${formatCurrency(finalPrice)} đ
💸 Tiết kiệm: ${formatCurrency(basePrice - finalPrice)} đ
`;
}

/**
 * % RFM (p) áp trên lợi nhuận gốc: tiền giảm = round((B − C) × p/100), C = nhập + markup tên SP.
 * Trả về % tương đương trên giá bán (0–50), khớp `calculateFinalPrice(B, %)`.
 */
export function effectiveDiscountPercentWithItemProfitCap(
  salePrice,
  costPrice,
  rfmNominalPercent,
  productName = "",
) {
  const p = normalizePercent(rfmNominalPercent);
  if (!salePrice || salePrice <= 0) return 0;
  if (p <= 0) return 0;
  const cost = getAdjustedImportForDiscount(costPrice, productName);
  const profit = salePrice - cost;
  if (profit <= 0) return 0;
  const discountAmount = Math.round(profit * (p / 100));
  return normalizePercent((discountAmount / salePrice) * 100);
}

/**
 * Giá bán cuối: tiền giảm = round((B − C) × p/100), C = nhập + markup; sau đó làm tròn lên 10.000đ.
 */
/** @param rfmNominalPercent % RFM danh nghĩa (áp trên lợi nhuận B−C), không phải % line sau cap ngân sách. */
export function computeCustomerFinalPrice(salePrice, importCost, rfmNominalPercent, productName = "") {
  const bonus = getImportMarkupBonusVnd(productName);
  const adjustedImport = getAdjustedImportForDiscount(importCost, productName);
  const p = normalizePercent(rfmNominalPercent);
  let discountAmount = 0;
  let effPct = 0;
  if (salePrice > 0 && p > 0) {
    const profit = salePrice - adjustedImport;
    if (profit > 0) {
      discountAmount = Math.round(profit * (p / 100));
      effPct = normalizePercent((discountAmount / salePrice) * 100);
    }
  }
  const rawFinal = Math.round(salePrice - discountAmount);
  const finalPrice = roundFinalPriceUpToTenThousands(rawFinal);
  return {
    importMarkupBonus: bonus,
    adjustedImport,
    effPct,
    discountAmount,
    rawFinal,
    finalPrice,
    savings: salePrice - finalPrice,
  };
}

/**
 * Fallback khi không có dữ liệu khách hàng
 */
export function getDefaultDiscount() {
  return 0; // có thể chỉnh thành 5 nếu muốn
}
