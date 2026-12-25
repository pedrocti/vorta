// Moving legacy balances (USDT, EUR, GBP) into each user's USD wallet.
//
// buildPlan reads, and only reads: it lists every legacy wallet holding money,
// works out the USD each one becomes at the admin's rates, and lists anything
// still open in a legacy currency that must be closed first. The same function
// runs again inside the execute transaction, with the wallets locked, so what
// runs is exactly what was previewed (the fingerprint proves it).
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { HttpError, type Tx } from "./money";

export const LEGACY_CURRENCIES = ["USDT", "EUR", "GBP"] as const;
export type LegacyCurrency = (typeof LEGACY_CURRENCIES)[number];

// A rate outside these bounds is almost certainly a typo (1085 for 1.085), and
// would over- or under-credit every user, so it is refused outright.
export const RATE_BOUNDS: Record<LegacyCurrency, [string, string]> = {
  USDT: ["0.95", "1.05"],
  EUR: ["0.50", "2.00"],
  GBP: ["0.50", "2.50"],
};

export type Rates = Partial<Record<LegacyCurrency, { rate: string; source: string }>>;

type Exec = Pick<Tx, "execute">;

// ---- exact decimal arithmetic on strings (no floats anywhere) --------------

const SCALE = 18n;
function toUnits(value: string, scale = SCALE): bigint {
  const negative = value.startsWith("-");
  const [whole, fraction = ""] = value.replace(/^-/, "").split(".");
  const n = BigInt(whole || "0") * 10n ** scale + BigInt((fraction + "0".repeat(Number(scale))).slice(0, Number(scale)) || "0");
  return negative ? -n : n;
}
function fromUnits(n: bigint, scale: number): string {
  const s = n.toString().padStart(scale + 1, "0");
  return scale === 0 ? s : `${s.slice(0, -scale)}.${s.slice(-scale)}`;
}
// balance x rate, rounded half up to cents (same as Postgres round(x, 2) for positives).
export function usdFor(balance: string, rate: string): string {
  const product = toUnits(balance, 8n) * toUnits(rate, 10n); // scale 18
  const cents = (product + 5n * 10n ** 15n) / 10n ** 16n;
  return fromUnits(cents, 2);
}
export function trimDecimal(value: string): string {
  return value.includes(".") ? value.replace(/0+$/, "").replace(/\.$/, "") : value;
}
function compare(a: string, b: string): number {
  const d = toUnits(a) - toUnits(b);
  return d === 0n ? 0 : d > 0n ? 1 : -1;
}

// ---- input checking --------------------------------------------------------

export function parseRates(raw: unknown): Rates {
  if (!raw || typeof raw !== "object") throw new HttpError(400, "rates is required");
  const out: Rates = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!LEGACY_CURRENCIES.includes(key as LegacyCurrency)) throw new HttpError(400, `${key} is not a legacy currency`);
    const currency = key as LegacyCurrency;
    if (value == null || value === "") continue;
    const v = value as { rate?: unknown; source?: unknown };
    const rate = typeof v.rate === "string" || typeof v.rate === "number" ? String(v.rate).trim() : "";
    if (!/^\d{1,8}(\.\d{1,10})?$/.test(rate) || !/[1-9]/.test(rate)) {
      throw new HttpError(400, `${currency} rate must be a positive number with at most 10 decimals, like 1.0850`);
    }
    const [low, high] = RATE_BOUNDS[currency];
    if (compare(rate, low) < 0 || compare(rate, high) > 0) {
      throw new HttpError(400, `${currency} rate ${rate} is outside the expected range ${low}–${high}. Check for a typo.`);
    }
    const source = typeof v.source === "string" ? v.source.trim() : "";
    if (!source) throw new HttpError(400, `Say where the ${currency} rate comes from, for example "ECB reference rate, 24 Dec"`);
    if (source.length > 200) throw new HttpError(400, `${currency} rate source is too long (200 characters at most)`);
    out[currency] = { rate, source };
  }
  return out;
}

export function parseScope(raw: unknown): string[] | null {
  if (raw == null) return null;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 100 || raw.some((v) => typeof v !== "string" || !v)) {
    throw new HttpError(400, "userIds must be a list of 1 to 100 user ids");
  }
  return [...new Set(raw as string[])].sort();
}

// ---- the plan --------------------------------------------------------------

