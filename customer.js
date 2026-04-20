import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CUSTOMERS_PATH = path.join(__dirname, "customers.json");

const PHONE_NORMALIZE_REGEX = /[^0-9]/g;

export function normalizePhone(phone) {
  if (!phone) return "";

  let normalized = String(phone).replace(PHONE_NORMALIZE_REGEX, "");

  if (normalized.startsWith("0084") && normalized.length >= 12) {
    normalized = "0" + normalized.slice(4);
  } else if (normalized.startsWith("84") && normalized.length >= 11) {
    normalized = "0" + normalized.slice(2);
  }

  if (normalized.length === 9) {
    normalized = "0" + normalized;
  }

  return normalized;
}

export function loadCustomers() {
  try {
    const raw = fs.readFileSync(CUSTOMERS_PATH, "utf-8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function findCustomer(phone) {
  const normalized = normalizePhone(phone);
  if (!normalized) return null;

  const customers = loadCustomers();
  const exactMatch = customers.find(c => normalizePhone(c.phone) === normalized);
  if (exactMatch) return exactMatch;

  const fallbackKey = normalized.slice(-9);
  return customers.find(c => normalizePhone(c.phone).slice(-9) === fallbackKey) ?? null;
}
