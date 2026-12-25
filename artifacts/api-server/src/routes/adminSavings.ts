// HiveSave for admins.
//   GET  /api/admin/savings            settings, totals and recent plans
//   PUT  /api/admin/savings/settings   rates, penalty, lock limits, open/closed
//   POST /api/admin/savings/run-jobs   super admin: run interest, maturity and auto-save now
import { Router } from "express";
import { db, savingsSettingsTable, savingsPlansTable, usersTable, auditLogsTable } from "@workspace/db";
import { desc, eq, sql } from "drizzle-orm";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";
import { HttpError } from "../lib/money";
import { usdAccountingOn } from "../lib/usd";
import { generateId } from "../lib/id";
import { getSavingsSettings, runSavingsJobs } from "../lib/savings";

const router = Router();
router.use(requireAuth, requireAdmin);

function pct(raw: unknown, field: string): string {
  const value = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
  if (!/^\d{1,3}(\.\d{1,3})?$/.test(value) || Number(value) > 100) throw new HttpError(400, `${field} must be a percentage from 0 to 100, at most 3 decimals`);
  return value;
}
function days(raw: unknown, field: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 3650) throw new HttpError(400, `${field} must be a whole number of days from 1 to 3650`);
  return n;
}

router.get("/", async (_req, res) => {
  const settings = await getSavingsSettings();
  const { rows } = await db.execute(sql`
    select
      count(*) filter (where status = 'ACTIVE')::int as active_plans,
      count(*) filter (where status = 'ACTIVE' and kind = 'LOCK')::int as active_locks,
      count(distinct user_id) filter (where status = 'ACTIVE')::int as savers,
      coalesce(sum(balance) filter (where status = 'ACTIVE'), 0)::text as total_balance,
      coalesce(sum(interest_earned), 0)::text as interest_paid,
      count(*) filter (where status = 'ACTIVE' and autosave_active)::int as autosaving
    from savings_plans`);
  const { rows: pen } = await db.execute(sql`
    select coalesce(sum(amount), 0)::text as penalties from savings_entries where type = 'PENALTY'`);
  const plans = await db.select({
    id: savingsPlansTable.id, name: savingsPlansTable.name, kind: savingsPlansTable.kind, status: savingsPlansTable.status,
    balance: savingsPlansTable.balance, interestEarned: savingsPlansTable.interestEarned, maturesAt: savingsPlansTable.maturesAt,
    autosaveActive: savingsPlansTable.autosaveActive, createdAt: savingsPlansTable.createdAt, email: usersTable.email,
  }).from(savingsPlansTable)
    .innerJoin(usersTable, eq(usersTable.id, savingsPlansTable.userId))
    .orderBy(desc(savingsPlansTable.createdAt))
    .limit(100);
  const s = rows[0] as Record<string, string | number>;
  res.json({
    usdAccounting: usdAccountingOn(),
    settings: {
      enabled: settings.enabled, flexibleApr: settings.flexibleApr, lockedApr: settings.lockedApr,
      earlyBreakPenaltyPct: settings.earlyBreakPenaltyPct, minLockDays: settings.minLockDays, maxLockDays: settings.maxLockDays,
      updatedAt: settings.updatedAt.toISOString(),
    },
    stats: {
      activePlans: s["active_plans"], activeLocks: s["active_locks"], savers: s["savers"], totalBalance: s["total_balance"],
      interestPaid: s["interest_paid"], penaltiesKept: (pen[0] as { penalties: string }).penalties, autosaving: s["autosaving"],
    },
    plans: plans.map((p) => ({ ...p, maturesAt: p.maturesAt?.toISOString() ?? null, createdAt: p.createdAt.toISOString() })),
  });
});

router.put("/settings", async (req, res) => {
  const body = req.body ?? {};
  const next = {
    enabled: body.enabled === true,
    flexibleApr: pct(body.flexibleApr, "Flex rate"),
    lockedApr: pct(body.lockedApr, "Lock rate"),
    earlyBreakPenaltyPct: pct(body.earlyBreakPenaltyPct, "Early break penalty"),
    minLockDays: days(body.minLockDays, "Shortest lock"),
    maxLockDays: days(body.maxLockDays, "Longest lock"),
  };
  if (next.maxLockDays < next.minLockDays) throw new HttpError(400, "Longest lock must be at least the shortest");
  await db.transaction(async (tx) => {
    const before = await getSavingsSettings(tx);
    await tx.update(savingsSettingsTable).set({ ...next, updatedBy: req.user!.userId, updatedAt: new Date() }).where(eq(savingsSettingsTable.id, "default"));
    await tx.insert(auditLogsTable).values({
      id: generateId("aud"), adminId: req.user!.userId, action: "UPDATE_SAVINGS_SETTINGS", targetType: "savings_settings", targetId: "default",
      ipAddress: req.ip ?? "", userAgent: req.headers["user-agent"] ?? null,
      beforeState: { enabled: before.enabled, flexibleApr: before.flexibleApr, lockedApr: before.lockedApr, earlyBreakPenaltyPct: before.earlyBreakPenaltyPct, minLockDays: before.minLockDays, maxLockDays: before.maxLockDays },
      afterState: next,
    });
  });
  res.json({ ok: true });
});

router.post("/run-jobs", async (req, res) => {
  if (req.user!.role !== "SUPER_ADMIN") throw new HttpError(403, "Only a super admin can run savings jobs");
  res.json(await runSavingsJobs());
});

export default router;
