// GET /api/market/ticker — prices for the homepage markets strip. Public, no login.
//
// Sources are official or regulated, fetched on the server and cached, so visitors
// never hit them directly and any API key stays secret:
//   Indices + rates  Federal Reserve Bank of St. Louis (FRED)   no key; daily close
//                    S&P 500, Dow Jones, Nasdaq Composite, US 10Y/2Y Treasury, Fed funds
//   FX               European Central Bank reference rates      no key; daily (via Frankfurter)
//   Crypto           Coinbase Exchange (US-listed, regulated)   no key; live, 24h change
//   Stocks           Finnhub                                    only when FINNHUB_API_KEY is set
// A source that fails is left out and the strip shows what it has.
import { Router } from "express";
import { logger } from "../lib/logger";

const router = Router();

export type Kind = "index" | "rate" | "fx" | "stock" | "crypto";
export type Item = {
  symbol: string;
  name: string;
  kind: Kind;
  price: number;
  /** How `price` is shown: dollars, index points, a percentage yield, or an FX rate. */
  unit: "usd" | "points" | "pct" | "fx";
  /** Change since the previous close (or the last 24 h for crypto). */
  change: number | null;
  /** "pct" = percent change; "bp" = basis points (used for yields and rates). */
  changeUnit: "pct" | "bp";
  source: "FRED" | "ECB" | "Coinbase" | "Finnhub";
  /** Date (YYYY-MM-DD) of a daily close, or an ISO time for live prices. */
  asOf: string;
};

const FRED: { id: string; symbol: string; name: string; kind: "index" | "rate" }[] = [
  { id: "SP500", symbol: "S&P 500", name: "S&P 500 index", kind: "index" },
  { id: "DJIA", symbol: "Dow Jones", name: "Dow Jones Industrial Average", kind: "index" },
  { id: "NASDAQCOM", symbol: "Nasdaq", name: "Nasdaq Composite index", kind: "index" },
  { id: "DGS10", symbol: "US 10Y", name: "10-year US Treasury yield", kind: "rate" },
  { id: "DGS2", symbol: "US 2Y", name: "2-year US Treasury yield", kind: "rate" },
  { id: "DFF", symbol: "Fed funds", name: "Effective federal funds rate", kind: "rate" },
];
const FX: { code: string; symbol: string; name: string; invert: boolean }[] = [
  { code: "EUR", symbol: "EUR/USD", name: "Euro in US dollars", invert: true },
  { code: "GBP", symbol: "GBP/USD", name: "British pound in US dollars", invert: true },
  { code: "JPY", symbol: "USD/JPY", name: "US dollar in Japanese yen", invert: false },
  { code: "CHF", symbol: "USD/CHF", name: "US dollar in Swiss francs", invert: false },
];
const CRYPTO: { product: string; symbol: string; name: string }[] = [
  { product: "BTC-USD", symbol: "BTC", name: "Bitcoin" },
  { product: "ETH-USD", symbol: "ETH", name: "Ethereum" },
];
const STOCKS: { symbol: string; name: string }[] = [
  { symbol: "AAPL", name: "Apple" },
  { symbol: "MSFT", name: "Microsoft" },
  { symbol: "NVDA", name: "Nvidia" },
  { symbol: "AMZN", name: "Amazon" },
  { symbol: "GOOGL", name: "Alphabet" },
  { symbol: "JPM", name: "JPMorgan Chase" },
  { symbol: "V", name: "Visa" },
];

const UA = { "user-agent": "VortaHive/1.0 (+https://vortahive.com)" };

async function fetchText(url: string, accept: string): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { accept, ...UA } });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res.text();
}
const fetchJson = async (url: string) => JSON.parse(await fetchText(url, "application/json")) as unknown;

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;

/** FRED graph CSV → the last two observations that have a value ("." means no data that day). */
export function lastTwoFromFredCsv(csv: string): { date: string; value: number; prev: number | null } | null {
  const rows = csv.trim().split(/\r?\n/).slice(1)
    .map((line) => line.split(","))
    .filter((c) => c.length >= 2 && /^\d{4}-\d{2}-\d{2}$/.test(c[0]!) && c[1] !== "." && c[1] !== "")
    .map((c) => ({ date: c[0]!, value: Number(c[1]) }))
    .filter((r) => Number.isFinite(r.value));
  const last = rows.at(-1);
  if (!last) return null;
  const prev = rows.at(-2)?.value ?? null;
  return { date: last.date, value: last.value, prev };
}

