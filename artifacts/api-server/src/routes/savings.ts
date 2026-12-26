// HiveSave for users.
//   GET   /api/savings                 settings the user sees, their plans, totals
//   POST  /api/savings                 create a plan (optional first deposit and auto-save)
//   GET   /api/savings/:id             one plan with its history
//   POST  /api/savings/:id/deposit     main balance -> plan
//   POST  /api/savings/:id/withdraw    plan -> main balance (Flex only)
//   POST  /api/savings/:id/break       end a Lock early, penalty kept
//   POST  /api/savings/:id/close       Flex: everything back to main balance, plan closed
//   PUT   /api/savings/:id/autosave    set or stop automatic saving
// Taking money out is never blocked by the enabled switch or USD mode.
import { Router } from "express";
import { db, savingsPlansTable, savingsEntriesTable, type SavingsPlan, type SavingsSettings } from "@workspace/db";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { HttpError } from "../lib/money";
import { usdAccountingOn, formatUsd } from "../lib/usd";
import { generateId } from "../lib/id";
import {
  getSavingsSettings, parseUsd, parseFrequency, nextRun, lockPlan,
  depositToPlan, withdrawFromPlan, breakLock, breakQuote, type Frequency,
} from "../lib/savings";

const router = Router();
router.use(requireAuth);

const trim8 = (v: string) => (v.includes(".") ? v.replace(/0+$/, "").replace(/\.$/, "") : v);

export function publicSettings(s: SavingsSettings) {
  return {
    enabled: s.enabled && usdAccountingOn(),
    flexibleApr: trim8(s.flexibleApr),
    lockedApr: trim8(s.lockedApr),
    earlyBreakPenaltyPct: trim8(s.earlyBreakPenaltyPct),
    minLockDays: s.minLockDays,
    maxLockDays: s.maxLockDays,
  };
}

async function mapPlan(plan: SavingsPlan, settings: SavingsSettings) {
  const active = plan.status === "ACTIVE";
  return {
    id: plan.id,
    name: plan.name,
    kind: plan.kind,
    status: plan.status,
    balance: plan.balance,
    interestEarned: plan.interestEarned,
    targetAmount: plan.targetAmount,
    apr: trim8(plan.kind === "LOCK" ? (plan.lockedApr ?? "0") : settings.flexibleApr),
    penaltyPct: plan.penaltyPct ? trim8(plan.penaltyPct) : null,
    maturesAt: plan.maturesAt?.toISOString() ?? null,
    breakQuote: active && plan.kind === "LOCK" ? await breakQuote(db, plan) : null,
    autosave: {
      active: plan.autosaveActive,
      amount: plan.autosaveAmount,
      frequency: plan.autosaveFrequency,
      nextAt: plan.autosaveActive ? plan.autosaveNextAt?.toISOString() ?? null : null,
      endsAt: plan.autosaveEndsAt?.toISOString() ?? null,
    },
    endedAt: plan.endedAt?.toISOString() ?? null,
    createdAt: plan.createdAt.toISOString(),
  };
}

function guardOpen(settings: SavingsSettings) {
  if (!usdAccountingOn()) throw new HttpError(409, "HiveSave opens once your account has moved to USD");
  if (!settings.enabled) throw new HttpError(409, "HiveSave is not open yet");
}

function requireActive(plan: SavingsPlan) {
  if (plan.status !== "ACTIVE") throw new HttpError(409, "This plan has ended");
}

// Auto-save settings from a request body. Returns null when not asked for.
function parseAutosave(raw: unknown, plan: { kind: string; maturesAt: Date | null }, firstRunNow: boolean) {
  if (raw == null || raw === false) return null;
  const body = raw as Record<string, unknown>;
  const amount = parseUsd(body["amount"], "Auto-save amount");
  const frequency = parseFrequency(body["frequency"]);
  let endsAt: Date | null = null;
  if (body["endsAt"] != null && body["endsAt"] !== "") {
    endsAt = new Date(String(body["endsAt"]));
    if (Number.isNaN(endsAt.getTime()) || endsAt <= new Date()) throw new HttpError(400, "Auto-save end date must be in the future");
  }
  if (plan.kind === "LOCK" && plan.maturesAt && (!endsAt || endsAt > plan.maturesAt)) endsAt = plan.maturesAt;
  const now = new Date();
  return { amount, frequency, endsAt, nextAt: firstRunNow ? now : nextRun(now, frequency) };
}

