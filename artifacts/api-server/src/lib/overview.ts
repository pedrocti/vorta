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
const SPEND_CATEGORY: Record<string, "bills" | "concierge" | "transfers" | "other"> = {
  BILL_PAYMENT: "bills",
  GIFT_SENT: "concierge",
  FLIGHT_PURCHASE: "concierge",
  TICKET_PURCHASE: "concierge",
  TRANSFER_OUT: "transfers",
  WITHDRAWAL: "other",
  FEE: "other",
  INVESTMENT: "other",
};
const CATEGORY_LABEL = { bills: "Bills", concierge: "Concierge", transfers: "Transfers", other: "Other" } as const;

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
  const monthRows = await db
    .select()
    .from(transactionsTable)
    .where(and(
      eq(transactionsTable.userId, userId),
      eq(transactionsTable.currency, primaryCurrency),
      gte(transactionsTable.createdAt, monthStart),
    ))
    .orderBy(desc(transactionsTable.createdAt))
    .limit(2000);

  let moneyIn = 0n;
  let moneyOut = 0n;
  const spend = { bills: 0n, concierge: 0n, transfers: 0n, other: 0n };
  const refundsToPlace: Row[] = [];
  for (const row of monthRows) {
    if (!counts(row)) continue;
    // Moving money into or out of HiveSave is the user's own money changing place.
    if (row.type === "SAVINGS_DEPOSIT" || row.type === "SAVINGS_WITHDRAWAL") continue;
    const amount = units(row.amount);
    if (row.type === "REFUND") {
      moneyIn += amount;
      refundsToPlace.push(row);
    } else if (isCredit(row)) {
      moneyIn += amount;
    } else if (row.type !== "CONVERSION") {
      moneyOut += amount;
      const category = SPEND_CATEGORY[row.type] ?? "other";
      spend[category] += amount;
    }
  }

  // A refund gives back what was spent, so it comes off the category it was spent in.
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
    const category: keyof typeof spend = meta["transferRequestId"]
      ? "transfers"
      : typeof cid === "string"
        ? (conciergeCategory.get(cid) === "BILL_PAYMENT" ? "bills" : "concierge")
        : "other";
    const back = units(refund.amount);
    const taken = back > spend[category] ? spend[category] : back;
    spend[category] -= taken;
    moneyOut -= taken;
    moneyIn -= taken;
  }
  const spendTotal = spend.bills + spend.concierge + spend.transfers + spend.other;

  // Held: money already taken from the balance for something still in progress.
  const held: { kind: "WITHDRAWAL" | "TRANSFER" | "CONCIERGE"; id: string; label: string; amount: string }[] = [];
  const pendingWithdrawals = await db
    .select({ id: transactionsTable.id, amount: transactionsTable.amount, description: transactionsTable.description })
    .from(transactionsTable)
    .where(and(
      eq(transactionsTable.userId, userId),
      eq(transactionsTable.currency, primaryCurrency),
      eq(transactionsTable.type, "WITHDRAWAL"),
      eq(transactionsTable.status, "PENDING"),
    ));
  for (const w of pendingWithdrawals) held.push({ kind: "WITHDRAWAL", id: w.id, label: w.description ?? "Withdrawal", amount: w.amount });

  const heldTransfers = await db
    .select({ id: transferRequestsTable.id, amount: transferRequestsTable.heldAmount, type: transferRequestsTable.destinationType })
    .from(transferRequestsTable)
    .where(and(
      eq(transferRequestsTable.userId, userId),
      eq(transferRequestsTable.sourceCurrency, primaryCurrency),
      inArray(transferRequestsTable.status, ["PAID_HOLDING", "PROCESSING"]),
    ));
  for (const t of heldTransfers) {
    if (t.amount) held.push({ kind: "TRANSFER", id: t.id, label: `Transfer · ${t.type.replace(/_/g, " ").toLowerCase()}`, amount: t.amount });
  }

  const heldConcierge = await db
    .select({ id: conciergeRequestsTable.id, title: conciergeRequestsTable.title, amount: transactionsTable.amount })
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
    ));
  for (const c of heldConcierge) held.push({ kind: "CONCIERGE", id: c.id, label: c.title, amount: c.amount });

  const heldTotal = held.reduce((sum, h) => sum + units(h.amount), 0n);

  // Pending: money on its way in that can't be spent yet.
  const [{ cryptoInReview }] = await db
    .select({ cryptoInReview: sql<number>`count(*)::int` })
    .from(transactionsTable)
    .where(and(
      eq(transactionsTable.userId, userId),
      eq(transactionsTable.type, "DEPOSIT"),
      eq(transactionsTable.status, "PENDING"),
      sql`${transactionsTable.metadata}->>'depositSessionId' is not null`,
    ));
  const [{ merchantInProgress }] = await db
    .select({ merchantInProgress: sql<number>`count(*)::int` })
    .from(merchantDepositsTable)
    .where(and(
      eq(merchantDepositsTable.userId, userId),
      inArray(merchantDepositsTable.status, ["REQUESTED", "INSTRUCTIONS_SENT", "PAID"]),
    ));

  // HiveSave: money the user has put aside. Plans only exist in USD.
  const { rows: savingsRows } = await db.execute(sql`
    select coalesce(sum(balance), 0)::text as balance, count(*)::int as plans,
           coalesce(sum(interest_earned), 0)::text as interest
    from savings_plans where user_id = ${userId} and status = 'ACTIVE'`);
  const savingsRow = savingsRows[0] as { balance: string; plans: number; interest: string };

  return {
    savings: { balance: savingsRow.balance, activePlans: savingsRow.plans, interestEarned: savingsRow.interest },
    usdAccounting: usd,
    currency: primaryCurrency,
    balance,
    lockedBalance,
    accounts,
    month: {
      moneyIn: decimal(moneyIn),
      moneyOut: decimal(moneyOut),
      net: decimal(moneyIn - moneyOut),
    },
    pending: {
      creditsAmount: lockedBalance,
      depositsInReview: Number(cryptoInReview) + Number(merchantInProgress),
    },
    held: { total: decimal(heldTotal), items: held.slice(0, 20) },
    spend: {
      total: decimal(spendTotal),
      categories: (Object.keys(spend) as (keyof typeof spend)[])
        .filter((k) => spend[k] > 0n)
        .map((k) => ({ key: k, label: CATEGORY_LABEL[k], amount: decimal(spend[k]) })),
    },
  };
}
