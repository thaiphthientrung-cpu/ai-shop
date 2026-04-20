import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { parseVndString, parseNgayNhap, cdnImageUrl } from "./vnd.js";

function foldSearchText(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, "db.json");

let _catalogCache = null;
let _catalogMtimeMs = 0;

export function invalidateCatalogCache() {
  _catalogCache = null;
  _catalogMtimeMs = 0;
}

/** Ngày “chưa biết” → xếp sau khi ưu tiên tồn nhập lâu */
const UNKNOWN_STOCK_DATE = new Date(2099, 11, 31);

/**
 * Một dòng từ db.json → trường chuẩn để tìm kiếm & tính giá.
 * Hỗ trợ schema ShopVNB (ten_sp, don_gia_ban dạng "65.000 ₫", …) và schema cũ (name, price, stock).
 */
export function normalizeProductRow(raw) {
  if (raw && (raw.ten_sp != null || raw.don_gia_ban != null || raw.ma_vach != null)) {
    const nhapFromField = Number(raw.gia_nhap);
    const donNhapParsed = parseVndString(raw.don_gia_nhap);
    const donBanParsed = parseVndString(raw.don_gia_ban);
    const cost =
      !Number.isNaN(nhapFromField) && nhapFromField > 0 ? Math.round(nhapFromField) : donNhapParsed;

    return {
      ...raw,
      _don_gia_ban: donBanParsed,
      _don_gia_nhap: cost,
      _ngay_nhap: parseNgayNhap(raw.ngay_nhap),
      _photo_url: cdnImageUrl(raw.photo),
      _ton_kho: Number(raw.ton_kho) || 0,
      _search_blob: foldSearchText(
        [
          raw.ten_sp,
          raw.ten_hoa_don,
          raw.ma_vach,
          raw.ma_vach_search,
          raw.url,
          raw.don_vi_tinh,
        ]
          .filter(Boolean)
          .join(" "),
      ),
    };
  }

  const price = Number(raw.price) || 0;
  const costLegacy = Number(raw.cost) || 0;
  const tags = Array.isArray(raw.tags) ? raw.tags.join(" ") : "";
  return {
    ...raw,
    ten_sp: raw.name || "",
    ma_vach: raw.slug || "",
    ma_vach_search: String(raw.slug || "").toLowerCase(),
    don_gia_ban: String(price),
    don_gia_nhap: String(costLegacy),
    ngay_nhap: "",
    photo: "",
    ton_kho: Number(raw.stock) || 0,
    _don_gia_ban: price,
    _don_gia_nhap: costLegacy,
    _ngay_nhap: UNKNOWN_STOCK_DATE,
    _photo_url: "",
    _ton_kho: Number(raw.stock) || 0,
    _search_blob: foldSearchText([raw.name, raw.slug, tags].filter(Boolean).join(" ")),
  };
}

export function loadInventoryRaw() {
  const raw = JSON.parse(fs.readFileSync(DB_PATH, "utf-8"));
  return Array.isArray(raw) ? raw : [];
}

/**
 * Danh mục đã chuẩn hóa (cache; tự làm mới khi db.json đổi trên đĩa).
 */
export function getCatalogNormalized() {
  const st = fs.statSync(DB_PATH);
  if (!_catalogCache || st.mtimeMs !== _catalogMtimeMs) {
    _catalogCache = loadInventoryRaw().map(normalizeProductRow);
    _catalogMtimeMs = st.mtimeMs;
  }
  return _catalogCache;
}

function tokenizeQuery(q) {
  return foldSearchText(q)
    .split(/[^a-z0-9]+/)
    .filter(t => t.length >= 2)
    .slice(0, 12);
}

function rowMatchesTokens(row, tokens) {
  if (!tokens.length) return true;
  const hay = row._search_blob;
  return tokens.some(t => hay.includes(t));
}

function rowMatchesAllTokens(row, tokens) {
  if (!tokens.length) return true;
  const hay = row._search_blob;
  return tokens.every(t => hay.includes(t));
}

