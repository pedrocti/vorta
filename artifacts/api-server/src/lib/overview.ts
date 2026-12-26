import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import {
  db,
  walletsTable,
  transactionsTable,
  transferRequestsTable,
  conciergeRequestsTable,
  merchantDepositsTable,
} from "@workspace/db";
import { usdAccountingOn } from "./usd";

// Money is summed as integer units of 1e-8 (the wallet's precision) with BigInt,
// so no figure on the dashboard ever goes through a float.
const SCALE = 100_000_000n;
function units(value: string | null | undefined): bigint {
  if (!value) return 0n;
  const negative = value.startsWith("-");
  const [whole, fraction = ""] = value.replace(/^-/, "").split(".");
  const n = BigInt(whole || "0") * SCALE + BigInt((fraction + "00000000").slice(0, 8));
  return negative ? -n : n;
}
function decimal(n: bigint): string {
  const negative = n < 0n;
  const abs = negative ? -n : n;
  const fraction = (abs % SCALE).toString().padStart(8, "0");
  return `${negative ? "-" : ""}${abs / SCALE}.${fraction}`;
}

type Wallet = typeof walletsTable.$inferSelect;
type Row = typeof transactionsTable.$inferSelect;
type Meta = Record<string, unknown>;

const CREDIT_TYPES = new Set(["DEPOSIT", "TRANSFER_IN", "ROI_CREDIT", "GIFT_RECEIVED"]);
type Category = "bills" | "concierge" | "transfers" | "withdrawals" | "investments" | "fees" | "other";
const SPEND_CATEGORY: Record<string, Category> = {
  BILL_PAYMENT: "bills",
  GIFT_SENT: "concierge",
  FLIGHT_PURCHASE: "concierge",
  TICKET_PURCHASE: "concierge",
  TRANSFER_OUT: "transfers",
  WITHDRAWAL: "withdrawals",
  INVESTMENT: "investments",
  FEE: "fees",
};
const CATEGORY_ORDER: Category[] = ["bills", "concierge", "transfers", "withdrawals", "investments", "fees", "other"];
const CATEGORY_LABEL: Record<Category, string> = {
  bills: "Bills", concierge: "Concierge", transfers: "Transfers", withdrawals: "Withdrawals",
  investments: "Investments", fees: "Fees", other: "Other",
};
// Spend Insight looks at a rolling window, so it is never empty just because a new month began.
export const SPEND_WINDOW_DAYS = 30;
// Both dollar accounts count towards Spend Insight: USDT is held 1:1 with the dollar.
const DOLLAR_CURRENCIES = ["USD", "USDT"] as const;

// A withdrawal is taken from the balance when requested, so a pending one counts.
function counts(row: Row) {
  return row.status === "COMPLETED" || (row.type === "WITHDRAWAL" && row.status === "PENDING");
}
function isCredit(row: Row) {
  if (row.type === "CONVERSION") return units(row.balanceAfter) > units(row.balanceBefore);
  return CREDIT_TYPES.has(row.type);
}