export type PlanRow = {
  userId: string;
  email: string;
  name: string;
  sourceWalletId: string;
  currency: LegacyCurrency;
  balance: string;
  rate: string;
  rateSource: string;
  usdCredit: string;
  usdBalanceBefore: string;
  usdBalanceAfter: string;
};
export type Blocker = { kind: "PENDING_CREDIT" | "WITHDRAWAL" | "TRANSFER" | "CONCIERGE"; id: string; userId: string; email: string; currency: string; amount: string; label: string };
export type Plan = {
  scope: string[] | null;
  rows: PlanRow[];
  dust: { userId: string; email: string; sourceWalletId: string; currency: string; balance: string }[];
  missingRates: LegacyCurrency[];
  blockers: Blocker[];
  warnings: { kind: "TRANSFER_QUOTE"; id: string; email: string; currency: string; amount: string; label: string }[];
  totals: { currency: LegacyCurrency; wallets: number; balance: string; usd: string }[];
  usdTotal: string;
  fingerprint: string;
};

// "and <column> in ($1, $2, ...)" with every id as a bound parameter, or nothing.
const scopeSql = (column: string, scope: string[] | null) =>
  scope ? sql`and ${sql.raw(column)} in (${sql.join(scope.map((s) => sql`${s}`), sql`, `)})` : sql``;

type WalletRow = { id: string; user_id: string; currency: LegacyCurrency; balance: string; locked_balance: string; email: string; name: string };

