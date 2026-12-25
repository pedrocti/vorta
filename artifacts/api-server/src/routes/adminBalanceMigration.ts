// Admin: move legacy balances (USDT, EUR, GBP) into USD. See lib/balanceMigration.ts.
//
//   GET  /api/admin/balance-migration           what is left to move, blockers, past runs
//   POST /api/admin/balance-migration/preview   read-only: the full plan at the given rates
//   POST /api/admin/balance-migration/execute   super admin only: runs the previewed plan
//   GET  /api/admin/balance-migration/:id       one past run with every wallet it moved
import { Router } from "express";
import {
  db,
  auditLogsTable,
  balanceMigrationsTable,
  balanceMigrationItemsTable,
  usersTable,
} from "@workspace/db";
import { desc, eq, inArray, or, sql } from "drizzle-orm";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";
import { HttpError, creditWallet, debitWallet, writeLedger } from "../lib/money";
import { getUsdWallet, usdAccountingOn, formatUsd } from "../lib/usd";
import { generateId } from "../lib/id";
import { buildPlan, parseRates, parseScope, trimDecimal, LEGACY_CURRENCIES } from "../lib/balanceMigration";

const router = Router();
router.use(requireAuth, requireAdmin);

// The admin may limit a run to some users, by user id or email. Everything is
// resolved to ids here; an entry that matches no user is refused, never ignored.
async function resolveScope(raw: unknown): Promise<string[] | null> {
  const entries = parseScope(raw);
  if (!entries) return null;
  const lowered = entries.map((e) => e.trim().toLowerCase());
  const found = await db
    .select({ id: usersTable.id, email: usersTable.email })
    .from(usersTable)
    .where(or(inArray(usersTable.id, entries), inArray(sql`lower(${usersTable.email})`, lowered)));
  const missing = entries.filter((e) => !found.some((u) => u.id === e || u.email.toLowerCase() === e.trim().toLowerCase()));
  if (missing.length) throw new HttpError(400, `No user found for: ${missing.join(", ")}`);
  return [...new Set(found.map((u) => u.id))].sort();
}

function fail(res: import("express").Response, err: unknown) {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return true;
  }
  return false;
}

router.get("/", async (_req, res) => {
  // With no rates, the plan still lists every wallet, the blockers and the totals.
  const plan = await buildPlan(db, {}, null);
  const remaining = (
    await db.execute(sql`
      select currency::text as currency, count(*)::int as wallets, sum(balance)::text as balance
      from wallets where currency <> 'USD' and balance > 0
      group by currency order by currency`)
  ).rows as { currency: string; wallets: number; balance: string }[];
  const history = await db
    .select({
      id: balanceMigrationsTable.id,
      executedAt: balanceMigrationsTable.executedAt,
      walletCount: balanceMigrationsTable.walletCount,
      usdTotal: balanceMigrationsTable.usdTotal,
      rates: balanceMigrationsTable.rates,
      scopeUserIds: balanceMigrationsTable.scopeUserIds,
      note: balanceMigrationsTable.note,
      executedByEmail: usersTable.email,
    })
    .from(balanceMigrationsTable)
    .innerJoin(usersTable, eq(usersTable.id, balanceMigrationsTable.executedBy))
    .orderBy(desc(balanceMigrationsTable.executedAt))
    .limit(50);
  res.json({
    usdAccounting: usdAccountingOn(),
    remaining: remaining.map((r) => ({ ...r, balance: trimDecimal(r.balance) })),
    blockers: plan.blockers,
    warnings: plan.warnings,
    history,
  });
});

router.post("/preview", async (req, res) => {
  try {
    const rates = parseRates(req.body?.rates);
    const scope = await resolveScope(req.body?.userIds);
    const plan = await buildPlan(db, rates, scope);
    res.json(plan);
  } catch (err) {
    if (!fail(res, err)) throw err;
  }
});

