// HiveSave money movements. Every function here runs inside a database
// transaction and takes row locks in one order: savings plan first, then the
// USD wallet. Nothing that only locks wallets ever locks a plan, so the two
// can never wait on each other in a circle.
import { db, savingsPlansTable, savingsEntriesTable, savingsSettingsTable, type SavingsPlan, type SavingsSettings } from "@workspace/db";
import { and, eq, lt, lte, notInArray, sql, type SQL } from "drizzle-orm";
import { HttpError, creditWallet, debitWallet, writeLedger, type Tx } from "./money";
import { getUsdWallet, formatUsd } from "./usd";
import { generateId } from "./id";
import { logger } from "./logger";

type Exec = Pick<Tx, "execute" | "select" | "insert" | "update">;
export type Frequency = "DAILY" | "WEEKLY" | "MONTHLY";

// ---- settings --------------------------------------------------------------

export async function getSavingsSettings(exec: Exec = db): Promise<SavingsSettings> {
  // Read first; create the default row only the first time (one trip, no write, on every later call).
  const [row] = await exec.select().from(savingsSettingsTable).where(eq(savingsSettingsTable.id, "default"));
  if (row) return row;
  await exec.insert(savingsSettingsTable).values({ id: "default" }).onConflictDoNothing();
  const [created] = await exec.select().from(savingsSettingsTable).where(eq(savingsSettingsTable.id, "default"));
  return created!;
}

// ---- input checking --------------------------------------------------------

// A positive USD amount with at most 2 decimals, never parsed as a float.
export function parseUsd(raw: unknown, field: string, { min = "1" }: { min?: string } = {}): string {
  const value = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(value)) throw new HttpError(400, `${field} must be an amount like 25 or 25.50`);
  if (cents(value) < cents(min)) throw new HttpError(400, `${field} must be at least ${formatUsd(min)}`);
  return value;
}
function cents(value: string): bigint {
  const [w, f = ""] = value.split(".");
  return BigInt(w!) * 100n + BigInt((f + "00").slice(0, 2));
}

export function parseFrequency(raw: unknown): Frequency {
  if (raw === "DAILY" || raw === "WEEKLY" || raw === "MONTHLY") return raw;
  throw new HttpError(400, "Frequency must be DAILY, WEEKLY or MONTHLY");
}

// The next automatic saving after `from`. Monthly keeps the day of the month
// where it can (31 Jan -> 28 Feb).
export function nextRun(from: Date, frequency: Frequency): Date {
  if (frequency === "DAILY") return new Date(from.getTime() + 86_400_000);
  if (frequency === "WEEKLY") return new Date(from.getTime() + 7 * 86_400_000);
  const y = from.getUTCFullYear();
  const m = from.getUTCMonth() + 1;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(from.getUTCDate(), lastDay), from.getUTCHours(), from.getUTCMinutes(), from.getUTCSeconds()));
}

const todayUtc = () => new Date().toISOString().slice(0, 10);

// ---- locking ---------------------------------------------------------------

export async function lockPlan(tx: Tx, planId: string, userId?: string): Promise<SavingsPlan> {
  const [plan] = await tx
    .select()
    .from(savingsPlansTable)
    .where(userId ? and(eq(savingsPlansTable.id, planId), eq(savingsPlansTable.userId, userId)) : eq(savingsPlansTable.id, planId))
    .for("update");
  if (!plan) throw new HttpError(404, "Savings plan not found");
  return plan;
}

async function changePlanBalance(tx: Tx, planId: string, delta: string, interest = false) {
  const [row] = await tx
    .update(savingsPlansTable)
    .set({
      balance: sql`${savingsPlansTable.balance} + ${delta}::numeric(18,8)`,
      ...(interest ? { interestEarned: sql`${savingsPlansTable.interestEarned} + ${delta}::numeric(18,8)` } : {}),
    })
    .where(and(eq(savingsPlansTable.id, planId), sql`${savingsPlansTable.balance} + ${delta}::numeric(18,8) >= 0`))
    .returning({ balance: savingsPlansTable.balance });
  if (!row) throw new HttpError(409, "Not enough in this savings plan");
  return row.balance;
}

async function entry(tx: Tx, plan: SavingsPlan, type: string, amount: string, balanceAfter: string, transactionId: string | null, note: string | null) {
  await tx.insert(savingsEntriesTable).values({
    id: generateId("sve"), planId: plan.id, userId: plan.userId, type, amount, balanceAfter, transactionId, note,
  });
}

