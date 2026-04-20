// ============================================================
// RFM DISCOUNT MODULE — ES Module (theo tài liệu phân tích RFM)
// maxTotalPercent: nguồn rfm-sync.json — Apps Script: chạy `npm run sync-rfm-gs` sau khi đổi JSON
// ============================================================

import RFM_SYNC from "./rfm-sync.json" with { type: "json" };

/** Trần % RFM tối đa (đồng bộ CustomerLookup.gs qua sync script). */
export const RFM_MAX_TOTAL_PERCENT = Number(RFM_SYNC.maxTotalPercent);

export const RFM_DEFAULT_CONFIG = {
  rWeight: 0.15,
  fWeight: 0.25,
  mWeight: 0.60,
  maxTotalPercent: RFM_MAX_TOTAL_PERCENT,
};

export const R_RANGES = [
  { label: "0 - 29 ngày", min: 0, max: 29, points: 5 },
  { label: "30 - 49 ngày", min: 30, max: 49, points: 4 },
  { label: "50 - 99 ngày", min: 50, max: 99, points: 3 },
  { label: "100 - 199 ngày", min: 100, max: 199, points: 2 },
  { label: "200 - 364 ngày", min: 200, max: 364, points: 1 },
  { label: "365+ ngày", min: 365, max: 999999, points: 0 },
];

export const F_RANGES = [
  { label: "0 lần", min: 0, max: 0, points: 0 },
  { label: "1 - 3 lần", min: 1, max: 3, points: 1 },
  { label: "4 - 7 lần", min: 4, max: 7, points: 2 },
  { label: "8 - 9 lần", min: 8, max: 9, points: 3 },
  { label: "10 - 11 lần", min: 10, max: 11, points: 4 },
  { label: "12+ lần", min: 12, max: 999999, points: 5 },
];

export const M_RANGES = [
  { label: "0 - 499.999", min: 0, max: 499999, points: 0 },
  { label: "500K - 1.999.999", min: 500000, max: 1999999, points: 1 },
  { label: "2M - 5.999.999", min: 2000000, max: 5999999, points: 2 },
  { label: "6M - 8.999.999", min: 6000000, max: 8999999, points: 3 },
  { label: "9M - 11.999.999", min: 9000000, max: 11999999, points: 4 },
  { label: "12M+", min: 12000000, max: 9999999999, points: 5 },
];

export const RFM_SEGMENTS = [
  { segment: "Diamond Premier 💎", rank: "Champions", score: "555, 554, 545, 544, 455, 454, 445", note: "Khách hàng giá trị nhất, mua thường xuyên, chi tiêu cao" },
  { segment: "Platinum Elite 🏆", rank: "Loyal Customers", score: "543, 444, 435, 355, 354, 345, 344, 335", note: "Khách hàng trung thành lâu năm" },
  { segment: "Gold Plus ✨", rank: "Potential Loyalist", score: "553, 552, 551, 541, 542, 533, 532, 531, 535, 534, 452, 451, 453, 442, 441, 431, 433, 432, 423, 353, 352, 351, 342, 341, 333, 323", note: "Khách hàng mới có tiềm năng thành trung thành" },
  { segment: "Gold ✨", rank: "Promising", score: "525, 524, 523, 522, 521, 515, 514, 513, 425, 424, 415, 414, 413, 315, 314, 313", note: "Mới mua, sức mua lớn nhưng chưa thường xuyên" },
  { segment: "Silver Advance 🌟", rank: "Recent Customers", score: "512, 511, 422, 421, 412, 411, 311", note: "Mới mua gần đây, giá trị thấp & chưa thường xuyên" },
  { segment: "Silver 🌟", rank: "Customers Needing Attention", score: "443, 434, 343, 334, 325, 324", note: "Có tần suất mua khá, chưa quay lại gần đây" },
  { segment: "Prime Member 🆕", rank: "About To Sleep", score: "331, 321, 312, 221, 213", note: "Lâu chưa mua, trước đó mua ít & giá trị thấp" },
  { segment: "Bronze Premium 🟫", rank: "At Risk", score: "255, 254, 253, 252, 245, 244, 243, 242, 235, 234, 225, 224, 153, 152, 145, 143, 142, 135, 134, 133, 125, 124, 215, 214", note: "Lâu chưa quay lại nhưng từng mua thường xuyên, giá trị khá" },
  { segment: "Bronze Plus 🟤", rank: "Can't Lose Them", score: "155, 154, 144, 115, 114, 113", note: "Đã rất lâu không quay lại, từng mua thường xuyên & chi tiêu lớn" },
  { segment: "Bronze Standard 🟠", rank: "Hibernating", score: "332, 322, 231, 241, 251, 233, 232, 223, 222, 132, 123, 122, 212, 211", note: "Lâu chưa quay lại, sức mua yếu" },
  { segment: "Bronze Basic 🟤", rank: "Lost", score: "111, 112, 121, 131, 141, 151", note: "Lâu chưa quay lại, tần suất & giá trị thấp" },
  {
    segment: "Khách Mới 🫱🏻‍🫲🏼",
    rank: "Newbie",
    score: "000, 001, 002, 003, 004, 005, 010, 011, 012, 013, 014, 015, 020, 021, 022, 023, 024, 025, 030, 031, 032, 033, 034, 035, 040, 041, 042, 043, 044, 045, 050, 051, 052, 053, 054, 055, 100, 101, 102, 103, 104, 105, 110, 120, 130, 140, 150, 200, 201, 202, 203, 204, 205, 210, 220, 230, 240, 250, 300, 301, 302, 303, 304, 305, 310, 320, 330, 340, 350, 400, 401, 402, 403, 404, 405, 410, 420, 430, 440, 450, 500, 501, 502, 503, 504, 505, 510, 520, 530, 540, 550",
    note: "Khách mới mua chưa đạt xếp hạng",
  },
];

