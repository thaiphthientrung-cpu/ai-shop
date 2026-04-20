import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { getCustomerByPhone } from "./services/customerService.js";
import {
  calcRfmDiscount,
  computeRfmInputsFromHistory,
  getLineItemDiscountPercent,
} from "./rfm.js";
import {
  listCatalogByQueryAndPrice,
  listCatalogByQueryPriceSize,
  rowMatchesSize,
} from "./inventory.js";
import { computeCustomerFinalPrice, formatCurrency } from "./pricing.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ORDERS_PATH = path.join(__dirname, "orders.json");

function normalizePhoneInput(phone) {
  let d = String(phone || "").replace(/\D/g, "");
  if (d.startsWith("0084")) d = "0" + d.slice(4);
  else if (d.startsWith("84")) d = "0" + d.slice(2);
  if (d.length === 9) d = "0" + d;
  return d;
}

function loadOrders() {
  try {
    const raw = fs.readFileSync(ORDERS_PATH, "utf-8");
    const j = JSON.parse(raw);
    return Array.isArray(j) ? j : [];
  } catch {
    return [];
  }
}

function saveOrders(rows) {
  fs.writeFileSync(ORDERS_PATH, JSON.stringify(rows, null, 2), "utf-8");
}

/**
 * Chọn 1 SKU trong khoảng giá + từ khóa (+ tuỳ chọn size) sao cho tiền giảm cho khách là lớn nhất
 * (RFM % áp trên lợi nhuận gốc B−C, C = nhập + markup tên SP).
 *
 * @param {string} [opts.size] - ví dụ "40"; nếu không có SKU khớp và `fallbackIfNoSize` → bỏ lọc size.
 * @param {number} [opts.priceMid] - 0 = không lọc theo giá.
 */
export async function buildMaxDiscountOrder({
  phone,
  queryText = "vot",
  priceMid = 900000,
  bandRatio = 0.15,
  widenBandTo = 0.28,
  size = null,
  fallbackIfNoSize = true,
} = {}) {
  const cleanPhone = normalizePhoneInput(phone);
  const customer = await getCustomerByPhone(cleanPhone);

  if (!customer || customer.api_error) {
    return { ok: false, error: customer?.api_error || "customer_not_found" };
  }
  if (!customer.found) {
    return { ok: false, error: "customer_not_found" };
  }

  const result = customer.result || {};
  const rfmInput = computeRfmInputsFromHistory(result.history || []);
  const rfm = calcRfmDiscount(rfmInput);
  const linePctBudget = getLineItemDiscountPercent(rfm);
  const nominalPctOnProfit = rfm.discount.percent;

  let sizeNote = "";
  let sizeFilterUsed = size || null;

  let candidates = listCatalogByQueryPriceSize({
    queryText,
    priceMid: priceMid || 0,
    bandRatio,
    size: sizeFilterUsed,
  });
  if (!candidates.length && priceMid > 0 && widenBandTo > bandRatio) {
    candidates = listCatalogByQueryPriceSize({
      queryText,
      priceMid,
      bandRatio: widenBandTo,
      size: sizeFilterUsed,
    });
  }

  if (!candidates.length && sizeFilterUsed && fallbackIfNoSize) {
    sizeNote = `Không có SKU khớp size ${sizeFilterUsed} trong db.json — đề xuất giày cùng loại được giảm nhiều nhất (bỏ lọc size). Cần xác nhận size với khách trước khi giao.`;
    sizeFilterUsed = null;
    candidates = listCatalogByQueryPriceSize({
      queryText,
      priceMid: priceMid || 0,
      bandRatio,
      size: null,
    });
    if (!candidates.length && priceMid > 0 && widenBandTo > bandRatio) {
      candidates = listCatalogByQueryPriceSize({
        queryText,
        priceMid,
        bandRatio: widenBandTo,
        size: null,
      });
    }
  }

  if (!candidates.length && priceMid > 0) {
    candidates = listCatalogByQueryAndPrice(queryText, priceMid, bandRatio);
    if (!candidates.length && widenBandTo > bandRatio) {
      candidates = listCatalogByQueryAndPrice(queryText, priceMid, widenBandTo);
    }
  }

  if (!candidates.length) {
    return {
      ok: false,
      error: "no_product_in_band",
      phone: cleanPhone,
      rfm,
      linePctBudget,
      nominalPctOnProfit,
    };
  }

  let best = null;
  let bestSavings = -1;

  for (const row of candidates) {
    const ban = row._don_gia_ban;
    const nhap = row._don_gia_nhap;
    const ten = row.ten_sp || row.name || "";
    const pack = computeCustomerFinalPrice(ban, nhap, nominalPctOnProfit, ten);
    const savings = pack.savings;
    const olderStock =
      !best || row._ngay_nhap.getTime() < best.row._ngay_nhap.getTime();
    if (savings > bestSavings || (savings === bestSavings && olderStock)) {
      bestSavings = savings;
      best = {
        row,
        effectivePct: pack.effPct,
        finalPrice: pack.finalPrice,
        rawFinal: pack.rawFinal,
        savings,
        importMarkupBonus: pack.importMarkupBonus,
      };
    }
  }

  const row = best.row;
  const orderLine = {
    created_at: new Date().toISOString(),
    phone: cleanPhone,
    customer_name: result.name || "",
    size_requested: size || "",
    size_matched: Boolean(size && rowMatchesSize(row, size)),
    ma_vach: row.ma_vach || "",
    ten_sp: row.ten_sp || row.name || "",
    size_sku: row.size != null ? String(row.size) : "",
    don_gia_ban: row._don_gia_ban,
    don_gia_nhap: row._don_gia_nhap,
    ngay_nhap: row.ngay_nhap || "",
    ton_kho: row._ton_kho,
    photo_url: row._photo_url || "",
    rfm_code: rfm.rfmCode,
    rfm_segment: rfm.segment,
    rfm_nominal_percent_on_profit: nominalPctOnProfit,
    rfm_line_budget_percent: linePctBudget,
    effective_discount_percent: best.effectivePct,
    import_markup_bonus: best.importMarkupBonus || 0,
    raw_thanh_tien_ban: best.rawFinal,
    quantity: 1,
    thanh_tien_ban: best.finalPrice,
    tien_giam: best.savings,
    ghi_chu: sizeNote || "",
  };

  const orders = loadOrders();
  orders.push(orderLine);
  saveOrders(orders);

  return {
    ok: true,
    phone: cleanPhone,
    rfm,
    nominalPctOnProfit,
    linePctBudget,
    order: orderLine,
    candidates_count: candidates.length,
    size_fallback_note: sizeNote || undefined,
  };
}