// ---- money movements (plan must already be locked) -------------------------

// Main balance -> plan. Returns false, changing nothing, if the main balance is too small.
export async function depositToPlan(tx: Tx, plan: SavingsPlan, amount: string, auto = false): Promise<boolean> {
  const wallet = await getUsdWallet(tx, plan.userId);
  const debit = await debitWallet(tx, wallet.id, amount);
  if (!debit) return false;
  const txId = await writeLedger(tx, {
    userId: plan.userId, walletId: wallet.id, type: "SAVINGS_DEPOSIT", amount, currency: "USD",
    balanceBefore: debit.balanceBefore, balanceAfter: debit.balanceAfter,
    description: `${auto ? "Auto-save" : "Saved"} to ${plan.name}`,
    metadata: { savingsPlanId: plan.id, auto },
  });
  const after = await changePlanBalance(tx, plan.id, amount);
  await entry(tx, plan, auto ? "AUTO_DEPOSIT" : "DEPOSIT", amount, after, txId, null);
  return true;
}

// Plan -> main balance.
export async function withdrawFromPlan(tx: Tx, plan: SavingsPlan, amount: string, note: string) {
  const after = await changePlanBalance(tx, plan.id, `-${amount}`);
  const wallet = await getUsdWallet(tx, plan.userId);
  const credit = await creditWallet(tx, wallet.id, amount);
  const txId = await writeLedger(tx, {
    userId: plan.userId, walletId: wallet.id, type: "SAVINGS_WITHDRAWAL", amount, currency: "USD",
    balanceBefore: credit.balanceBefore, balanceAfter: credit.balanceAfter,
    description: `${note} · ${plan.name}`,
    metadata: { savingsPlanId: plan.id },
  });
  await entry(tx, plan, "WITHDRAWAL", amount, after, txId, note);
  return after;
}

// What breaking a lock now would cost: penalty_pct of the balance, to the cent.
export async function breakQuote(exec: Pick<Tx, "execute">, plan: SavingsPlan) {
  const { rows } = await exec.execute(sql`
    select least(round(${plan.balance}::numeric * ${plan.penaltyPct ?? "0"}::numeric / 100, 2), ${plan.balance}::numeric)::text as penalty`);
  const penalty = (rows[0] as { penalty: string }).penalty;
  const { rows: r2 } = await exec.execute(sql`select (${plan.balance}::numeric - ${penalty}::numeric)::text as payout`);
  return { penalty, payout: (r2[0] as { payout: string }).payout };
}

export async function breakLock(tx: Tx, plan: SavingsPlan) {
  const { penalty, payout } = await breakQuote(tx, plan);
  if (Number(penalty) > 0) {
    const after = await changePlanBalance(tx, plan.id, `-${penalty}`);
    await entry(tx, plan, "PENALTY", penalty, after, null, `Early break: ${plan.penaltyPct}% kept`);
  }
  if (Number(payout) > 0) await withdrawFromPlan(tx, plan, payout, "Lock broken early");
  await tx.update(savingsPlansTable)
    .set({ status: "BROKEN", autosaveActive: false, endedAt: new Date() })
    .where(eq(savingsPlansTable.id, plan.id));
  return { penalty, payout };
}

// Interest from the day after last_accrued_on up to `upTo` (a UTC date),
// at the plan's yearly rate, simple per day, to 8 decimals.
export async function accrueInterest(tx: Tx, plan: SavingsPlan, settings: SavingsSettings, upTo: string) {
  if (upTo <= plan.lastAccruedOn) return "0";
  const rate = plan.kind === "LOCK" ? (plan.lockedApr ?? "0") : settings.flexibleApr;
  const { rows } = await tx.execute(sql`
    select round(${plan.balance}::numeric * ${rate}::numeric / 100 * (${upTo}::date - ${plan.lastAccruedOn}::date) / 365, 8)::text as interest`);
  const interest = (rows[0] as { interest: string }).interest;
  if (Number(interest) > 0) {
    const after = await changePlanBalance(tx, plan.id, interest, true);
    await entry(tx, plan, "INTEREST", interest, after, null, `${rate}% a year`);
  }
  await tx.update(savingsPlansTable).set({ lastAccruedOn: upTo }).where(eq(savingsPlansTable.id, plan.id));
  return interest;
}

// ---- scheduled work --------------------------------------------------------