function rowMatchesBarcode(row, needle) {
  const n = String(needle || "").trim().toLowerCase();
  if (n.length < 4) return false;
  const mv = String(row.ma_vach || "").toLowerCase();
  const mvs = String(row.ma_vach_search || "").toLowerCase();
  return mv.includes(n) || mvs.includes(n) || n.includes(mvs);
}

/**
 * @param {object} opts
 * @param {string} [opts.queryText] - từ khóa tên / mã
 * @param {number} [opts.priceMin]
 * @param {number} [opts.priceMax]
 * @param {string} [opts.barcodeHint] - đoạn text có thể là mã vạch
 * @param {number} [opts.limit=8]
 * @param {boolean} [opts.oldestStockFirst=true] - ưu tiên ngày nhập cũ (xả tồn)
 * @param {"any"|"all"} [opts.tokenMatch="any"] - "all" = mọi token phải có trong tên tìm kiếm (chính xác hơn)
 */
export function searchCatalog(opts = {}) {
  const catalog = getCatalogNormalized();
  const {
    queryText = "",
    priceMin = 0,
    priceMax = 0,
    barcodeHint = "",
    limit = 8,
    oldestStockFirst = true,
    tokenMatch = "any",
  } = opts;

  const tokens = tokenizeQuery(queryText);
  let rows = catalog.filter(r => r._ton_kho > 0);

  if (priceMin > 0) rows = rows.filter(r => r._don_gia_ban >= priceMin);
  if (priceMax > 0) rows = rows.filter(r => r._don_gia_ban <= priceMax);

  if (barcodeHint && String(barcodeHint).length >= 4) {
    const bc = rows.filter(r => rowMatchesBarcode(r, barcodeHint));
    if (bc.length) rows = bc;
  }

  if (tokens.length) {
    const matchFn = tokenMatch === "all" ? rowMatchesAllTokens : rowMatchesTokens;
    rows = rows.filter(r => matchFn(r, tokens));
  }

  rows = [...rows].sort((a, b) => {
    if (oldestStockFirst) {
      const ta = a._ngay_nhap.getTime();
      const tb = b._ngay_nhap.getTime();
      if (ta !== tb) return ta - tb;
    }
    return b._ton_kho - a._ton_kho;
  });

  return rows.slice(0, limit);
}

/**
 * Gợi ý theo khoảng giá (không cần từ khóa): vẫn sort tồn lâu trước.
 */
export function suggestByPriceBand(priceMid, toleranceRatio = 0.25, limit = 8) {
  if (!priceMid || priceMid <= 0) return [];
  const lo = Math.floor(priceMid * (1 - toleranceRatio));
  const hi = Math.ceil(priceMid * (1 + toleranceRatio));
  return searchCatalog({
    queryText: "",
    priceMin: lo,
    priceMax: hi,
    limit,
    oldestStockFirst: true,
  });
}

/**
 * Tất cả SKU còn hàng khớp từ khóa + khoảng giá (không giới hạn số dòng — dùng chọn đơn tối ưu).
 */
export function listCatalogByQueryAndPrice(queryText, priceMid, bandRatio = 0.15) {
  if (!priceMid || priceMid <= 0) return [];
  const lo = Math.round(priceMid * (1 - bandRatio));
  const hi = Math.round(priceMid * (1 + bandRatio));
  const tokens = tokenizeQuery(queryText);
  return getCatalogNormalized().filter(
    r =>
      r._ton_kho > 0 &&
      r._don_gia_ban >= lo &&
      r._don_gia_ban <= hi &&
      (!tokens.length || rowMatchesTokens(r, tokens)),
  );
}

/**
 * Chuẩn hóa size từ DB / nhập liệu: `"39"`, `39`, `" 39 "` → `"39"`.
 * Giữ nguyên giá trị không phải số thuần (vd `4U`, `2XL`) sau khi trim.
 */