const PROFIT_MARGIN_RATE = 0.25;
const MAX_PROFIT_DISCOUNT_RATE = 0.35;
const LOW_MONETARY_CAP = 100000;
const ROLLING_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

function findPointFromRules(value, rules) {
  if (rules == null || rules.length === 0) return null;
  const v = Number(value);
  if (Number.isNaN(v)) return null;
  for (const item of rules) {
    const min = Number(item.min);
    const max = Number(item.max);
    if (Number.isNaN(min) || Number.isNaN(max)) continue;
    if (v >= min && v <= max) return Number(item.points) || 0;
  }
  return null;
}

function findRfmRank(rfmCode, rfmRules) {
  if (!rfmCode || !Array.isArray(rfmRules)) return null;
  const codeStr = String(rfmCode).trim();
  for (const item of rfmRules) {
    if (!item || !item.score) continue;
    const scores = String(item.score)
      .split(",")
      .map(s => s.trim());
    if (scores.includes(codeStr)) return item;
  }
  return null;
}

function calcRfmPercentFromScore(r, f, m, config) {
  const rVal = Math.max(0, Math.min(5, Number(r) || 0));
  const fVal = Math.max(0, Math.min(5, Number(f) || 0));
  const mVal = Math.max(0, Math.min(5, Number(m) || 0));
  const cfg = config || RFM_DEFAULT_CONFIG;

  const rWeight = Number(cfg.rWeight ?? 0.15);
  const fWeight = Number(cfg.fWeight ?? 0.25);
  const mWeight = Number(cfg.mWeight ?? 0.60);
  const maxTotalPercent = Number(cfg.maxTotalPercent ?? RFM_MAX_TOTAL_PERCENT);

  return maxTotalPercent * ((rVal / 5) * rWeight + (fVal / 5) * fWeight + (mVal / 5) * mWeight);
}

/**
 * Parse ngày từ một dòng lịch sử (API / Sheet).
 */
export function parseHistoryOrderDate(entry) {
  if (!entry) return null;
  const raw = entry.date != null ? entry.date : entry.date_display;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw;
  const s = String(raw || "").trim();
  if (!s) return null;

  const iso = Date.parse(s);
  if (!Number.isNaN(iso)) return new Date(iso);

  const m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) {
    const day = parseInt(m[1], 10);
    const month = parseInt(m[2], 10) - 1;
    const year = parseInt(m[3], 10);
    const t = s.match(/(\d{1,2}):(\d{1,2}):(\d{1,2})/);
    const h = t ? parseInt(t[1], 10) : 0;
    const min = t ? parseInt(t[2], 10) : 0;
    const sec = t ? parseInt(t[3], 10) : 0;
    return new Date(year, month, day, h, min, sec);
  }
  return null;
}

