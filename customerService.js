/** URL Web App sau khi deploy Apps Script — đặt trong .env: CUSTOMER_API_URL=... */
const API_URL = process.env.CUSTOMER_API_URL
  || "https://script.google.com/macros/s/AKfycbzpwMWX9TTmC4bit_H48F3by_879JiRVNCCb563JA-GH9lnvX7wVfIN9M6AmBKujTaTEw/exec";

function normalizePhone(phone) {
  if (!phone) return "";
  let cleaned = String(phone).replace(/\D+/g, "");
  if (cleaned.startsWith("0084")) cleaned = "0" + cleaned.slice(4);
  else if (cleaned.startsWith("84")) cleaned = "0" + cleaned.slice(2);
  if (cleaned.length === 9) return "0" + cleaned;
  return cleaned;
}

function getTodayApiKey() {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yy = String(now.getFullYear()).slice(-2);
  const d = now.getDate();
  const m = now.getMonth() + 1;
  const y = now.getFullYear() % 100;
  const code = ((d * 7) + (m * 13) + (y * 3)) % 900 + 100;
  return `VNB_${dd}${mm}${yy}_${code}`;
}

export async function getCustomerByPhone(phone) {
  try {
    const cleanPhone = normalizePhone(phone);
    if (!cleanPhone) return null;

    const url = `${API_URL}?action=lookup_customer&phone=${encodeURIComponent(cleanPhone)}&api_key=${encodeURIComponent(getTodayApiKey())}`;
    const res = await fetch(url);
    const data = await res.json();

    if (!data || !data.ok) {
      return { found: false, api_error: data?.error || "api_not_ok" };
    }
    if (!data.found) return null;
    return data;
  } catch (err) {
    console.error("customerService.getCustomerByPhone", err);
    return null;
  }
}

export async function calculateCustomerDiscount({
  phone,
  chi_nhanh = "",
  ten_sp = "",
  don_gia_ban = 0,
  don_gia_nhap = 0,
}) {
  try {
    const cleanPhone = normalizePhone(phone);
    const body = {
      action: "calculate",
      phone: cleanPhone,
      chi_nhanh,
      ten_sp,
      don_gia_ban,
      don_gia_nhap,
      api_key: getTodayApiKey(),
    };

    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return await res.json();
  } catch (err) {
    console.error("customerService.calculateCustomerDiscount", err);
    return null;
  }
}