export function normalizeSkuSize(val) {
  if (val == null || val === "") return "";
  if (typeof val === "number" && !Number.isNaN(val)) {
    return String(Math.trunc(val));
  }
  const raw = String(val).trim();
  if (!raw) return "";
  const fromVerb = raw.match(/\b(?:size|sz)\s*[:]?\s*(\d{2,3})\b/i);
  if (fromVerb) return String(parseInt(fromVerb[1], 10));
  if (/^\d+(\.\d+)?$/.test(raw)) {
    const n = parseFloat(raw);
    return Number.isInteger(n) ? String(Math.trunc(n)) : String(n);
  }
  return raw;
}

/** Chỉ khi không có cột size: nhận diện "size 39", "sz 39", "(39)" trong tên — tránh khớp nhầm mã SP. */
function nameDeclaresShoeSize(row, wantDigits) {
  const w = String(wantDigits).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const text = `${row.ten_sp || ""} ${row.ten_hoa_don || ""}`;
  const t = text.toLowerCase();
  return (
    new RegExp(`(?:^|[^\\d])size\\s*[:]\\s*${w}(?:[^\\d]|$)`, "i").test(t) ||
    new RegExp(`(?:^|[^\\d])size\\s+${w}(?:[^\\d]|$)`, "i").test(t) ||
    new RegExp(`(?:^|[^\\d])sz\\.?\\s*${w}(?:[^\\d]|$)`, "i").test(t) ||
    new RegExp(`\\(\\s*${w}\\s*\\)`, "i").test(t)
  );
}

/**
 * Khớp size với dữ liệu `db.json`:
 * - Ưu tiên cột `size` (vd `"size": "39"` = giày size 39).
 * - Tiếp theo `size_search` nếu là dạng số (một số nguồn dùng cho tìm kiếm).
 * - Nếu cột trống: chỉ khớp khi tên ghi rõ "size 39" / "(39)"… (không quét số ngẫu nhiên trong chuỗi).
 */
export function rowMatchesSize(row, sizeWant) {
  if (sizeWant == null || String(sizeWant).trim() === "") return true;
  const want = normalizeSkuSize(sizeWant);
  if (!want) return true;

  const fromSize = normalizeSkuSize(row.size);
  if (fromSize !== "") return fromSize === want;

  const fromSearch = normalizeSkuSize(row.size_search);
  if (fromSearch !== "" && /^\d+$/.test(fromSearch)) return fromSearch === want;

  return nameDeclaresShoeSize(row, want);
}

/**
 * Lọc theo từ khóa + (tuỳ chọn) khoảng giá + (tuỳ chọn) size.
 * `priceMid` = 0 → bỏ lọc giá.
 */
export function listCatalogByQueryPriceSize({
  queryText = "",
  priceMid = 0,
  bandRatio = 0.15,
  size = null,
} = {}) {
  const tokens = tokenizeQuery(queryText);
  let lo = 0;
  let hi = Number.POSITIVE_INFINITY;
  if (priceMid > 0) {
    lo = Math.round(priceMid * (1 - bandRatio));
    hi = Math.round(priceMid * (1 + bandRatio));
  }

  return getCatalogNormalized().filter(r => {
    if (r._ton_kho <= 0) return false;
    if (priceMid > 0 && (r._don_gia_ban < lo || r._don_gia_ban > hi)) return false;
    if (!rowMatchesSize(r, size)) return false;
    if (!tokens.length) return true;
    return rowMatchesTokens(r, tokens);
  });
}

/** Giữ API cũ: lọc theo category/brand/size/giá — map sang schema mới */
export function filterInventory(data, query) {
  return data.map(normalizeProductRow).filter(item => {
    return (
      item._ton_kho > 0 &&
      (!query.category || item._search_blob.includes(String(query.category).toLowerCase())) &&
      (!query.brand || item._search_blob.includes(String(query.brand).toLowerCase())) &&
      (!query.size || normalizeSkuSize(item.size) === normalizeSkuSize(query.size)) &&
      (!query.price_min || item._don_gia_ban >= query.price_min) &&
      (!query.price_max || item._don_gia_ban <= query.price_max)
    );
  });
}