export async function buildOverview(userId: string, wallets: Wallet[]) {
  const usd = usdAccountingOn();
  const primaryCurrency = usd ? "USD" : "USDT";
  const primary = wallets.find((w) => w.currency === primaryCurrency);
  const balance = primary?.balance ?? "0";
  const lockedBalance = primary?.lockedBalance ?? "0";

  // Accounts worth showing: the primary one, plus any other wallet holding money.
  const accounts = wallets
    .filter((w) => w.currency === primaryCurrency || units(w.balance) > 0n || units(w.lockedBalance) > 0n)
    .sort((a, b) => (a.currency === primaryCurrency ? -1 : b.currency === primaryCurrency ? 1 : a.currency.localeCompare(b.currency)))
    .map((w) => ({
      walletId: w.id,
      currency: w.currency,
      balance: w.balance,
      lockedBalance: w.lockedBalance,
      isPrimary: w.currency === primaryCurrency,
    }));

  // This calendar month (UTC), in the primary currency.
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const windowStart = new Date(now.getTime() - SPEND_WINDOW_DAYS * 24 * 60 * 60 * 1000);

  // All of these are independent, so they go to the database together.
  const [monthRows, windowRows, pendingWithdrawals, heldTransfers, heldConcierge, [{ cryptoInReview }], [{ merchantInProgress }], { rows: savingsRows }] = await Promise.all([
    // This calendar month (UTC), in the primary currency.
    db.select().from(transactionsTable)
      .where(and(
        eq(transactionsTable.userId, userId),
        eq(transactionsTable.currency, primaryCurrency),
        gte(transactionsTable.createdAt, monthStart),
      ))
      .orderBy(desc(transactionsTable.createdAt))
      .limit(2000),
    // Spend Insight: the last 30 days across the dollar accounts.
    db.select().from(transactionsTable)
      .where(and(
        eq(transactionsTable.userId, userId),
        inArray(transactionsTable.currency, [...DOLLAR_CURRENCIES]),
        gte(transactionsTable.createdAt, windowStart),
      ))
      .orderBy(desc(transactionsTable.createdAt))
      .limit(5000),
    // Held: money already taken from the balance for something still in progress.
    db.select({ id: transactionsTable.id, amount: transactionsTable.amount, description: transactionsTable.description })
      .from(transactionsTable)
      .where(and(
        eq(transactionsTable.userId, userId),
        eq(transactionsTable.currency, primaryCurrency),
        eq(transactionsTable.type, "WITHDRAWAL"),
        eq(transactionsTable.status, "PENDING"),
      )),
    db.select({ id: transferRequestsTable.id, amount: transferRequestsTable.heldAmount, type: transferRequestsTable.destinationType })
      .from(transferRequestsTable)
      .where(and(
        eq(transferRequestsTable.userId, userId),
        eq(transferRequestsTable.sourceCurrency, primaryCurrency),
        inArray(transferRequestsTable.status, ["PAID_HOLDING", "PROCESSING"]),
      )),
    db.select({ id: conciergeRequestsTable.id, title: conciergeRequestsTable.title, amount: transactionsTable.amount })
      .from(conciergeRequestsTable)
      .innerJoin(transactionsTable, and(
        eq(transactionsTable.userId, conciergeRequestsTable.userId),
        sql`${transactionsTable.metadata}->>'conciergeRequestId' = ${conciergeRequestsTable.id}`,
        sql`${transactionsTable.metadata}->>'hold' = 'true'`,
      ))
      .where(and(
        eq(conciergeRequestsTable.userId, userId),
        eq(transactionsTable.currency, primaryCurrency),
        inArray(conciergeRequestsTable.status, ["PAID_HOLDING", "FULFILLING"]),
      )),
    // Pending: money on its way in that can't be spent yet.
    db.select({ cryptoInReview: sql<number>`count(*)::int` })
      .from(transactionsTable)
      .where(and(
        eq(transactionsTable.userId, userId),
        eq(transactionsTable.type, "DEPOSIT"),
        eq(transactionsTable.status, "PENDING"),
        sql`${transactionsTable.metadata}->>'depositSessionId' is not null`,
      )),
    db.select({ merchantInProgress: sql<number>`count(*)::int` })
      .from(merchantDepositsTable)
      .where(and(
        eq(merchantDepositsTable.userId, userId),
        inArray(merchantDepositsTable.status, ["REQUESTED", "INSTRUCTIONS_SENT", "PAID"]),
      )),
    // HiveSave: money the user has put aside. Plans only exist in USD.
    db.execute(sql`
      select coalesce(sum(balance), 0)::text as balance, count(*)::int as plans,
             coalesce(sum(interest_earned), 0)::text as interest
      from savings_plans where user_id = ${userId} and status = 'ACTIVE'`),
  ]);

  const [month, recent] = await Promise.all([tally(monthRows), tally(windowRows)]);

  const held: { kind: "WITHDRAWAL" | "TRANSFER" | "CONCIERGE"; id: string; label: string; amount: string }[] = [];
  for (const w of pendingWithdrawals) held.push({ kind: "WITHDRAWAL", id: w.id, label: w.description ?? "Withdrawal", amount: w.amount });
  for (const t of heldTransfers) {
    if (t.amount) held.push({ kind: "TRANSFER", id: t.id, label: `Transfer · ${t.type.replace(/_/g, " ").toLowerCase()}`, amount: t.amount });
  }
  for (const c of heldConcierge) held.push({ kind: "CONCIERGE", id: c.id, label: c.title, amount: c.amount });
  const heldTotal = held.reduce((sum, h) => sum + units(h.amount), 0n);

  const savingsRow = savingsRows[0] as { balance: string; plans: number; interest: string };

  return {
    savings: { balance: savingsRow.balance, activePlans: savingsRow.plans, interestEarned: savingsRow.interest },
    usdAccounting: usd,
    currency: primaryCurrency,
    balance,
    lockedBalance,
    accounts,
    month: {
      moneyIn: decimal(month.moneyIn),
      moneyOut: decimal(month.moneyOut),
      net: decimal(month.moneyIn - month.moneyOut),
    },
    pending: {
      creditsAmount: lockedBalance,
      depositsInReview: Number(cryptoInReview) + Number(merchantInProgress),
    },
    held: { total: decimal(heldTotal), items: held.slice(0, 20) },
    spend: {
      periodDays: SPEND_WINDOW_DAYS,
      total: decimal(recent.moneyOut),
      moneyIn: decimal(recent.moneyIn),
      transactionCount: recent.count,
      // Largest first, so the bar and the list read from where most money went.
      deployed: deployedSummary(recent),
      categories: CATEGORY_ORDER
        .filter((k) => recent.spend[k] > 0n)
        .sort((x, y) => (recent.spend[y] > recent.spend[x] ? 1 : recent.spend[y] < recent.spend[x] ? -1 : 0))
        .map((k) => ({ key: k, label: CATEGORY_LABEL[k], amount: decimal(recent.spend[k]), count: recent.counts[k] })),
    },
  };
}

