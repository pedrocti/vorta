const DECIMALS: Record<string, number> = { USDT: 2, USD: 2, GBP: 2, NGN: 0 };
const SYMBOLS: Record<string, string> = { USDT: 'USDT ', USD: '$', GBP: '£', NGN: '₦' };

export function formatMoney(amount: string | number, currency: string): string {
  const decimals = DECIMALS[currency] ?? 2;
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  return SYMBOLS[currency] + num.toFixed(decimals).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