async function eachPlan(where: SQL | undefined, work: (tx: Tx, plan: SavingsPlan) => Promise<boolean>) {
  let done = 0;
  // A plan that fails is logged and left for the next run, without stopping the others.
  const failed: string[] = [];
  // One plan per transaction; SKIP LOCKED lets several API instances share the work.
  for (let i = 0; i < 5000; i++) {
    let planId: string | null = null;
    try {
      const changed = await db.transaction(async (tx) => {
        const [plan] = await tx.select().from(savingsPlansTable)
          .where(failed.length ? and(where, notInArray(savingsPlansTable.id, failed)) : where)
          .limit(1).for("update", { skipLocked: true });
        if (!plan) return null;
        planId = plan.id;
        return work(tx, plan);
      });
      if (changed === null) break;
      if (changed) done++;
    } catch (err) {
      if (!planId) throw err;
      logger.error({ err, planId }, "Savings job failed for a plan");
      failed.push(planId);
    }
  }
  return done;
}

export async function runSavingsJobs() {
  const settings = await getSavingsSettings();
  const today = todayUtc();
  const now = new Date();

  // 1. Locks that reached their end date: interest up to that day, then paid out.
  const matured = await eachPlan(
    and(eq(savingsPlansTable.status, "ACTIVE"), eq(savingsPlansTable.kind, "LOCK"), lte(savingsPlansTable.maturesAt, now)),
    async (tx, plan) => {
      const endDay = plan.maturesAt!.toISOString().slice(0, 10);
      await accrueInterest(tx, plan, settings, endDay);
      const [fresh] = await tx.select().from(savingsPlansTable).where(eq(savingsPlansTable.id, plan.id));
      if (Number(fresh!.balance) > 0) await withdrawFromPlan(tx, fresh!, fresh!.balance, "Lock matured");
      await tx.update(savingsPlansTable)
        .set({ status: "MATURED", autosaveActive: false, endedAt: new Date() })
        .where(eq(savingsPlansTable.id, plan.id));
      return true;
    },
  );

  // 2. Daily interest on every active plan not yet counted for today.
  const accrued = await eachPlan(
    and(eq(savingsPlansTable.status, "ACTIVE"), lt(savingsPlansTable.lastAccruedOn, today)),
    async (tx, plan) => {
      const endDay = plan.kind === "LOCK" ? plan.maturesAt!.toISOString().slice(0, 10) : today;
      await accrueInterest(tx, plan, settings, endDay < today ? endDay : today);
      // Mark today as counted even for a lock past its end, so it isn't picked again.
      await tx.update(savingsPlansTable).set({ lastAccruedOn: today }).where(eq(savingsPlansTable.id, plan.id));
      return true;
    },
  );

  // 3. Automatic savings that are due. One deduction per plan per run: if the
  // server was down for days, the user is not charged for every missed day.
  const autosaved = await eachPlan(
    and(eq(savingsPlansTable.status, "ACTIVE"), eq(savingsPlansTable.autosaveActive, true), lte(savingsPlansTable.autosaveNextAt, now)),
    async (tx, plan) => {
      const reachedTarget = plan.targetAmount != null && Number(plan.balance) >= Number(plan.targetAmount);
      const lockOver = plan.kind === "LOCK" && plan.maturesAt! <= now;
      let saved = false;
      if (!reachedTarget && !lockOver) {
        saved = await depositToPlan(tx, plan, plan.autosaveAmount!, true);
        if (!saved) await entry(tx, plan, "AUTO_SKIPPED", "0", plan.balance, null, `Main balance below ${formatUsd(plan.autosaveAmount!)}`);
      }
      let next = nextRun(plan.autosaveNextAt!, plan.autosaveFrequency as Frequency);
      while (next <= now) next = nextRun(next, plan.autosaveFrequency as Frequency);
      const ended = reachedTarget || lockOver
        || (plan.autosaveEndsAt != null && next > plan.autosaveEndsAt)
        || (plan.kind === "LOCK" && next >= plan.maturesAt!);
      await tx.update(savingsPlansTable)
        .set({ autosaveNextAt: next, autosaveActive: !ended })
        .where(eq(savingsPlansTable.id, plan.id));
      return saved;
    },
  );

  return { matured, accrued, autosaved };
}

export function startSavingsScheduler() {
  if (process.env["SAVINGS_SCHEDULER"] === "off") return;
  const run = () =>
    runSavingsJobs()
      .then((r) => { if (r.matured || r.autosaved) logger.info(r, "Savings jobs ran"); })
      .catch((err) => logger.error({ err }, "Savings jobs failed"));
  setTimeout(run, 30_000);
  setInterval(run, 5 * 60_000);
}