router.get("/", async (req, res) => {
  const [settings, plans, { rows }] = await Promise.all([
    getSavingsSettings(),
    db.select().from(savingsPlansTable)
      .where(eq(savingsPlansTable.userId, req.user!.userId))
      .orderBy(desc(savingsPlansTable.createdAt)),
    db.execute(sql`
      select coalesce(sum(balance), 0)::text as balance, coalesce(sum(interest_earned), 0)::text as interest
      from savings_plans where user_id = ${req.user!.userId} and status = 'ACTIVE'`),
  ]);
  const mapped = await Promise.all(plans.map((p) => mapPlan(p, settings)));
  const activePlans = plans.filter((p) => p.status === "ACTIVE");
  const totals = rows[0] as { balance: string; interest: string };
  res.json({
    settings: publicSettings(settings),
    usdAccounting: usdAccountingOn(),
    plans: mapped,
    totals: { balance: totals.balance, interestEarned: totals.interest, activePlans: activePlans.length },
  });
});

router.post("/", async (req, res) => {
  const body = req.body ?? {};
  const userId = req.user!.userId;
  const result = await db.transaction(async (tx) => {
    const settings = await getSavingsSettings(tx);
    guardOpen(settings);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 60) throw new HttpError(400, "Give the plan a name (60 characters at most)");
    const kind = body.kind;
    if (kind !== "FLEX" && kind !== "LOCK") throw new HttpError(400, "kind must be FLEX or LOCK");
    const targetAmount = body.targetAmount == null || body.targetAmount === "" ? null : parseUsd(body.targetAmount, "Target");

    let maturesAt: Date | null = null;
    if (kind === "LOCK") {
      const days = Number(body.lockDays);
      if (!Number.isInteger(days) || days < settings.minLockDays || days > settings.maxLockDays) {
        throw new HttpError(400, `Lock for ${settings.minLockDays} to ${settings.maxLockDays} days`);
      }
      maturesAt = new Date(Date.now() + days * 86_400_000);
    }

    const { rows } = await tx.execute(sql`
      select count(*)::int as n from savings_plans where user_id = ${userId} and status = 'ACTIVE'`);
    if ((rows[0] as { n: number }).n >= 20) throw new HttpError(409, "You can have up to 20 active plans");

    const initial = body.initialDeposit == null || body.initialDeposit === "" ? null : parseUsd(body.initialDeposit, "First deposit");
    const autosave = parseAutosave(body.autosave, { kind, maturesAt }, !initial);

    const id = generateId("sav");
    await tx.insert(savingsPlansTable).values({
      id, userId, name, kind, targetAmount,
      lockedApr: kind === "LOCK" ? settings.lockedApr : null,
      penaltyPct: kind === "LOCK" ? settings.earlyBreakPenaltyPct : null,
      maturesAt,
      lastAccruedOn: new Date().toISOString().slice(0, 10),
      autosaveActive: !!autosave,
      autosaveAmount: autosave?.amount ?? null,
      autosaveFrequency: autosave?.frequency ?? null,
      autosaveNextAt: autosave?.nextAt ?? null,
      autosaveEndsAt: autosave?.endsAt ?? null,
    });
    const plan = await lockPlan(tx, id);
    if (initial && !(await depositToPlan(tx, plan, initial))) {
      throw new HttpError(409, `Your main balance is below ${formatUsd(initial)}`);
    }
    return id;
  });
  const settings = await getSavingsSettings();
  const [plan] = await db.select().from(savingsPlansTable).where(eq(savingsPlansTable.id, result));
  res.status(201).json(await mapPlan(plan!, settings));
});

router.get("/:id", async (req, res) => {
  const settings = await getSavingsSettings();
  const [plan] = await db.select().from(savingsPlansTable)
    .where(and(eq(savingsPlansTable.id, req.params.id), eq(savingsPlansTable.userId, req.user!.userId)));
  if (!plan) {
    res.status(404).json({ error: "Savings plan not found" });
    return;
  }
  const entries = await db.select({
    id: savingsEntriesTable.id, type: savingsEntriesTable.type, amount: savingsEntriesTable.amount,
    balanceAfter: savingsEntriesTable.balanceAfter, note: savingsEntriesTable.note, createdAt: savingsEntriesTable.createdAt,
  }).from(savingsEntriesTable)
    .where(and(eq(savingsEntriesTable.planId, plan.id), inArray(savingsEntriesTable.type, ["DEPOSIT", "AUTO_DEPOSIT", "AUTO_SKIPPED", "INTEREST", "WITHDRAWAL", "PENALTY"])))
    .orderBy(desc(savingsEntriesTable.createdAt))
    .limit(60);
  res.json({ ...(await mapPlan(plan, settings)), entries: entries.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })) });
});

