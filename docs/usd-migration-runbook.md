# USD migration runbook

Moves every user's USDT, EUR and GBP balance into their USD account, then switches
Vorta to USD-only accounting. Everything happens from **Admin → USD Migration**,
except the backup and the `USD_ACCOUNTING` variable, which are in Railway.

The run is one database transaction: it either moves every balance in the plan or
none of them. It refuses to run if any balance changed since your preview.

## Before migration day

1. **Apply `lib/db/migrations/0004_add_balance_migrations.sql`** in Railway (Postgres →
   Database → Query), the same way as 0001–0003. It only adds two new, empty tables.
2. **Merge the Phase 4 PR** into `staging`. Nothing changes for users: the new page is
   admin-only and `USD_ACCOUNTING` stays off.
3. **Dry run (read-only).** Open Admin → USD Migration, enter the rates, press
   Preview. Check the list and totals, download the CSV. Repeat as often as you like;
   preview never changes anything.

## Migration day

Pick a quiet hour. Don't approve deposits or withdrawals while you do steps 4–8.

4. **Close the open items** listed in Step 1 of the page (pending withdrawals, pending
   credits, transfers or concierge requests holding legacy money). Approve, reject or
   cancel each one, then reload the page until it says *Nothing open*.
5. **Back up the database.** Railway → Postgres service → **Backups** tab → create a
   manual backup. Wait until it shows as complete. (Manual backups are refused if the
   data is over half the volume size; grow the volume first if that happens.)
6. **Preview** with the final rates and where they come from (for example *ECB reference
   rate, 26 Dec*). USDT is prefilled at 1.0000; confirm it by filling in its source.
   Download the preview CSV and keep it.
7. **Run.** Tick the backup box, type `MIGRATE`, press *Move N balances*. Only a super
   admin can do this. When it finishes, open the run under *Past runs* and download
   its CSV.
8. **Switch on USD accounting.** Railway → API service → Variables → set
   `USD_ACCOUNTING` to `on`. Railway redeploys.
9. **Check.**
   - The page shows *USD accounting: On*.
   - *Legacy balances still to move* shows nothing, or only balances under half a
     cent. Those stay where they are and remain visible to the user.
   - Spot-check three users: dashboard balance = old balances × rate.
   - Admin overview AUM shows USD.

## If something goes wrong

- **The run shows an error:** nothing was moved. Read the message (usually *Balances
  changed since your preview* or an open item), fix it, preview again, run again.
- **Wrong rate noticed right after the run, before any new user activity:** set
  `USD_ACCOUNTING` back to off and restore the step 5 backup from the Backups tab.
  Railway stages the restored database as a copy beside the original; deploy it to
  replace the original. Anything that happened after the backup is lost, so only do
  this immediately.
- **Problem found later:** don't restore. Every moved wallet is recorded (original
  balance, rate, USD credit, both ledger rows) in `balance_migration_items`, so
  individual users can be corrected with a reviewed fix.

Users who still hold legacy money later (for example a refund that arrives in USDT)
can be moved by running the page again; each run only moves what is left.
