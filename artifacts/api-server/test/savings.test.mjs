// HiveSave tests: the API runs with USD_ACCOUNTING=on and its scheduler off;
// scheduled work is triggered through POST /admin/savings/run-jobs, and time is
// moved by editing dates in the throwaway local database.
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
const PORT = 8935;
const BASE = `http://127.0.0.1:${PORT}/api`;
const pool = new pg.Pool({ connectionString: DATABASE_URL });
let server;
let superAdmin;

const id = () => randomUUID();
const sql = async (text, params) => (await pool.query(text, params)).rows;
const one = async (text, params) => (await sql(text, params))[0];

async function makeUser(role = "USER", usd = "0") {
  const userId = id();
  const email = `${userId}@test.local`;
  await sql(
    `insert into users (id,email,first_name,last_name,username,password_hash,role,kyc_status)
     values ($1,$2,'Test','User',$1,'x',$3,'APPROVED')`,
    [userId, email, role],
  );
  const wallet = id();
  await sql(`insert into wallets (id,user_id,currency,balance) values ($1,$2,'USD',$3)`, [wallet, userId, usd]);
  return { id: userId, email, wallet, token: jwt.sign({ userId, role, email }, SECRET) };
}

async function req(user, method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${user.token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
const post = (u, p, b = {}) => req(u, "POST", p, b);

const SETTINGS = { enabled: true, flexibleApr: "4", lockedApr: "10", earlyBreakPenaltyPct: "5", minLockDays: 30, maxLockDays: 365 };
const wallet = async (u) => (await one(`select balance::text as b from wallets where id=$1`, [u.wallet])).b;
const plan = async (planId) => one(`select * from savings_plans where id=$1`, [planId]);
const runJobs = async () => {
  const r = await post(superAdmin, "/admin/savings/run-jobs");
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body;
};

before(async () => {
  server = spawn("node", [fileURLToPath(new URL("../dist/index.mjs", import.meta.url))], {
    env: { PATH: process.env.PATH, DATABASE_URL, JWT_SECRET: SECRET, PORT: String(PORT), LOG_LEVEL: "silent", USD_ACCOUNTING: "on", SAVINGS_SCHEDULER: "off" },
    stdio: ["ignore", "ignore", "inherit"],
  });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${BASE}/healthz`)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  superAdmin = await makeUser("SUPER_ADMIN");
  const r = await req(superAdmin, "PUT", "/admin/savings/settings", SETTINGS);
  assert.equal(r.status, 200, JSON.stringify(r.body));
});

after(async () => {
  server?.kill();
  await pool.end();
});

test("a Flex plan takes money from the main balance and gives it back", async () => {
  const u = await makeUser("USER", "500");
  const created = await post(u, "/savings", { name: "Rent", kind: "FLEX", targetAmount: "1200", initialDeposit: "100" });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.apr, "4");
  assert.equal(await wallet(u), "400.00000000");
  assert.equal((await plan(created.body.id)).balance, "100.00000000");
  const ledger = await one(`select type, amount::text from transactions where user_id=$1 and type='SAVINGS_DEPOSIT'`, [u.id]);
  assert.equal(ledger.amount, "100.00000000");

  const w = await post(u, `/savings/${created.body.id}/withdraw`, { amount: "30" });
  assert.equal(w.status, 200);
  assert.equal(await wallet(u), "430.00000000");
  assert.equal((await post(u, `/savings/${created.body.id}/withdraw`, { amount: "70.01" })).status, 409);

  const closed = await post(u, `/savings/${created.body.id}/close`);
  assert.equal(closed.body.status, "CLOSED");
  assert.equal(await wallet(u), "500.00000000");
  // Every plan change is an entry; the entries add up to the plan's history.
  const entries = await sql(`select type, amount::text from savings_entries where plan_id=$1 order by created_at`, [created.body.id]);
  assert.deepEqual(entries.map((e) => e.type), ["DEPOSIT", "WITHDRAWAL", "WITHDRAWAL"]);
});

test("someone else's plan can't be touched", async () => {
  const owner = await makeUser("USER", "100");
  const other = await makeUser("USER", "100");
  const p = (await post(owner, "/savings", { name: "Mine", kind: "FLEX", initialDeposit: "50" })).body;
  assert.equal((await post(other, `/savings/${p.id}/withdraw`, { amount: "50" })).status, 404);
  assert.equal((await req(other, "GET", `/savings/${p.id}`)).status, 404);
  assert.equal(await wallet(other), "100.00000000");
});

test("a Lock keeps its rate and penalty, and breaking it early keeps the penalty", async () => {
  const u = await makeUser("USER", "1000");
  const lock = (await post(u, "/savings", { name: "School fees", kind: "LOCK", lockDays: 90, initialDeposit: "200" })).body;
  assert.equal(lock.apr, "10");
  assert.equal(lock.penaltyPct, "5");
  assert.deepEqual(lock.breakQuote, { penalty: "10.00", payout: "190.00000000" });
  assert.equal((await post(u, "/savings", { name: "Too short", kind: "LOCK", lockDays: 7 })).status, 400);
  assert.equal((await post(u, `/savings/${lock.id}/withdraw`, { amount: "10" })).status, 409);

  // The admin raising rates later doesn't change an existing lock.
  await req(superAdmin, "PUT", "/admin/savings/settings", { ...SETTINGS, lockedApr: "12", earlyBreakPenaltyPct: "8" });
  const again = (await req(u, "GET", `/savings/${lock.id}`)).body;
  assert.equal(again.apr, "10");
  assert.equal(again.penaltyPct, "5");
  await req(superAdmin, "PUT", "/admin/savings/settings", SETTINGS);

  // The user confirms the penalty they saw; a different one is refused.
  assert.equal((await post(u, `/savings/${lock.id}/break`, { expectedPenalty: "9.00" })).status, 409);
  const broken = await post(u, `/savings/${lock.id}/break`, { expectedPenalty: "10.00" });
  assert.equal(broken.status, 200, JSON.stringify(broken.body));
  assert.equal(broken.body.status, "BROKEN");
  assert.equal(await wallet(u), "990.00000000");
  const types = (await sql(`select type, amount::text from savings_entries where plan_id=$1 order by created_at`, [lock.id])).map((e) => `${e.type}:${e.amount}`);
  assert.deepEqual(types, ["DEPOSIT:200.00000000", "PENALTY:10.00000000", "WITHDRAWAL:190.00000000"]);
});

test("interest is added per day at the plan's rate", async () => {
  const u = await makeUser("USER", "1000");
  const lock = (await post(u, "/savings", { name: "Car", kind: "LOCK", lockDays: 180, initialDeposit: "1000" })).body;
  await sql(`update savings_plans set last_accrued_on = (now() at time zone 'utc')::date - 10 where id=$1`, [lock.id]);
  await runJobs();
  // 1000 x 10% x 10/365 = 2.73972603 (8 decimals)
  const p = await plan(lock.id);
  assert.equal(p.balance, "1002.73972603");
  assert.equal(p.interest_earned, "2.73972603");
  // Running again the same day adds nothing.
  await runJobs();
  assert.equal((await plan(lock.id)).balance, "1002.73972603");
});

test("a Lock pays out to the main balance at its end date, with interest", async () => {
  const u = await makeUser("USER", "500");
  const lock = (await post(u, "/savings", { name: "Holiday", kind: "LOCK", lockDays: 30, initialDeposit: "365" })).body;
  await sql(
    `update savings_plans set matures_at = now() - interval '1 hour',
       last_accrued_on = ((now() - interval '1 hour') at time zone 'utc')::date - 30 where id=$1`, [lock.id]);
  const r = await runJobs();
  assert.ok(r.matured >= 1);
  const p = await plan(lock.id);
  assert.equal(p.status, "MATURED");
  assert.equal(p.balance, "0.00000000");
  // 365 x 10% x 30/365 = 3.00 interest
  assert.equal(await wallet(u), "503.00000000");
});

test("auto-save takes the set amount on schedule and skips when the balance is short", async () => {
  const u = await makeUser("USER", "60");
  const flex = (await post(u, "/savings", { name: "Daily", kind: "FLEX", autosave: { amount: "25", frequency: "DAILY" } })).body;
  assert.equal(flex.autosave.active, true);
  await runJobs();
  assert.equal(await wallet(u), "35.00000000");
  assert.equal((await plan(flex.id)).balance, "25.00000000");
  const next = new Date((await plan(flex.id)).autosave_next_at);
  assert.ok(next > new Date(Date.now() + 23 * 3600_000), "next run is about a day later");
  await runJobs(); // not due again yet
  assert.equal(await wallet(u), "35.00000000");

  // Due again, with a balance that can't cover it: skipped, recorded, nothing taken.
  await sql(`update wallets set balance = 10 where id=$1`, [u.wallet]);
  await sql(`update savings_plans set autosave_next_at = now() - interval '1 minute' where id=$1`, [flex.id]);
  await runJobs();
  assert.equal(await wallet(u), "10.00000000");
  const last = await one(`select type from savings_entries where plan_id=$1 order by created_at desc limit 1`, [flex.id]);
  assert.equal(last.type, "AUTO_SKIPPED");

  // An auto-save with an end date stops after it.
  await sql(`update wallets set balance = 100 where id=$1`, [u.wallet]);
  await sql(`update savings_plans set autosave_next_at = now() - interval '1 minute', autosave_ends_at = now() + interval '1 hour' where id=$1`, [flex.id]);
  await runJobs();
  const ended = await plan(flex.id);
  assert.equal(ended.autosave_active, false);
  assert.equal(ended.balance, "50.00000000");
});

test("simultaneous deposits never take more than the main balance", async () => {
  const u = await makeUser("USER", "500");
  const flex = (await post(u, "/savings", { name: "Burst", kind: "FLEX" })).body;
  const results = await Promise.all(Array.from({ length: 8 }, () => post(u, `/savings/${flex.id}/deposit`, { amount: "100" })));
  assert.equal(results.filter((r) => r.status === 200).length, 5);
  assert.equal(await wallet(u), "0.00000000");
  assert.equal((await plan(flex.id)).balance, "500.00000000");
});

test("savings appear on the dashboard and don't count as spending", async () => {
  const u = await makeUser("USER", "300");
  await post(u, "/savings", { name: "Buffer", kind: "FLEX", initialDeposit: "120" });
  const dash = (await req(u, "GET", "/dashboard/summary")).body;
  assert.equal(dash.overview.savings.balance, "120.00000000");
  assert.equal(dash.overview.savings.activePlans, 1);
  assert.equal(dash.overview.month.moneyOut, "0.00000000");
  assert.equal(dash.overview.spend.total, "0.00000000");
});

test("when HiveSave is closed, new saving is refused but money can still come out", async () => {
  const u = await makeUser("USER", "100");
  const flex = (await post(u, "/savings", { name: "Before", kind: "FLEX", initialDeposit: "40" })).body;
  await req(superAdmin, "PUT", "/admin/savings/settings", { ...SETTINGS, enabled: false });
  try {
    assert.equal((await post(u, "/savings", { name: "New", kind: "FLEX" })).status, 409);
    assert.equal((await post(u, `/savings/${flex.id}/deposit`, { amount: "10" })).status, 409);
    assert.equal((await post(u, `/savings/${flex.id}/withdraw`, { amount: "40" })).status, 200);
    assert.equal(await wallet(u), "100.00000000");
  } finally {
    await req(superAdmin, "PUT", "/admin/savings/settings", SETTINGS);
  }
});

test("only admins change settings, only super admins run jobs", async () => {
  const user = await makeUser("USER");
  const admin = await makeUser("ADMIN");
  assert.equal((await req(user, "PUT", "/admin/savings/settings", SETTINGS)).status, 403);
  assert.equal((await post(admin, "/admin/savings/run-jobs")).status, 403);
  assert.equal((await req(admin, "PUT", "/admin/savings/settings", { ...SETTINGS, flexibleApr: "150" })).status, 400);
  const overview = (await req(admin, "GET", "/admin/savings")).body;
  assert.equal(overview.settings.enabled, true);
  assert.ok(Number(overview.stats.totalBalance) > 0);
});