/**
 * R, F, M đầu vào cho calcRfmDiscount từ lịch sử mua (rolling 365 ngày cho F/M; R = từ mọi đơn gần nhất).
 */
export function computeRfmInputsFromHistory(history, now = new Date()) {
  if (!Array.isArray(history) || history.length === 0) {
    return { recencyDays: 999999, yearFrequency: 0, yearMonetary: 0 };
  }

  const times = [];
  for (const row of history) {
    const d = parseHistoryOrderDate(row);
    if (d && !Number.isNaN(d.getTime())) times.push({ date: d, total: Number(row.total) || 0 });
  }

  if (times.length === 0) {
    return { recencyDays: 999999, yearFrequency: 0, yearMonetary: 0 };
  }

  times.sort((a, b) => b.date.getTime() - a.date.getTime());
  const latest = times[0].date;
  const recencyDays = Math.max(0, Math.floor((now.getTime() - latest.getTime()) / (24 * 60 * 60 * 1000)));

  const cutoff = now.getTime() - ROLLING_YEAR_MS;
  let yearFrequency = 0;
  let yearMonetary = 0;
  for (const t of times) {
    if (t.date.getTime() >= cutoff) {
      yearFrequency += 1;
      yearMonetary += t.total;
    }
  }

  return { recencyDays, yearFrequency, yearMonetary };
}

/**
 * % quy đổi theo ngân sách giảm 12 tháng (cap lợi nhuận) — chỉ để tham khảo / hiển thị.
 * Báo giá từng SKU dùng `calcRfmDiscount` → `discount.percent` (RFM danh nghĩa), không dùng giá trị này.
 */
export function getLineItemDiscountPercent(rfmOut) {
  const pct = rfmOut.discount.percent;
  const ym = rfmOut.discount.baseMonetary;
  if (!ym || ym <= 0) return pct;
  const theoretical = (ym * pct) / 100;
  if (theoretical <= rfmOut.discount.amount + 0.5) return pct;
  return (rfmOut.discount.amount / ym) * 100;
}

export function calcRfmDiscount(customer, config) {
  const cfg = { ...RFM_DEFAULT_CONFIG, ...config };

  const recencyDays = customer.recencyDays != null && customer.recencyDays !== ""
    ? Number(customer.recencyDays)
    : 999999;
  const yearFrequency = Number(customer.yearFrequency) || 0;
  const yearMonetary = Number(customer.yearMonetary) || 0;

  const rScore = findPointFromRules(recencyDays, R_RANGES) ?? 0;
  const fScore = findPointFromRules(yearFrequency, F_RANGES) ?? 0;
  const mScore = findPointFromRules(yearMonetary, M_RANGES) ?? 0;

  const rfmCode = `${rScore}${fScore}${mScore}`;
  let rankInfo = findRfmRank(rfmCode, RFM_SEGMENTS);
  if (!rankInfo) {
    rankInfo = RFM_SEGMENTS[RFM_SEGMENTS.length - 1];
  }

  const rawPercent = calcRfmPercentFromScore(rScore, fScore, mScore, cfg);
  let percent = Math.min(cfg.maxTotalPercent, Math.max(0, rawPercent));

  if (yearMonetary < LOW_MONETARY_CAP) {
    percent = Math.min(percent, 10);
  }

  const estimatedProfit = yearMonetary * PROFIT_MARGIN_RATE;
  const maxProfitDiscountAmount = Math.round(estimatedProfit * MAX_PROFIT_DISCOUNT_RATE);
  let discountAmount = Math.round((yearMonetary * percent) / 100);
  discountAmount = Math.min(discountAmount, maxProfitDiscountAmount);

  return {
    rfmCode,
    rScore,
    fScore,
    mScore,
    segment: rankInfo.segment,
    rank: rankInfo.rank,
    note: rankInfo.note || "",
    discount: {
      percent: parseFloat(percent.toFixed(2)),
      amount: discountAmount,
      baseMonetary: yearMonetary,
      estimatedProfit,
      maxProfitDiscount: maxProfitDiscountAmount,
      strategy: "RFM-based with profit cap",
    },
  };
}