export async function buildPlan(exec: Exec, rates: Rates, scope: string[] | null, lock = false): Promise<Plan> {
  // Every legacy wallet that holds anything, in a fixed order so locks are always
  // taken in the same order and the fingerprint is stable.
  const walletRows = (
    await exec.execute(sql`
      select w.id, w.user_id, w.currency::text as currency, w.balance::text as balance,
             w.locked_balance::text as locked_balance, u.email,
             trim(coalesce(u.first_name,'') || ' ' || coalesce(u.last_name,'')) as name
      from wallets w join users u on u.id = w.user_id
      where w.currency <> 'USD' and (w.balance <> 0 or w.locked_balance <> 0)
      ${scopeSql("w.user_id", scope)}
      order by w.id
      ${lock ? sql`for update of w` : sql``}
    `)
  ).rows as WalletRow[];

  const blockers: Blocker[] = [];
  for (const w of walletRows) {
    if (compare(w.locked_balance, "0") !== 0) {
      blockers.push({ kind: "PENDING_CREDIT", id: w.id, userId: w.user_id, email: w.email, currency: w.currency, amount: trimDecimal(w.locked_balance), label: "Pending admin credit not yet released or cancelled" });
    }
  }
  const withdrawals = (await exec.execute(sql`
    select t.id, t.user_id, u.email, t.currency::text as currency, t.amount::text as amount, coalesce(t.description,'Withdrawal') as label
    from transactions t join users u on u.id = t.user_id
    where t.type = 'WITHDRAWAL' and t.status in ('PENDING','PROCESSING') and t.currency <> 'USD' ${scopeSql("t.user_id", scope)}
    order by t.created_at`)).rows as Record<string, string>[];
  for (const r of withdrawals) blockers.push({ kind: "WITHDRAWAL", id: r.id!, userId: r.user_id!, email: r.email!, currency: r.currency!, amount: trimDecimal(r.amount!), label: r.label! });

  const transfers = (await exec.execute(sql`
    select t.id, t.user_id, u.email, t.source_currency as currency, coalesce(t.held_amount, t.source_amount)::text as amount,
           t.status::text as status, t.destination_type::text as dest
    from transfer_requests t join users u on u.id = t.user_id
    where t.source_currency <> 'USD' and t.status in ('NEW','REVIEWING','QUOTED','PAID_HOLDING','PROCESSING') ${scopeSql("t.user_id", scope)}
    order by t.created_at`)).rows as Record<string, string>[];
  const warnings: Plan["warnings"] = [];
  for (const r of transfers) {
    const label = `Transfer · ${r.dest!.replace(/_/g, " ").toLowerCase()} (${r.status!.replace(/_/g, " ").toLowerCase()})`;
    if (r.status === "PAID_HOLDING" || r.status === "PROCESSING") {
      blockers.push({ kind: "TRANSFER", id: r.id!, userId: r.user_id!, email: r.email!, currency: r.currency!, amount: trimDecimal(r.amount!), label });
    } else {
      warnings.push({ kind: "TRANSFER_QUOTE", id: r.id!, email: r.email!, currency: r.currency!, amount: trimDecimal(r.amount!), label });
    }
  }

  const concierge = (await exec.execute(sql`
    select c.id, c.user_id, u.email, t.currency::text as currency, t.amount::text as amount, c.title as label
    from concierge_requests c
    join users u on u.id = c.user_id
    join transactions t on t.user_id = c.user_id and t.metadata->>'conciergeRequestId' = c.id and t.metadata->>'hold' = 'true'
    where c.status in ('PAID_HOLDING','FULFILLING') and t.currency <> 'USD' ${scopeSql("c.user_id", scope)}
    order by c.created_at`)).rows as Record<string, string>[];
  for (const r of concierge) blockers.push({ kind: "CONCIERGE", id: r.id!, userId: r.user_id!, email: r.email!, currency: r.currency!, amount: trimDecimal(r.amount!), label: r.label! });

  // Current USD balances, for showing before/after.
  const userIds = [...new Set(walletRows.map((w) => w.user_id))];
  const usdBalances = new Map<string, string>();
  if (userIds.length) {
    const usd = (await exec.execute(sql`
      select user_id, balance::text as balance from wallets where currency = 'USD' ${scopeSql("user_id", userIds)}`)).rows as { user_id: string; balance: string }[];
    for (const u of usd) usdBalances.set(u.user_id, u.balance);
  }
  const runningUsd = new Map<string, bigint>();

  const rows: PlanRow[] = [];
  const dust: Plan["dust"] = [];
  const missing = new Set<LegacyCurrency>();
  const totals = new Map<LegacyCurrency, { wallets: number; balance: bigint; usd: bigint }>();
  for (const w of walletRows) {
    if (compare(w.balance, "0") <= 0) continue; // only a locked amount: reported as a blocker above
    const r = rates[w.currency];
    if (!r) { missing.add(w.currency); continue; }
    const usdCredit = usdFor(w.balance, r.rate);
    if (usdCredit === "0.00") {
      // Worth less than half a cent: left exactly where it is, never zeroed.
      dust.push({ userId: w.user_id, email: w.email, sourceWalletId: w.id, currency: w.currency, balance: trimDecimal(w.balance) });
      continue;
    }
    const before = runningUsd.get(w.user_id) ?? toUnits(usdBalances.get(w.user_id) ?? "0", 8n);
    const after = before + toUnits(usdCredit, 8n);
    runningUsd.set(w.user_id, after);
    rows.push({
      userId: w.user_id, email: w.email, name: w.name, sourceWalletId: w.id, currency: w.currency,
      balance: trimDecimal(w.balance), rate: r.rate, rateSource: r.source, usdCredit,
      usdBalanceBefore: trimDecimal(fromUnits(before, 8)), usdBalanceAfter: trimDecimal(fromUnits(after, 8)),
    });
    const t = totals.get(w.currency) ?? { wallets: 0, balance: 0n, usd: 0n };
    t.wallets += 1;
    t.balance += toUnits(w.balance, 8n);
    t.usd += toUnits(usdCredit, 2n);
    totals.set(w.currency, t);
  }

  const usdTotal = [...totals.values()].reduce((s, t) => s + t.usd, 0n);
  const usedRates = Object.fromEntries(
    LEGACY_CURRENCIES.filter((c) => rates[c]).map((c) => [c, rates[c]]),
  );
  const fingerprint = createHash("sha256")
    .update(JSON.stringify({
      scope,
      rates: usedRates,
      wallets: walletRows.map((w) => [w.id, w.currency, w.balance, w.locked_balance]),
    }))
    .digest("hex")
    .slice(0, 32);

  return {
    scope,
    rows,
    dust,
    missingRates: LEGACY_CURRENCIES.filter((c) => missing.has(c)),
    blockers,
    warnings,
    totals: LEGACY_CURRENCIES.filter((c) => totals.has(c)).map((c) => {
      const t = totals.get(c)!;
      return { currency: c, wallets: t.wallets, balance: trimDecimal(fromUnits(t.balance, 8)), usd: fromUnits(t.usd, 2) };
    }),
    usdTotal: fromUnits(usdTotal, 2),
    fingerprint,
  };
}
