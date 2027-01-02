/**
 * Jakarta (Asia/Jakarta / WIB) timezone helpers for accurate daily/monthly POS reporting.
 */

const JAKARTA_TZ = process.env.TZ || "Asia/Jakarta";

export function getJakartaDateKey(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: JAKARTA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function getJakartaMonthKey(date: Date = new Date()): string {
  return getJakartaDateKey(date).slice(0, 7);
}

export function getJakartaDateKeysBack(days: number): string[] {
  const keys: string[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    keys.push(getJakartaDateKey(d));
  }
  return keys;
}
