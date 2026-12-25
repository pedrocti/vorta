// GET /api/market/ticker — prices for the homepage markets strip. Public, no login.
//
// Sources (fetched on the server, cached for 60 s, so visitors never hit them directly
// and any API key stays secret):
//   Crypto  CoinGecko simple/price           no key needed
//   FX      open.er-api.com latest USD       no key needed, updates daily (EUR/USD, GBP/USD)
//   Stocks  Finnhub quote                    only when FINNHUB_API_KEY is set
// A source that fails is simply left out; the strip shows what it has.
import { Router } from "express";
import { logger } from "../lib/logger";

const router = Router();

type Item = { symbol: string; name: string; kind: "stock" | "crypto" | "fx"; price: number; changePct: number | null; currency: string };

const CRYPTO: { id: string; symbol: string; name: string }[] = [
  { id: "bitcoin", symbol: "BTC", name: "Bitcoin" },
  { id: "ethereum", symbol: "ETH", name: "Ethereum" },
  { id: "solana", symbol: "SOL", name: "Solana" },
  { id: "binancecoin", symbol: "BNB", name: "BNB" },
  { id: "ripple", symbol: "XRP", name: "XRP" },
];
const STOCKS: { symbol: string; name: string }[] = [
  { symbol: "AAPL", name: "Apple" },
  { symbol: "NVDA", name: "Nvidia" },
  { symbol: "MSFT", name: "Microsoft" },
  { symbol: "TSLA", name: "Tesla" },
  { symbol: "AMZN", name: "Amazon" },
  { symbol: "GOOGL", name: "Alphabet" },
  { symbol: "META", name: "Meta" },
];

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res.json();
}

async function crypto(): Promise<Item[]> {
  const ids = CRYPTO.map((c) => c.id).join(",");
  const data = (await getJson(`https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`)) as Record<string, { usd?: number; usd_24h_change?: number }>;
  return CRYPTO.flatMap((c) => {
    const row = data[c.id];
    if (!row || typeof row.usd !== "number") return [];
    return [{ symbol: c.symbol, name: c.name, kind: "crypto" as const, price: row.usd, changePct: typeof row.usd_24h_change === "number" ? row.usd_24h_change : null, currency: "USD" }];
  });
}

async function fx(): Promise<Item[]> {
  const data = (await getJson("https://open.er-api.com/v6/latest/USD")) as { result?: string; rates?: Record<string, number> };
  const r = data.rates;
  if (data.result !== "success" || !r) throw new Error("FX source returned no rates");
  const items: Item[] = [];
  if (r["EUR"]) items.push({ symbol: "EUR/USD", name: "Euro", kind: "fx", price: 1 / r["EUR"], changePct: null, currency: "USD" });
  if (r["GBP"]) items.push({ symbol: "GBP/USD", name: "Pound", kind: "fx", price: 1 / r["GBP"], changePct: null, currency: "USD" });
  return items;
}

async function stocks(): Promise<Item[]> {
  const key = process.env["FINNHUB_API_KEY"];
  if (!key) return [];
  const rows = await Promise.allSettled(
    STOCKS.map(async (s) => {
      const q = (await getJson(`https://finnhub.io/api/v1/quote?symbol=${s.symbol}&token=${encodeURIComponent(key)}`)) as { c?: number; dp?: number };
      if (typeof q.c !== "number" || q.c <= 0) throw new Error(`no quote for ${s.symbol}`);
      return { symbol: s.symbol, name: s.name, kind: "stock" as const, price: q.c, changePct: typeof q.dp === "number" ? q.dp : null, currency: "USD" };
    }),
  );
  return rows.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
}

// Sample data for local screenshots only; never on unless MARKET_FIXTURE=on.
function fixture(): Item[] {
  return [
    { symbol: "AAPL", name: "Apple", kind: "stock", price: 248.31, changePct: 1.24, currency: "USD" },
    { symbol: "NVDA", name: "Nvidia", kind: "stock", price: 187.9, changePct: -0.86, currency: "USD" },
    { symbol: "TSLA", name: "Tesla", kind: "stock", price: 412.55, changePct: 2.41, currency: "USD" },
    { symbol: "BTC", name: "Bitcoin", kind: "crypto", price: 96420.12, changePct: 0.92, currency: "USD" },
    { symbol: "ETH", name: "Ethereum", kind: "crypto", price: 3388.4, changePct: -1.35, currency: "USD" },
    { symbol: "MSFT", name: "Microsoft", kind: "stock", price: 452.1, changePct: 0.37, currency: "USD" },
    { symbol: "AMZN", name: "Amazon", kind: "stock", price: 229.64, changePct: -0.52, currency: "USD" },
    { symbol: "SOL", name: "Solana", kind: "crypto", price: 191.08, changePct: 3.12, currency: "USD" },
    { symbol: "EUR/USD", name: "Euro", kind: "fx", price: 1.1562, changePct: null, currency: "USD" },
    { symbol: "GBP/USD", name: "Pound", kind: "fx", price: 1.3412, changePct: null, currency: "USD" },
  ];
}

type Body = { items: Item[]; updatedAt: string; stocks: boolean };
let cache: { at: number; body: Body } | null = null;
let inflight: Promise<Body> | null = null;

async function load(): Promise<Body> {
  if (process.env["MARKET_FIXTURE"] === "on") return { items: fixture(), updatedAt: new Date().toISOString(), stocks: true };
  const [s, c, f] = await Promise.allSettled([stocks(), crypto(), fx()]);
  for (const [name, r] of [["stocks", s], ["crypto", c], ["fx", f]] as const) {
    if (r.status === "rejected") logger.warn({ err: String(r.reason) }, `Market ${name} source failed`);
  }
  const pick = (r: PromiseSettledResult<Item[]>) => (r.status === "fulfilled" ? r.value : []);
  const items = [...pick(s), ...pick(c), ...pick(f)];
  return { items, updatedAt: new Date().toISOString(), stocks: pick(s).length > 0 };
}

router.get("/market/ticker", async (_req, res) => {
  const fresh = cache && Date.now() - cache.at < 60_000;
  if (!fresh) {
    inflight ??= load().finally(() => { inflight = null; });
    const body = await inflight;
    // Keep the last good data if every source failed this time (and wait a minute before retrying).
    cache = { at: Date.now(), body: body.items.length || !cache ? body : cache.body };
  }
  res.set("Cache-Control", "public, max-age=30");
  res.json(cache!.body);
});

export default router;
