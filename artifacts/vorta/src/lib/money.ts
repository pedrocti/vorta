const DECIMALS: Record<string, number> = { USDT: 2, USD: 2, GBP: 2, EUR: 2 };
const SYMBOLS:  Record<string, string> = { USDT: "$", USD: "$", GBP: "£", EUR: "€" };

export function formatMoney(amount: string | number, currency: string): string {
  const decimals = DECIMALS[currency] ?? 2;
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  if (Number.isNaN(num)) return (SYMBOLS[currency] ?? "") + "0";
  const abs = Math.abs(num)
    .toFixed(decimals)
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (num < 0 ? "-" : "") + (SYMBOLS[currency] ?? "") + abs;
}

export function formatNumber(amount: string | number, currency: string): string {
  const decimals = DECIMALS[currency] ?? 2;
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  if (Number.isNaN(num)) return "0";
  return Math.abs(num)
    .toFixed(decimals)
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function currencySymbol(currency: string): string {
  return SYMBOLS[currency] ?? "";
}

// String-based formatting for the dashboard: no float rounding on large
// balances. USD shows as "$1,234.56"; other currencies keep their own code
// ("1,234.56 USDT") so USDT is never passed off as dollars.
export function splitAmount(value: string | null | undefined, currency: string) {
  const raw = (value ?? "0").trim();
  const negative = raw.startsWith("-");
  const [whole = "0", fraction = ""] = raw.replace(/^[-+]/, "").split(".");
  // Round to cents, half up, on the digits themselves.
  let cents = BigInt(whole || "0") * 100n + BigInt((fraction + "00").slice(0, 2));
  if (Number(fraction.charAt(2) || "0") >= 5) cents += 1n;
  const int = (cents / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const dec = (cents % 100n).toString().padStart(2, "0");
  const symbol = currency === "USD" ? "$" : currency === "EUR" ? "€" : currency === "GBP" ? "£" : "";
  const suffix = symbol ? "" : ` ${currency}`;
  const isZero = cents === 0n;
  return { negative: negative && !isZero, symbol, int, dec, suffix, isZero };
}

export function formatAmount(value: string | null | undefined, currency: string, opts: { sign?: boolean } = {}) {
  const a = splitAmount(value, currency);
  const sign = a.negative ? "-" : opts.sign && !a.isZero ? "+" : "";
  return `${sign}${a.symbol}${a.int}.${a.dec}${a.suffix}`;
}

export const CURRENCY_NAMES: Record<string, string> = {
  USD: "US Dollar",
  USDT: "Tether (USDT)",
  EUR: "Euro",
  GBP: "British Pound",
};

// Exact sum of decimal strings (8 decimals), for adding balances without floats.
export function addAmounts(...values: (string | null | undefined)[]): string {
  const SCALE = 100_000_000n;
  let total = 0n;
  for (const v of values) {
    const raw = (v ?? "0").trim();
    const negative = raw.startsWith("-");
    const [w = "0", f = ""] = raw.replace(/^[-+]/, "").split(".");
    const n = BigInt(w || "0") * SCALE + BigInt((f + "00000000").slice(0, 8));
    total += negative ? -n : n;
  }
  const negative = total < 0n;
  const abs = negative ? -total : total;
  return `${negative ? "-" : ""}${abs / SCALE}.${(abs % SCALE).toString().padStart(8, "0")}`;
}