router.post("/execute", async (req, res) => {
  try {
    if (req.user!.role !== "SUPER_ADMIN") throw new HttpError(403, "Only a super admin can run the balance migration");
    const body = req.body ?? {};
    if (body.confirm !== "MIGRATE") throw new HttpError(400, 'Type MIGRATE to confirm');
    if (body.backupConfirmed !== true) throw new HttpError(400, "Confirm that you have a fresh database backup");
    if (typeof body.fingerprint !== "string" || !body.fingerprint) throw new HttpError(400, "Preview first, then run the previewed plan");
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) || null : null;
    const rates = parseRates(body.rates);
    const scope = await resolveScope(body.userIds);
    const adminId = req.user!.userId;

    const result = await db.transaction(async (tx) => {
      // Same plan, now with every legacy wallet in scope locked until commit.
      const plan = await buildPlan(tx, rates, scope, true);
      if (plan.fingerprint !== body.fingerprint) {
        throw new HttpError(409, "Balances changed since your preview. Preview again and check the new figures.");
      }
      if (plan.blockers.length) throw new HttpError(409, `Close the ${plan.blockers.length} open item(s) listed first`);
      if (plan.missingRates.length) throw new HttpError(400, `Enter a rate for ${plan.missingRates.join(", ")}`);
      if (!plan.rows.length) throw new HttpError(409, "Nothing to migrate");

      const migrationId = generateId("bmig");
      await tx.insert(balanceMigrationsTable).values({
        id: migrationId,
        rates: Object.fromEntries(LEGACY_CURRENCIES.filter((c) => rates[c]).map((c) => [c, rates[c]])),
        scopeUserIds: scope,
        fingerprint: plan.fingerprint,
        walletCount: plan.rows.length,
        usdTotal: plan.usdTotal,
        executedBy: adminId,
        note,
      });

      for (const row of plan.rows) {
        const usdWallet = await getUsdWallet(tx, row.userId);
        // Empty the legacy wallet completely; the row is locked, so this is the full balance.
        const debit = await debitWallet(tx, row.sourceWalletId, row.balance);
        if (!debit || debit.balanceAfter !== "0.00000000") {
          throw new HttpError(409, `Wallet ${row.sourceWalletId} changed during the run. Nothing was moved.`);
        }
        const metadata = { balanceMigrationId: migrationId, usdRate: row.rate, rateSource: row.rateSource, fromCurrency: row.currency, fromAmount: row.balance, usdCredit: row.usdCredit };
        const debitId = await writeLedger(tx, {
          userId: row.userId, walletId: row.sourceWalletId, type: "CONVERSION", amount: row.balance, currency: row.currency,
          balanceBefore: debit.balanceBefore, balanceAfter: debit.balanceAfter,
          description: `Converted ${row.balance} ${row.currency} to ${formatUsd(row.usdCredit)} at ${row.rate}`,
          metadata: { ...metadata, direction: "OUT" },
        });
        const credit = await creditWallet(tx, usdWallet.id, row.usdCredit);
        const creditId = await writeLedger(tx, {
          userId: row.userId, walletId: usdWallet.id, type: "CONVERSION", amount: row.usdCredit, currency: "USD",
          balanceBefore: credit.balanceBefore, balanceAfter: credit.balanceAfter,
          description: `Converted from ${row.balance} ${row.currency} at ${row.rate}`,
          metadata: { ...metadata, direction: "IN" },
        });
        await tx.insert(balanceMigrationItemsTable).values({
          id: generateId("bmi"), migrationId, userId: row.userId, sourceWalletId: row.sourceWalletId, usdWalletId: usdWallet.id,
          currency: row.currency, originalBalance: row.balance, usdRate: row.rate, rateSource: row.rateSource, usdCredit: row.usdCredit,
          debitTransactionId: debitId, creditTransactionId: creditId,
        });
      }

      await tx.insert(auditLogsTable).values({
        id: generateId("aud"), adminId, action: "USD_BALANCE_MIGRATION", targetType: "balance_migration", targetId: migrationId,
        ipAddress: req.ip ?? "", userAgent: req.headers["user-agent"] ?? null, beforeState: null,
        afterState: { walletCount: plan.rows.length, usdTotal: plan.usdTotal, totals: plan.totals, scope, fingerprint: plan.fingerprint, dustLeft: plan.dust.length },
      });
      return { migrationId, walletCount: plan.rows.length, usdTotal: plan.usdTotal, totals: plan.totals, dust: plan.dust };
    });
    res.json(result);
  } catch (err) {
    if (!fail(res, err)) throw err;
  }
});

router.get("/:id", async (req, res) => {
  const [migration] = await db.select().from(balanceMigrationsTable).where(eq(balanceMigrationsTable.id, req.params.id)).limit(1);
  if (!migration) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const items = await db
    .select({
      id: balanceMigrationItemsTable.id,
      userId: balanceMigrationItemsTable.userId,
      email: usersTable.email,
      currency: balanceMigrationItemsTable.currency,
      originalBalance: balanceMigrationItemsTable.originalBalance,
      usdRate: balanceMigrationItemsTable.usdRate,
      rateSource: balanceMigrationItemsTable.rateSource,
      usdCredit: balanceMigrationItemsTable.usdCredit,
      debitTransactionId: balanceMigrationItemsTable.debitTransactionId,
      creditTransactionId: balanceMigrationItemsTable.creditTransactionId,
    })
    .from(balanceMigrationItemsTable)
    .innerJoin(usersTable, eq(usersTable.id, balanceMigrationItemsTable.userId))
    .where(eq(balanceMigrationItemsTable.migrationId, migration.id))
    .orderBy(usersTable.email);
  res.json({ ...migration, items: items.map((i) => ({ ...i, originalBalance: trimDecimal(i.originalBalance), usdRate: trimDecimal(i.usdRate) })) });
});

export default router;