// Deployed: money the user has put to work — HiveSave, concierge (including bills
// paid through it) and investments. Transfers, withdrawals and fees are money out
// but not deployed, and are listed separately so nothing is hidden.
function deployedSummary(t: Awaited<ReturnType<typeof tally>>) {
  const items = [
    { key: "savings" as const, label: "HiveSave", amount: t.savingsNet },
    { key: "concierge" as const, label: "Concierge", amount: t.spend.concierge + t.spend.bills },
    { key: "investments" as const, label: "Investments", amount: t.spend.investments },
  ];
  const notDeployed = [
    { key: "transfers" as const, label: "Transfers", amount: t.spend.transfers },
    { key: "withdrawals" as const, label: "Withdrawals", amount: t.spend.withdrawals },
    { key: "fees" as const, label: "Fees", amount: t.spend.fees },
    { key: "other" as const, label: "Other", amount: t.spend.other },
  ].filter((x) => x.amount > 0n);
  const total = items.reduce((sum, x) => sum + x.amount, 0n);
  return {
    total: decimal(total),
    items: items.map((x) => ({ key: x.key, label: x.label, amount: decimal(x.amount) })),
    notDeployed: notDeployed.map((x) => ({ key: x.key, label: x.label, amount: decimal(x.amount) })),
  };
}

// Adds up money in, money out and where it went, from ledger rows. A refund gives
// back what was spent, so it comes off the category it was spent in.
async function tally(rows: Row[]) {
  let moneyIn = 0n;
  let moneyOut = 0n;
  let count = 0;
  const spend: Record<Category, bigint> = { bills: 0n, concierge: 0n, transfers: 0n, withdrawals: 0n, investments: 0n, fees: 0n, other: 0n };
  const counts_: Record<Category, number> = { bills: 0, concierge: 0, transfers: 0, withdrawals: 0, investments: 0, fees: 0, other: 0 };
  let savingsIn = 0n;
  let savingsOut = 0n;
  const refundsToPlace: Row[] = [];
  for (const row of rows) {
    if (!counts(row)) continue;
    const amount = units(row.amount);
    // Moving money into or out of HiveSave is the user's own money changing place:
    // not money in or out, but it is money the user has deployed.
    if (row.type === "SAVINGS_DEPOSIT") { savingsIn += amount; continue; }
    if (row.type === "SAVINGS_WITHDRAWAL") { savingsOut += amount; continue; }
    if (row.type === "REFUND") {
      moneyIn += amount;
      refundsToPlace.push(row);
    } else if (isCredit(row)) {
      moneyIn += amount;
      count++;
    } else if (row.type !== "CONVERSION") {
      moneyOut += amount;
      const category = SPEND_CATEGORY[row.type] ?? "other";
      spend[category] += amount;
      counts_[category]++;
      count++;
    }
  }

  const conciergeIds = refundsToPlace
    .map((r) => (r.metadata as Meta | null)?.["conciergeRequestId"])
    .filter((v): v is string => typeof v === "string");
  const conciergeCategory = new Map<string, string>();
  if (conciergeIds.length) {
    const reqs = await db
      .select({ id: conciergeRequestsTable.id, category: conciergeRequestsTable.category })
      .from(conciergeRequestsTable)
      .where(inArray(conciergeRequestsTable.id, conciergeIds));
    for (const r of reqs) conciergeCategory.set(r.id, r.category);
  }
  for (const refund of refundsToPlace) {
    const meta = (refund.metadata as Meta | null) ?? {};
    const cid = meta["conciergeRequestId"];
    const category: Category = meta["transferRequestId"]
      ? "transfers"
      : typeof cid === "string"
        ? (conciergeCategory.get(cid) === "BILL_PAYMENT" ? "bills" : "concierge")
        : "other";
    const back = units(refund.amount);
    const taken = back > spend[category] ? spend[category] : back;
    spend[category] -= taken;
    moneyOut -= taken;
    moneyIn -= taken;
    // A charge given back in full no longer counts as a payment.
    if (taken > 0n && taken === back && counts_[category] > 0) { counts_[category]--; count--; }
  }
  // Net amount put into HiveSave in the period, never below zero.
  const savingsNet = savingsIn > savingsOut ? savingsIn - savingsOut : 0n;
  return { moneyIn, moneyOut, spend, counts: counts_, count, savingsNet };
}