async function fred(): Promise<Item[]> {
  const start = daysAgo(21);
  const rows = await Promise.allSettled(FRED.map(async (s) => {
    const csv = await fetchText(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${s.id}&cosd=${start}`, "text/csv");
    const p = lastTwoFromFredCsv(csv);
    if (!p) throw new Error(`no FRED data for ${s.id}`);
    const isRate = s.kind === "rate";
    const change = p.prev == null ? null
      : isRate ? round((p.value - p.prev) * 100, 0)          // basis points
      : round(((p.value - p.prev) / p.prev) * 100, 2);       // percent
    const item: Item = {
      symbol: s.symbol, name: s.name, kind: s.kind, price: p.value,
      unit: isRate ? "pct" : "points", change, changeUnit: isRate ? "bp" : "pct",
      source: "FRED", asOf: p.date,
    };
    return item;
  }));
  return rows.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
}

/** ECB time series (Frankfurter v1, base USD) → latest rate per pair with change vs the previous fixing. */
export function fxFromEcbSeries(data: unknown): Item[] {
  const rates = (data as { rates?: Record<string, Record<string, number>> })?.rates;
  if (!rates) throw new Error("ECB source returned no rates");
  const dates = Object.keys(rates).sort();
  const lastDate = dates.at(-1);
  if (!lastDate) throw new Error("ECB source returned no dates");
  const prevDate = dates.at(-2);
  return FX.flatMap((f) => {
    const now = rates[lastDate]?.[f.code];
    if (typeof now !== "number" || now <= 0) return [];
    const before = prevDate ? rates[prevDate]?.[f.code] : undefined;
    const price = f.invert ? 1 / now : now;
    const prevPrice = typeof before === "number" && before > 0 ? (f.invert ? 1 / before : before) : null;
    return [{
      symbol: f.symbol, name: f.name, kind: "fx" as const, price,
      unit: "fx" as const, change: prevPrice ? round(((price - prevPrice) / prevPrice) * 100, 2) : null,
      changeUnit: "pct" as const, source: "ECB" as const, asOf: lastDate,
    }];
  });
}

async function fx(): Promise<Item[]> {
  const codes = FX.map((f) => f.code).join(",");
  return fxFromEcbSeries(await fetchJson(`https://api.frankfurter.dev/v1/${daysAgo(10)}..?base=USD&symbols=${codes}`));
}

/** Coinbase Exchange /products/:id/stats → price and 24 h change. */
export function cryptoFromCoinbaseStats(c: { symbol: string; name: string }, stats: unknown, at: string): Item | null {
  const s = stats as { open?: string; last?: string };
  const last = Number(s?.last), open = Number(s?.open);
  if (!Number.isFinite(last) || last <= 0) return null;
  return {
    symbol: c.symbol, name: c.name, kind: "crypto", price: last, unit: "usd",
    change: Number.isFinite(open) && open > 0 ? round(((last - open) / open) * 100, 2) : null,
    changeUnit: "pct", source: "Coinbase", asOf: at,
  };
}

async function crypto(): Promise<Item[]> {
  const at = new Date().toISOString();
  const rows = await Promise.allSettled(CRYPTO.map(async (c) => {
    const item = cryptoFromCoinbaseStats(c, await fetchJson(`https://api.exchange.coinbase.com/products/${c.product}/stats`), at);
    if (!item) throw new Error(`no Coinbase price for ${c.product}`);
    return item;
  }));
  return rows.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
}

async function stocks(): Promise<Item[]> {
  const key = process.env["FINNHUB_API_KEY"];
  if (!key) return [];
  const rows = await Promise.allSettled(STOCKS.map(async (s) => {
    const q = (await fetchJson(`https://finnhub.io/api/v1/quote?symbol=${s.symbol}&token=${encodeURIComponent(key)}`)) as { c?: number; dp?: number; t?: number };
    if (typeof q.c !== "number" || q.c <= 0) throw new Error(`no quote for ${s.symbol}`);
    const item: Item = {
      symbol: s.symbol, name: s.name, kind: "stock", price: q.c, unit: "usd",
      change: typeof q.dp === "number" ? round(q.dp, 2) : null, changeUnit: "pct",
      source: "Finnhub", asOf: q.t ? new Date(q.t * 1000).toISOString() : new Date().toISOString(),
    };
    return item;
  }));
  return rows.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
}

// Sample data for local screenshots only; never on unless MARKET_FIXTURE=on.
function fixture(): Item[] {
  const d = daysAgo(1), now = new Date().toISOString();
  const i = (symbol: string, name: string, kind: Kind, price: number, unit: Item["unit"], change: number, changeUnit: Item["changeUnit"], source: Item["source"], asOf: string): Item =>
    ({ symbol, name, kind, price, unit, change, changeUnit, source, asOf });
  return [
    i("S&P 500", "S&P 500 index", "index", 6812.4, "points", 0.42, "pct", "FRED", d),
    i("Dow Jones", "Dow Jones Industrial Average", "index", 48215.77, "points", 0.18, "pct", "FRED", d),
    i("Nasdaq", "Nasdaq Composite index", "index", 23104.9, "points", -0.31, "pct", "FRED", d),
    i("US 10Y", "10-year US Treasury yield", "rate", 4.98, "pct", -1, "bp", "FRED", d),
    i("US 2Y", "2-year US Treasury yield", "rate", 4.21, "pct", 2, "bp", "FRED", d),
    i("Fed funds", "Effective federal funds rate", "rate", 3.58, "pct", 0, "bp", "FRED", d),
    i("EUR/USD", "Euro in US dollars", "fx", 1.1562, "fx", 0.12, "pct", "ECB", d),
    i("GBP/USD", "British pound in US dollars", "fx", 1.3412, "fx", -0.08, "pct", "ECB", d),
    i("USD/JPY", "US dollar in Japanese yen", "fx", 151.37, "fx", 0.21, "pct", "ECB", d),
    i("AAPL", "Apple", "stock", 248.31, "usd", 1.24, "pct", "Finnhub", now),
    i("MSFT", "Microsoft", "stock", 452.1, "usd", 0.37, "pct", "Finnhub", now),
    i("JPM", "JPMorgan Chase", "stock", 241.66, "usd", 0.55, "pct", "Finnhub", now),
    i("BTC", "Bitcoin", "crypto", 96420.12, "usd", 0.92, "pct", "Coinbase", now),
    i("ETH", "Ethereum", "crypto", 3388.4, "usd", -1.35, "pct", "Coinbase", now),
  ];
}

// Daily sources change once a day, so ask them hourly; live ones every minute.
type Cached = { at: number; items: Item[] };
const TTL = { fred: 60 * 60_000, fx: 60 * 60_000, stocks: 60_000, crypto: 60_000 } as const;
const LOADERS = { fred, fx, stocks, crypto } as const;
const store: Partial<Record<keyof typeof LOADERS, Cached>> = {};

async function source(name: keyof typeof LOADERS): Promise<Item[]> {
  const hit = store[name];
  if (hit && Date.now() - hit.at < TTL[name]) return hit.items;
  try {
    const items = await LOADERS[name]();
    // Keep the last good data if a source comes back empty, and try again later.
    if (items.length || !hit) store[name] = { at: Date.now(), items };
    return items.length ? items : (hit?.items ?? []);
  } catch (err) {
    logger.warn({ err: String(err) }, `Market ${name} source failed`);
    if (hit) store[name] = { at: Date.now() - TTL[name] + 60_000, items: hit.items }; // retry in a minute
    return hit?.items ?? [];
  }
}

type Body = { items: Item[]; updatedAt: string; sources: string[] };
let inflight: Promise<Body> | null = null;
let lastBody: { at: number; body: Body } | null = null;

async function load(): Promise<Body> {
  if (process.env["MARKET_FIXTURE"] === "on") {
    const items = fixture();
    return { items, updatedAt: new Date().toISOString(), sources: [...new Set(items.map((x) => x.source))] };
  }
  const [f, s, x, c] = await Promise.all([source("fred"), source("stocks"), source("fx"), source("crypto")]);
  // Benchmarks first, crypto last.
  const items = [...f.filter((i) => i.kind === "index"), ...f.filter((i) => i.kind === "rate"), ...x, ...s, ...c];
  return { items, updatedAt: new Date().toISOString(), sources: [...new Set(items.map((i) => i.source))] };
}

router.get("/market/ticker", async (_req, res) => {
  if (!lastBody || Date.now() - lastBody.at >= 60_000) {
    inflight ??= load().finally(() => { inflight = null; });
    lastBody = { at: Date.now(), body: await inflight };
  }
  res.set("Cache-Control", "public, max-age=30");
  res.json(lastBody.body);
});

export default router;
