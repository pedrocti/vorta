// Balance migration tests: legacy USDT/EUR/GBP balances moved into USD.
// The API runs with USD_ACCOUNTING off, as it will on migration day, against a
// throwaway local Postgres. Every run is limited (userIds) to the users the test
// created, so other test files' data never affects these results.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

const DATABASE_URL = process.env.TEST_DATABASE_URL;
if (!DATABASE_URL) throw new Error("Set TEST_DATABASE_URL to a throwaway local database");
const target = new URL(DATABASE_URL);
if (!["localhost", "127.0.0.1"].includes(target.hostname) || target.searchParams.has("host")) {
  throw new Error("TEST_DATABASE_URL must point at localhost");
}

const require = createRequire(new URL("../../../lib/db/package.json", import.meta.url));
const pg = require("pg");
const jwt = createRequire(import.meta.url)("jsonwebtoken");

const SECRET = "test-only-secret";
const PORT = 8934;
const BASE = `http://127.0.0.1:${PORT}/api`;
const pool = new pg.Pool({ connectionString: DATABASE_URL });
let server;

const id = () => randomUUID();
const sql = async (text, params) => (await pool.query(text, params)).rows;
const one = async (text, params) => (await sql(text, params))[0];

before(async () => {
  server = spawn("node", [fileURLToPath(new URL("../dist/index.mjs", import.meta.url))], {
    env: { PATH: process.env.PATH, DATABASE_URL, JWT_SECRET: SECRET, PORT: String(PORT), LOG_LEVEL: "silent", SAVINGS_SCHEDULER: "off" },
    stdio: ["ignore", "ignore", "inherit"],
  });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${BASE}/healthz`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("API did not start");
});

after(async () => {
  server?.kill();
  await pool.end();
});

async function makeUser(role = "USER", wallets = {}) {
  const userId = id();
  const email = `${userId}@test.local`;
  await sql(
    `insert into users (id,email,first_name,last_name,username,password_hash,role,kyc_status)
     values ($1,$2,'Test','User',$1,'x',$3,'APPROVED')`,
    [userId, email, role],
  );
  const ids = {};
  for (const [currency, value] of Object.entries(wallets)) {
    const [balance, locked = "0"] = String(value).split("/");
    ids[currency] = id();
    await sql(`insert into wallets (id,user_id,currency,balance,locked_balance) values ($1,$2,$3,$4,$5)`, [ids[currency], userId, currency, balance, locked]);
  }
  return { id: userId, email, wallets: ids, token: jwt.sign({ userId, role, email }, SECRET) };
}

async function post(user, path, body) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${user.token}` },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

const RATES = {
  USDT: { rate: "1.0000", source: "Par, confirmed by admin" },
  EUR: { rate: "1.0850", source: "ECB reference rate" },
  GBP: { rate: "1.2700", source: "ECB reference rate" },
};
const balance = async (walletId) => (await one(`select balance::text as b from wallets where id=$1`, [walletId])).b;
const usdOf = async (userId) => (await one(`select balance::text as b from wallets where user_id=$1 and currency='USD'`, [userId]))?.b;

test("preview shows the exact USD each balance becomes, and changes nothing", async () => {
  const admin = await makeUser("SUPER_ADMIN");
  const u = await makeUser("USER", { USDT: "100.5", EUR: "40", GBP: "0.003", USD: "10" });
  const { status, body } = await post(admin, "/admin/balance-migration/preview", { rates: RATES, userIds: [u.id] });
  assert.equal(status, 200);
  const byCur = Object.fromEntries(body.rows.map((r) => [r.currency, r]));
  assert.equal(byCur.USDT.usdCredit, "100.50");
  assert.equal(byCur.EUR.usdCredit, "43.40");
  // 0.003 GBP x 1.27 = $0.00381: worth less than half a cent, left in place and listed.
  assert.equal(byCur.GBP, undefined);
  assert.deepEqual(body.dust.map((d) => [d.currency, d.balance]), [["GBP", "0.003"]]);
  assert.equal(body.usdTotal, "143.90");
  assert.deepEqual(body.blockers, []);
  assert.match(body.fingerprint, /^[0-9a-f]{32}$/);
  assert.equal(await balance(u.wallets.USDT), "100.50000000");
  assert.equal(await balance(u.wallets.EUR), "40.00000000");
  assert.equal(await usdOf(u.id), "10.00000000");

  // The scope can name users by email; an unknown entry is refused, not skipped.
  const byEmail = (await post(admin, "/admin/balance-migration/preview", { rates: RATES, userIds: [u.email.toUpperCase()] })).body;
  assert.equal(byEmail.fingerprint, body.fingerprint);
  const unknown = await post(admin, "/admin/balance-migration/preview", { rates: RATES, userIds: [u.email, "nobody@test.local"] });
  assert.equal(unknown.status, 400);
  assert.match(unknown.body.error, /nobody@test.local/);
});

test("execute moves every balance in one go, with ledger rows and a permanent record", async () => {
  const admin = await makeUser("SUPER_ADMIN");
  const u = await makeUser("USER", { USDT: "100.5", EUR: "40", GBP: "0.003", USD: "10" });
  const v = await makeUser("USER", { EUR: "12.345" }); // no USD wallet yet: one is created
  const scope = [u.id, v.id];
  const preview = (await post(admin, "/admin/balance-migration/preview", { rates: RATES, userIds: scope })).body;

  const { status, body } = await post(admin, "/admin/balance-migration/execute", {
    rates: RATES, userIds: scope, fingerprint: preview.fingerprint, confirm: "MIGRATE", backupConfirmed: true, note: "test run",
  });
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal(body.walletCount, 3);
  // 100.50 + 43.40 + round(12.345 x 1.085 = 13.394325, 2) = 13.39
  assert.equal(body.usdTotal, "157.29");

  assert.equal(await balance(u.wallets.USDT), "0.00000000");
  assert.equal(await balance(u.wallets.EUR), "0.00000000");
  assert.equal(await balance(u.wallets.GBP), "0.00300000", "dust is never zeroed");
  assert.equal(await usdOf(u.id), "153.90000000");
  assert.equal(await usdOf(v.id), "13.39000000");

  // Two CONVERSION ledger rows per wallet, each matching its balance change.
  const ledger = await sql(
    `select wallet_id, currency::text, amount::text, balance_before::text, balance_after::text, metadata->>'direction' as dir
     from transactions where type='CONVERSION' and metadata->>'balanceMigrationId'=$1 order by created_at`, [body.migrationId]);
  assert.equal(ledger.length, 6);
  for (const row of ledger) {
    const delta = Number(row.balance_after) - Number(row.balance_before);
    assert.equal(Math.abs(delta).toFixed(8), Number(row.amount).toFixed(8));
    assert.equal(delta > 0, row.dir === "IN");
  }
  const items = await sql(`select * from balance_migration_items where migration_id=$1`, [body.migrationId]);
  assert.equal(items.length, 3);
  const audit = await one(`select action from audit_logs where target_id=$1`, [body.migrationId]);
  assert.equal(audit.action, "USD_BALANCE_MIGRATION");

  // Nothing left to move for these users, and the old preview cannot run again.
  const again = (await post(admin, "/admin/balance-migration/preview", { rates: RATES, userIds: scope })).body;
  assert.equal(again.rows.length, 0);
  const replay = await post(admin, "/admin/balance-migration/execute", {
    rates: RATES, userIds: scope, fingerprint: preview.fingerprint, confirm: "MIGRATE", backupConfirmed: true,
  });
  assert.equal(replay.status, 409);
  assert.equal(await usdOf(u.id), "153.90000000");
});

test("execute refuses if any balance changed after the preview", async () => {
  const admin = await makeUser("SUPER_ADMIN");
  const u = await makeUser("USER", { USDT: "50" });
  const preview = (await post(admin, "/admin/balance-migration/preview", { rates: RATES, userIds: [u.id] })).body;
  await sql(`update wallets set balance = balance + 1 where id=$1`, [u.wallets.USDT]);
  const res = await post(admin, "/admin/balance-migration/execute", {
    rates: RATES, userIds: [u.id], fingerprint: preview.fingerprint, confirm: "MIGRATE", backupConfirmed: true,
  });
  assert.equal(res.status, 409);
  assert.match(res.body.error, /changed since your preview/);
  assert.equal(await balance(u.wallets.USDT), "51.00000000");
  assert.equal(await usdOf(u.id), undefined);
});

test("open items in a legacy currency block the run until they are closed", async () => {
  const admin = await makeUser("SUPER_ADMIN");
  const u = await makeUser("USER", { EUR: "20/5", USDT: "30" }); // 5 EUR pending admin credit
  const wTx = id();
  await sql(
    `insert into transactions (id,user_id,wallet_id,type,status,amount,currency,balance_before,balance_after,reference,description)
     values ($1,$2,$3,'WITHDRAWAL','PENDING',10,'USDT',40,30,$1,'Withdrawal · USDT on TRC20')`, [wTx, u.id, u.wallets.USDT]);
  const preview = (await post(admin, "/admin/balance-migration/preview", { rates: RATES, userIds: [u.id] })).body;
  assert.deepEqual(preview.blockers.map((b) => b.kind).sort(), ["PENDING_CREDIT", "WITHDRAWAL"]);
  const res = await post(admin, "/admin/balance-migration/execute", {
    rates: RATES, userIds: [u.id], fingerprint: preview.fingerprint, confirm: "MIGRATE", backupConfirmed: true,
  });
  assert.equal(res.status, 409);
  assert.equal(await balance(u.wallets.EUR), "20.00000000");
  assert.equal(await balance(u.wallets.USDT), "30.00000000");
});

test("only a super admin can run it, and only with a backup and typed confirmation", async () => {
  const superAdmin = await makeUser("SUPER_ADMIN");
  const admin = await makeUser("ADMIN");
  const user = await makeUser("USER");
  const u = await makeUser("USER", { USDT: "5" });
  const preview = (await post(admin, "/admin/balance-migration/preview", { rates: RATES, userIds: [u.id] })).body;
  const base = { rates: RATES, userIds: [u.id], fingerprint: preview.fingerprint, confirm: "MIGRATE", backupConfirmed: true };

  assert.equal((await post(user, "/admin/balance-migration/preview", { rates: RATES })).status, 403);
  assert.equal((await post(admin, "/admin/balance-migration/execute", base)).status, 403);
  assert.equal((await post(superAdmin, "/admin/balance-migration/execute", { ...base, confirm: "migrate" })).status, 400);
  assert.equal((await post(superAdmin, "/admin/balance-migration/execute", { ...base, backupConfirmed: false })).status, 400);
  assert.equal(await balance(u.wallets.USDT), "5.00000000");
});

test("rates are checked: typos and missing rates are refused", async () => {
  const admin = await makeUser("SUPER_ADMIN");
  const u = await makeUser("USER", { EUR: "10", GBP: "10" });
  const typo = await post(admin, "/admin/balance-migration/preview", { rates: { ...RATES, EUR: { rate: "1085", source: "x" } }, userIds: [u.id] });
  assert.equal(typo.status, 400);
  assert.match(typo.body.error, /outside the expected range/);
  const noSource = await post(admin, "/admin/balance-migration/preview", { rates: { EUR: { rate: "1.08", source: " " } }, userIds: [u.id] });
  assert.equal(noSource.status, 400);

  const partial = (await post(admin, "/admin/balance-migration/preview", { rates: { EUR: RATES.EUR }, userIds: [u.id] })).body;
  assert.deepEqual(partial.missingRates, ["GBP"]);
  const res = await post(admin, "/admin/balance-migration/execute", {
    rates: { EUR: RATES.EUR }, userIds: [u.id], fingerprint: partial.fingerprint, confirm: "MIGRATE", backupConfirmed: true,
  });
  assert.equal(res.status, 400);
  assert.equal(await balance(u.wallets.EUR), "10.00000000");
});

test("two simultaneous runs of the same preview move the money once", async () => {
  const admin = await makeUser("SUPER_ADMIN");
  const u = await makeUser("USER", { USDT: "77.77" });
  const preview = (await post(admin, "/admin/balance-migration/preview", { rates: RATES, userIds: [u.id] })).body;
  const body = { rates: RATES, userIds: [u.id], fingerprint: preview.fingerprint, confirm: "MIGRATE", backupConfirmed: true };
  const results = await Promise.all(Array.from({ length: 5 }, () => post(admin, "/admin/balance-migration/execute", body)));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409, 409, 409, 409]);
  assert.equal(await usdOf(u.id), "77.77000000");
  assert.equal(await balance(u.wallets.USDT), "0.00000000");
});
