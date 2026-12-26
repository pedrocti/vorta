# Database migrations

`src/schema/` is the source of truth. Every schema change after the baseline
lands here as a generated SQL file that is reviewed in its pull request and
applied by hand, after a backup. Never run `drizzle-kit push` against the
production database.

## The files

| File | What it is | Run on production? |
| --- | --- | --- |
| `0000_baseline.sql` | The schema as it stood on `staging` at `ddab15f`, before migrations existed. Production was built with `drizzle-kit push` and already matches it. | **Never.** It is the starting point for diffs only. |
| `0001_add_ledger_transaction_types.sql` | Adds `REFUND`, `BILL_PAYMENT` and `CONVERSION` to `transaction_type`. Safe to run twice. | Yes, once, **before** the Phase 2a code is deployed. Applied to production on 25 Dec 2026. |
| `0002_add_deposit_conversions.sql` | Creates `deposit_conversions`, one row per deposit converted to USD at approval. Run it with `--single-transaction`; a second run fails with "already exists" and changes nothing. | Yes, once, **before** the Phase 2b deposit-conversion code is deployed. Applied to production on: _(fill in)_ |
| `0003_add_merchant_deposits.sql` | Creates `merchant_deposits`, the merchant deposit requests. Run it with `--single-transaction`; a second run fails with "already exists" and changes nothing. | Yes, once, **before** the merchant deposit code is deployed. |
| `0007_add_payment_links.sql` | Creates `payment_links`, the admin payment links clients pay through `/pay/<code>`. Run it with `--single-transaction`; a second run fails with "already exists" and changes nothing. | Yes, once, **before** the payment links code is deployed. |
| `0008_add_loan_applications.sql` | Creates `loan_applications` (personal and business loan applications). Run it with `--single-transaction`; a second run fails with "already exists" and changes nothing. | Yes, once, **before** the loans code is deployed. |
| `0009_add_email_provider.sql` | Adds `smtp_settings.provider` (SMTP or RESEND). Existing settings stay SMTP. Safe to run twice. | Yes, once, **before** the Resend code is deployed. |
| `0010_add_platform_features.sql` | New `platform_features` table: on/off switches for services (first: loans). Empty table = everything stays as it is today. Safe to run twice. | Yes, once, **before** merging. |

## Applying a migration to production

1. Take a backup first, from your own machine (your connection string never
   goes into the repo or a chat):

   ```sh
   pg_dump --format=custom --file=vorta-$(date +%Y%m%d-%H%M).dump "$DATABASE_URL"
   ```

2. Apply the file. `ALTER TYPE ... ADD VALUE` must not run inside a
   transaction block, so do not wrap it in `BEGIN`/`COMMIT`:

   ```sh
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f lib/db/migrations/0001_add_ledger_transaction_types.sql
   ```

3. Check it worked:

   ```sql
   select unnest(enum_range(null::transaction_type));
   ```

   The list must end with `REFUND`, `BILL_PAYMENT`, `CONVERSION`.

## Making a schema change

1. Edit `src/schema/`.
2. `DATABASE_URL=postgres://unused@localhost/none pnpm --filter @workspace/db run generate -- --name <what_it_does>`
   (generating reads only the schema files; it never connects).
3. Read the generated SQL. Add `IF NOT EXISTS` where Postgres allows it.
4. CI fails if the schema and the migration files disagree.
