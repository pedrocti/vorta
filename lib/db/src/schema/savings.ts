import { pgTable, text, timestamp, numeric, integer, boolean, date, index, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";
import { transactionsTable } from "./transactions";

// HiveSave. Money in a plan has left the user's USD wallet (a SAVINGS_DEPOSIT
// ledger row) and comes back with a SAVINGS_WITHDRAWAL row. Inside the plan,
// every change is a savings_entries row, so balance = sum of entries.

// One row ("default"), edited by admins. Rates are yearly percentages.
export const savingsSettingsTable = pgTable(
  "savings_settings",
  {
    id: text("id").primaryKey(),
    enabled: boolean("enabled").notNull().default(false),
    flexibleApr: numeric("flexible_apr", { precision: 6, scale: 3 }).notNull().default("0"),
    lockedApr: numeric("locked_apr", { precision: 6, scale: 3 }).notNull().default("0"),
    earlyBreakPenaltyPct: numeric("early_break_penalty_pct", { precision: 6, scale: 3 }).notNull().default("0"),
    minLockDays: integer("min_lock_days").notNull().default(30),
    maxLockDays: integer("max_lock_days").notNull().default(365),
    updatedBy: text("updated_by").references(() => usersTable.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("savings_settings_rates_check", sql`${table.flexibleApr} >= 0 and ${table.lockedApr} >= 0 and ${table.flexibleApr} <= 100 and ${table.lockedApr} <= 100`),
    check("savings_settings_penalty_check", sql`${table.earlyBreakPenaltyPct} >= 0 and ${table.earlyBreakPenaltyPct} <= 100`),
    check("savings_settings_lock_days_check", sql`${table.minLockDays} >= 1 and ${table.maxLockDays} >= ${table.minLockDays} and ${table.maxLockDays} <= 3650`),
  ],
);

//   kind    FLEX  withdraw any time, earns the current flexible rate
//           LOCK  fixed end date and rate; breaking early keeps penalty_pct
//   status  ACTIVE, MATURED (lock paid out at its end date), BROKEN (lock ended
//           early), CLOSED (flex closed by the user)
export const savingsPlansTable = pgTable(
  "savings_plans",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    kind: text("kind").notNull(),
    status: text("status").notNull().default("ACTIVE"),
    balance: numeric("balance", { precision: 18, scale: 8 }).notNull().default("0"),
    interestEarned: numeric("interest_earned", { precision: 18, scale: 8 }).notNull().default("0"),
    targetAmount: numeric("target_amount", { precision: 18, scale: 2 }),
    // LOCK only: fixed when the plan is created, whatever the admin changes later.
    lockedApr: numeric("locked_apr", { precision: 6, scale: 3 }),
    penaltyPct: numeric("penalty_pct", { precision: 6, scale: 3 }),
    maturesAt: timestamp("matures_at", { withTimezone: true }),
    // Interest is added once per UTC day; this is the last day already counted.
    lastAccruedOn: date("last_accrued_on").notNull(),
    // Automatic saving from the main balance.
    autosaveActive: boolean("autosave_active").notNull().default(false),
    autosaveAmount: numeric("autosave_amount", { precision: 18, scale: 2 }),
    autosaveFrequency: text("autosave_frequency"),
    autosaveNextAt: timestamp("autosave_next_at", { withTimezone: true }),
    autosaveEndsAt: timestamp("autosave_ends_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [
    index("savings_plans_user_id_idx").on(table.userId),
    index("savings_plans_status_idx").on(table.status),
    index("savings_plans_autosave_idx").on(table.autosaveActive, table.autosaveNextAt),
    check("savings_plans_kind_check", sql`${table.kind} in ('FLEX', 'LOCK')`),
    check("savings_plans_status_check", sql`${table.status} in ('ACTIVE', 'MATURED', 'BROKEN', 'CLOSED')`),
    check("savings_plans_balance_check", sql`${table.balance} >= 0`),
    check("savings_plans_lock_check", sql`${table.kind} = 'FLEX' or (${table.lockedApr} is not null and ${table.penaltyPct} is not null and ${table.maturesAt} is not null)`),
    check("savings_plans_target_check", sql`${table.targetAmount} is null or ${table.targetAmount} > 0`),
    check(
      "savings_plans_autosave_check",
      sql`${table.autosaveActive} = false or (${table.autosaveAmount} > 0 and ${table.autosaveFrequency} in ('DAILY', 'WEEKLY', 'MONTHLY') and ${table.autosaveNextAt} is not null)`,
    ),
  ],
);

//   DEPOSIT, AUTO_DEPOSIT    from the main balance into the plan
//   AUTO_SKIPPED             an automatic saving the main balance couldn't cover (amount 0)
//   INTEREST                 added by the daily run
//   WITHDRAWAL               from the plan back to the main balance
//   PENALTY                  kept when a lock is broken early
export const savingsEntriesTable = pgTable(
  "savings_entries",
  {
    id: text("id").primaryKey(),
    planId: text("plan_id").notNull().references(() => savingsPlansTable.id, { onDelete: "restrict" }),
    userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "restrict" }),
    type: text("type").notNull(),
    amount: numeric("amount", { precision: 18, scale: 8 }).notNull(),
    balanceAfter: numeric("balance_after", { precision: 18, scale: 8 }).notNull(),
    transactionId: text("transaction_id").references(() => transactionsTable.id, { onDelete: "restrict" }),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("savings_entries_plan_id_idx").on(table.planId, table.createdAt),
    check("savings_entries_type_check", sql`${table.type} in ('DEPOSIT', 'AUTO_DEPOSIT', 'AUTO_SKIPPED', 'INTEREST', 'WITHDRAWAL', 'PENALTY')`),
    check("savings_entries_amount_check", sql`${table.amount} >= 0`),
  ],
);

export type SavingsSettings = typeof savingsSettingsTable.$inferSelect;
export type SavingsPlan = typeof savingsPlansTable.$inferSelect;
export type SavingsEntry = typeof savingsEntriesTable.$inferSelect;
