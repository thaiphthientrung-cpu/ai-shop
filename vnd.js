/** CDN gốc ảnh ShopVNB */
export const SHOPVNB_CDN = "https://cdn.shopvnb.com";

/**
 * "250.672 ₫" | "50.233 ₫" | 250672 → số nguyên VND
 */
export function parseVndString(val) {
  if (val == null || val === "") return 0;
  if (typeof val === "number" && !Number.isNaN(val)) return Math.round(val);
  const digits = String(val).replace(/[^\d]/g, "");
  if (!digits) return 0;
  const n = parseInt(digits, 10);
  return Number.isNaN(n) ? 0 : n;
}

/**
 * "18/04/2026 20:04:22" → Date (local)
 */
export function parseNgayNhap(str) {
  if (!str) return new Date(0);
  if (str instanceof Date && !Number.isNaN(str.getTime())) return str;
  const s = String(str).trim();
  const m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{1,2}):(\d{1,2}))?/);
  if (m) {
    const d = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10) - 1;
    const y = parseInt(m[3], 10);
    const h = m[4] != null ? parseInt(m[4], 10) : 0;
    const mi = m[5] != null ? parseInt(m[5], 10) : 0;
    const sec = m[6] != null ? parseInt(m[6], 10) : 0;
    return new Date(y, mo, d, h, mi, sec);
  }
  const t = Date.parse(s);
  return Number.isNaN(t) ? new Date(0) : new Date(t);
}

/**
 * photo: "/uploads/..." → URL đầy đủ
 */
export function cdnImageUrl(photo) {
  if (photo == null || photo === "") return "";
  const p = String(photo).trim();
  if (/^https?:\/\//i.test(p)) return p;
  const path = p.startsWith("/") ? p : `/${p}`;
  return SHOPVNB_CDN + path;
}

/**
 * Trích ngân sách từ tin nhắn: 700k, 1.5tr, 2-3tr…
 */
export function extractBudgetHints(message) {
  const out = { min: 0, max: 0, mid: 0 };
  const msg = String(message || "");

  const rangeTr = msg.match(/\b(\d+(?:[.,]\d+)?)\s*[-–]\s*(\d+(?:[.,]\d+)?)\s*tr(?:iệu)?\b/i);
  if (rangeTr) {
    const a = parseFloat(rangeTr[1].replace(",", ".")) * 1e6;
    const b = parseFloat(rangeTr[2].replace(",", ".")) * 1e6;
    out.min = Math.round(Math.min(a, b) * 0.95);
    out.max = Math.round(Math.max(a, b) * 1.05);
    out.mid = (out.min + out.max) / 2;
    return out;
  }

  const tri = msg.match(/\b(\d+(?:[.,]\d+)?)\s*tr(?:iệu)?\b/i);
  if (tri) {
    const v = parseFloat(tri[1].replace(",", ".")) * 1e6;
    out.mid = v;
    out.min = Math.round(v * 0.85);
    out.max = Math.round(v * 1.15);
    return out;
  }

  const k = msg.match(/\b(\d+(?:[.,]\d+)?)\s*k\b/i);
  if (k) {
    const v = parseFloat(k[1].replace(",", ".")) * 1e3;
    out.mid = v;
    out.min = Math.round(v * 0.85);
    out.max = Math.round(v * 1.15);
    return out;
  }

  return out;
}
