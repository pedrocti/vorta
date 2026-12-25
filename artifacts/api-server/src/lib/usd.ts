import { sql, eq, and } from "drizzle-orm";
import { walletsTable } from "@workspace/db";
import { HttpError, type Tx } from "./money";
import { generateId } from "./id";

// USD accounting is switched on by the USD_ACCOUNTING service variable. It stays
// off until the balance migration, so behaviour is unchanged until then.
export function usdAccountingOn(): boolean {
  return process.env["USD_ACCOUNTING"] === "on";
}

// "40.00000000" -> "40.00", "12.5" -> "12.50", "0.125" -> "0.125": cents always
// shown, extra decimals kept only when they are not zero. String-only, no floats.
export function formatUsd(amount: string): string {
  const [whole, fraction = ""] = amount.split(".");
  const trimmed = fraction.replace(/0+$/, "");
  return `$${whole}.${trimmed.padEnd(2, "0")}`;
}

// A positive decimal string with at most `maxDecimals` decimal places and
// `maxDigits` digits before the point. Never parsed as a float.
function decimal(raw: unknown, field: string, maxDigits: number, maxDecimals: number): string {
  if (typeof raw !== "string" && typeof raw !== "number") throw new HttpError(400, `${field} is required`);
  const value = String(raw).trim();
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) throw new HttpError(400, `${field} must be a positive number like 100.50`);
  const [, whole, fraction = ""] = match;
  if (fraction.length > maxDecimals) throw new HttpError(400, `${field} allows at most ${maxDecimals} decimal places`);
  if (whole.replace(/^0+(?=\d)/, "").length > maxDigits) throw new HttpError(400, `${field} is too large`);
  if (!/[1-9]/.test(value)) throw new HttpError(400, `${field} must be greater than zero`);
  return value;
}

export type ConversionInput = {
  originalAmount: string;
  method: "RATE" | "EXACT_USD";
  usdRate: string | null;
  usdCredit: string | null;
  rateSource: string;
};

// Checks the admin's conversion form. Throws a 400 HttpError naming the problem.
export function parseConversion(body: Record<string, unknown>): ConversionInput {
  const originalAmount = decimal(body["originalAmount"], "Amount received", 20, 18);
  const method = body["method"];
  if (method !== "RATE" && method !== "EXACT_USD") throw new HttpError(400, "method must be RATE or EXACT_USD");
  const rateSource = typeof body["rateSource"] === "string" ? body["rateSource"].trim() : "";
  if (!rateSource) throw new HttpError(400, "Rate source is required, for example \"Binance BTC/USDT 14:05 WAT\"");
  if (rateSource.length > 200) throw new HttpError(400, "Rate source is too long (200 characters at most)");
  if (method === "RATE") {
    return { originalAmount, method, usdRate: decimal(body["usdRate"], "Rate", 18, 10), usdCredit: null, rateSource };
  }
  // Wallet balances are numeric(18,8): at most 10 digits before the point.
  return { originalAmount, method, usdRate: null, usdCredit: decimal(body["usdCredit"], "USD credit", 10, 2), rateSource };
}

// The USD credit, worked out by Postgres so preview and approval use the same
// arithmetic: amount x rate, rounded half away from zero to cents.
export async function calculateUsdCredit(exec: Pick<Tx, "execute">, input: ConversionInput): Promise<string> {
  let credit: string;
  if (input.method === "EXACT_USD") {
    const { rows } = await exec.execute(sql`select round(${input.usdCredit}::numeric, 2)::text as credit`);
    credit = (rows[0] as { credit: string }).credit;
  } else {
    const { rows } = await exec.execute(
      sql`select round(${input.originalAmount}::numeric(38,18) * ${input.usdRate}::numeric(28,10), 2)::text as credit`,
    );
    credit = (rows[0] as { credit: string }).credit;
  }
  if (!/^\d+\.\d{2}$/.test(credit) || credit === "0.00") {
    throw new HttpError(400, "This conversion rounds to $0.00. Check the amount and the rate.");
  }
  if (credit.split(".")[0]!.length > 10) throw new HttpError(400, "USD credit is too large");
  return credit;
}

// The user's USD wallet, created if it does not exist yet, and locked.
export async function getUsdWallet(tx: Tx, userId: string) {
  await tx
    .insert(walletsTable)
    .values({ id: generateId("wal"), userId, currency: "USD", balance: "0", lockedBalance: "0" })
    .onConflictDoNothing();
  const [wallet] = await tx
    .select()
    .from(walletsTable)
    .where(and(eq(walletsTable.userId, userId), eq(walletsTable.currency, "USD")))
    .for("update");
  if (!wallet) throw new HttpError(500, "USD wallet missing");
  return wallet;
}