// Runs `work` on the user's locked plan, then answers with the updated plan.
async function withPlan(req: import("express").Request, res: import("express").Response, work: (tx: import("../lib/money").Tx, plan: SavingsPlan, settings: SavingsSettings) => Promise<void>) {
  await db.transaction(async (tx) => {
    const plan = await lockPlan(tx, req.params.id as string, req.user!.userId);
    const settings = await getSavingsSettings(tx);
    await work(tx, plan, settings);
  });
  const settings = await getSavingsSettings();
  const [plan] = await db.select().from(savingsPlansTable).where(eq(savingsPlansTable.id, req.params.id as string));
  res.json(await mapPlan(plan!, settings));
}

router.post("/:id/deposit", (req, res) =>
  withPlan(req, res, async (tx, plan, settings) => {
    guardOpen(settings);
    requireActive(plan);
    if (plan.kind === "LOCK" && plan.maturesAt! <= new Date()) throw new HttpError(409, "This lock has reached its end date");
    const amount = parseUsd(req.body?.amount, "Amount");
    if (!(await depositToPlan(tx, plan, amount))) throw new HttpError(409, `Your main balance is below ${formatUsd(amount)}`);
  }));

router.post("/:id/withdraw", (req, res) =>
  withPlan(req, res, async (tx, plan) => {
    requireActive(plan);
    if (plan.kind !== "FLEX") throw new HttpError(409, "Money in a Lock comes out at its end date, or by breaking the lock");
    const amount = parseUsd(req.body?.amount, "Amount", { min: "0.01" });
    if (Number(amount) > Number(plan.balance)) throw new HttpError(409, "That is more than this plan holds");
    await withdrawFromPlan(tx, plan, amount, "Withdrawn");
  }));

router.post("/:id/break", (req, res) =>
  withPlan(req, res, async (tx, plan) => {
    requireActive(plan);
    if (plan.kind !== "LOCK") throw new HttpError(409, "Only a Lock can be broken");
    // The user confirms the penalty they were shown; if it changed, they see the new one first.
    const quote = await breakQuote(tx, plan);
    if (req.body?.expectedPenalty != null && String(req.body.expectedPenalty) !== quote.penalty) {
      throw new HttpError(409, `The penalty is now ${formatUsd(quote.penalty)}. Check and confirm again.`);
    }
    await breakLock(tx, plan);
  }));

router.post("/:id/close", (req, res) =>
  withPlan(req, res, async (tx, plan) => {
    requireActive(plan);
    if (plan.kind !== "FLEX") throw new HttpError(409, "A Lock ends at its end date, or by breaking it");
    if (Number(plan.balance) > 0) await withdrawFromPlan(tx, plan, plan.balance, "Plan closed");
    await tx.update(savingsPlansTable)
      .set({ status: "CLOSED", autosaveActive: false, endedAt: new Date() })
      .where(eq(savingsPlansTable.id, plan.id));
  }));

router.put("/:id/autosave", (req, res) =>
  withPlan(req, res, async (tx, plan, settings) => {
    requireActive(plan);
    if (req.body?.active === false) {
      await tx.update(savingsPlansTable).set({ autosaveActive: false }).where(eq(savingsPlansTable.id, plan.id));
      return;
    }
    guardOpen(settings);
    const autosave = parseAutosave(req.body, plan, false)!;
    if (plan.kind === "LOCK" && autosave.nextAt >= plan.maturesAt!) throw new HttpError(409, "This lock ends before the next automatic saving");
    await tx.update(savingsPlansTable).set({
      autosaveActive: true, autosaveAmount: autosave.amount, autosaveFrequency: autosave.frequency as Frequency,
      autosaveNextAt: autosave.nextAt, autosaveEndsAt: autosave.endsAt,
    }).where(eq(savingsPlansTable.id, plan.id));
  }));

export default router;
