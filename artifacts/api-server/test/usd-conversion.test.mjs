// USD conversion tests: the API runs with USD_ACCOUNTING=on against a throwaway
// local Postgres. See test/README.md.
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
const PORT = 8933;
const BASE = `http://127.0.0.1:${PORT}/api`;
const pool = new pg.Pool({ connectionString: DATABASE_URL });
let server;
let admin;
let depositWallet;

const id = () => randomUUID();
const sql = async (text, params) => (await pool.query(text, params)).rows;
const one = async (text, params) => (await sql(text, params))[0];

before(async () => {
  server = spawn("node", [fileURLToPath(new URL("../dist/index.mjs", import.meta.url))], {
    env: { PATH: process.env.PATH, DATABASE_URL, JWT_SECRET: SECRET, PORT: String(PORT), LOG_LEVEL: "silent", USD_ACCOUNTING: "on" },
    stdio: ["ignore", "ignore", "inherit"],
  });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${BASE}/healthz`)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  admin = await makeUser({ role: "SUPER_ADMIN" });
  depositWallet = id();
  await sql(
    `insert into deposit_wallets (id,asset,network,address) values ($1,'BTC',$2,'bc1-test')`,
    [depositWallet, `BTC-${depositWallet.slice(0, 8)}`],
  );
});

after(async () => {
  server?.kill();
  await pool.end();
});

async function makeUser({ role = "USER" } = {}) {
  const userId = id();
  const email = `${userId}@test.local`;
  await sql(
    `insert into users (id,email,first_name,last_name,username,password_hash,role,kyc_status)
     values ($1,$2,'Test','User',$1,'x',$3,'APPROVED')`,
    [userId, email, role],
  );
  const usdt = id();
  await sql(`insert into wallets (id,user_id,currency,balance) values ($1,$2,'USDT','7')`, [usdt, userId]);
  const token = jwt.sign({ userId, role, email }, SECRET);
  return { id: userId, email, usdt, token };
}

async function call(user, path, body = {}) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${user.token}` },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

// A pending BTC deposit as the app creates it before the switch: a zero-amount
// placeholder on the USDT wallet, linked to its deposit session.
async function pendingDeposit(u) {
  const txId = id();
  const session = id();
  await sql(
    `insert into transactions (id,user_id,wallet_id,type,status,amount,currency,balance_before,balance_after,reference,metadata)
     values ($1,$2,$3,'DEPOSIT','PENDING',0,'USDT',0,0,$1,$4)`,
    [txId, u.id, u.usdt, JSON.stringify({ depositSessionId: session, asset: "BTC" })],
  );
  await sql(
    `insert into deposit_sessions (id,user_id,wallet_id,asset,network,address,status,transaction_id,expires_at)
     values ($1,$2,$3,'BTC','BTC','bc1-test','CONFIRMED',$4, now() + interval '1 hour')`,
    [session, u.id, depositWallet, txId],
  );
  return txId;
}

const usdWalletOf = (u) => one(`select id, balance from wallets where user_id=$1 and currency='USD'`, [u.id]);
const usdtBalanceOf = async (u) => (await one(`select balance from wallets where id=$1`, [u.usdt])).balance;
const conversionsFor = (txId) => sql(`select * from deposit_conversions where transaction_id=$1`, [txId]);
const statusOf = async (txId) => (await one(`select status from transactions where id=$1`, [txId])).status;

const rate = (originalAmount, usdRate, extra = {}) => ({ originalAmount, method: "RATE", usdRate, rateSource: "Test feed", ...extra });

test("the app config reports USD accounting as on", async () => {
  const res = await fetch(`${BASE}/config`);
  assert.deepEqual(await res.json(), { usdAccounting: true });
});

test("amount x rate is rounded to cents, and preview matches approval", async () => {
  const u = await makeUser();
  const tx = await pendingDeposit(u);
  const input = rate("0.00123456", "97123.4567");
  const preview = await call(admin, `/admin/deposits/${tx}/preview`, input);
  assert.equal(preview.status, 200);
  assert.equal(preview.body.usdCredit, "119.90");
  assert.equal(await statusOf(tx), "PENDING", "preview writes nothing");
  assert.equal((await conversionsFor(tx)).length, 0);

  const approved = await call(admin, `/admin/deposits/${tx}/approve`, { ...input, note: "thanks" });
  assert.equal(approved.status, 200);
  assert.equal(approved.body.usdCredit, preview.body.usdCredit);
  assert.equal((await usdWalletOf(u)).balance, "119.90000000");
  assert.equal(await usdtBalanceOf(u), "7.00000000", "the USDT wallet is untouched");

  const [c] = await conversionsFor(tx);
  assert.deepEqual(
    [c.original_asset, c.original_amount, c.method, c.usd_rate, c.rate_source, c.usd_credit, c.approved_by, c.note],
    ["BTC", "0.001234560000000000", "RATE", "97123.4567000000", "Test feed", "119.90", admin.id, "thanks"],
  );
  const row = await one(`select wallet_id, currency, amount, status, balance_after from transactions where id=$1`, [tx]);
  assert.deepEqual(
    [row.wallet_id, row.currency, row.amount, row.status, row.balance_after],
    [(await usdWalletOf(u)).id, "USD", "119.90000000", "COMPLETED", "119.90000000"],
  );
});

test("half a cent rounds up", async () => {
  const u = await makeUser();
  const tx = await pendingDeposit(u);
  const res = await call(admin, `/admin/deposits/${tx}/approve`, rate("250", "0.9987"));
  assert.equal(res.body.usdCredit, "249.68");
});

test("an exact USD credit is stored without a rate", async () => {
  const u = await makeUser();
  const tx = await pendingDeposit(u);
  const res = await call(admin, `/admin/deposits/${tx}/approve`, {
    originalAmount: "0.002", method: "EXACT_USD", usdCredit: "100", rateSource: "OTC desk quote",
  });
  assert.equal(res.status, 200);
  const [c] = await conversionsFor(tx);
  assert.deepEqual([c.method, c.usd_rate, c.usd_credit], ["EXACT_USD", null, "100.00"]);
  assert.equal((await usdWalletOf(u)).balance, "100.00000000");
});

test("bad conversion input is refused and changes nothing", async () => {
  const u = await makeUser();
  const tx = await pendingDeposit(u);
  const cases = [
    ["rounds to $0.00", rate("0.004", "0.0001")],
    ["zero rate", rate("1", "0")],
    ["negative amount", rate("-1", "100")],
    ["not a number", rate("abc", "100")],
    ["rate with 11 decimals", rate("1", "1.00000000001")],
    ["amount with 19 decimals", rate("0.0000000000000000001", "100")],
    ["missing rate source", rate("1", "100", { rateSource: "  " })],
    ["unknown method", { originalAmount: "1", method: "GUESS", usdRate: "1", rateSource: "x" }],
    ["exact USD with 3 decimals", { originalAmount: "1", method: "EXACT_USD", usdCredit: "100.005", rateSource: "x" }],
    ["credit too large for a wallet", { originalAmount: "1", method: "EXACT_USD", usdCredit: "10000000000", rateSource: "x" }],
  ];
  for (const [label, body] of cases) {
    assert.equal((await call(admin, `/admin/deposits/${tx}/approve`, body)).status, 400, label);
    assert.equal((await call(admin, `/admin/deposits/${tx}/preview`, body)).status, 400, `${label} (preview)`);
  }
  assert.equal(await statusOf(tx), "PENDING");
  assert.equal(await usdWalletOf(u), undefined, "no USD wallet was created");
  assert.equal((await conversionsFor(tx)).length, 0);
});

test("approving one deposit many times at once credits it once", async () => {
  const u = await makeUser();
  const tx = await pendingDeposit(u);
  const res = await Promise.all(Array.from({ length: 8 }, () => call(admin, `/admin/deposits/${tx}/approve`, rate("1", "50"))));
  assert.ok(res.every((r) => r.status < 500), `server errors: ${res.map((r) => r.status)}`);
  assert.equal(res.filter((r) => r.status === 200).length, 1);
  assert.equal((await usdWalletOf(u)).balance, "50.00000000");
  assert.equal((await conversionsFor(tx)).length, 1);
});

test("a decided deposit cannot be previewed or approved again", async () => {
  const u = await makeUser();
  const tx = await pendingDeposit(u);
  await call(admin, `/admin/deposits/${tx}/approve`, rate("1", "50"));
  assert.equal((await call(admin, `/admin/deposits/${tx}/approve`, rate("1", "50"))).status, 409);
  assert.equal((await call(admin, `/admin/deposits/${tx}/preview`, rate("1", "50"))).status, 409);
});

test("the approval is audited with the full conversion", async () => {
  const u = await makeUser();
  const tx = await pendingDeposit(u);
  await call(admin, `/admin/deposits/${tx}/approve`, rate("2", "10.5"));
  const audit = await one(`select admin_id, after_state from audit_logs where target_id=$1 and action='APPROVE_DEPOSIT'`, [tx]);
  assert.equal(audit.admin_id, admin.id);
  assert.equal(audit.after_state.usdCredit, "21.00");
  assert.equal(audit.after_state.usdRate, "10.5");
  assert.equal(audit.after_state.rateSource, "Test feed");
});

test("with USD accounting on, a newly confirmed deposit waits on the USD wallet", async () => {
  const u = await makeUser();
  const session = id();
  await sql(
    `insert into deposit_sessions (id,user_id,wallet_id,asset,network,address,status,expires_at)
     values ($1,$2,$3,'BTC','BTC','bc1-test','ACTIVE', now() + interval '1 hour')`,
    [session, u.id, depositWallet],
  );
  assert.equal((await call(u, `/deposits/sessions/${session}/confirm-sent`, { txHash: "abc" })).status, 200);
  const { transaction_id } = await one(`select transaction_id from deposit_sessions where id=$1`, [session]);
  const row = await one(`select wallet_id, currency, amount, status from transactions where id=$1`, [transaction_id]);
  assert.deepEqual(
    [row.wallet_id, row.currency, row.amount, row.status],
    [(await usdWalletOf(u)).id, "USD", "0.00000000", "PENDING"],
  );
});
