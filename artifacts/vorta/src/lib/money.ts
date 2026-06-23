const DECIMALS: Record<string, number> = { USDT: 2, USD: 2, GBP: 2, NGN: 0 };
const SYMBOLS:  Record<string, string> = { USDT: "$", USD: "$", GBP: "£", NGN: "₦" };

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
