// Money-integrity tests. They start the built API and send real, simultaneous
// requests to it, backed by a throwaway local Postgres. See test/README.md.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

const DATABASE_URL = process.env.TEST_DATABASE_URL;
if (!DATABASE_URL) throw new Error("Set TEST_DATABASE_URL to a throwaway local database");
// These tests write money rows. Never let them reach a hosted database.
const target = new URL(DATABASE_URL);
if (!["localhost", "127.0.0.1"].includes(target.hostname) || target.searchParams.has("host")) {
  throw new Error("TEST_DATABASE_URL must point at localhost");
}

const require = createRequire(new URL("../../../lib/db/package.json", import.meta.url));
const pg = require("pg");
const jwt = createRequire(import.meta.url)("jsonwebtoken");

const SECRET = "test-only-secret";
const PORT = 8931;
const BASE = `http://127.0.0.1:${PORT}/api`;
const N = 8;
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

async function makeUser({ role = "USER", balance = "0" } = {}) {
  const userId = id();
  const email = `${userId}@test.local`;
  await sql(
    `insert into users (id,email,first_name,last_name,username,password_hash,role,kyc_status)
     values ($1,$2,'Test','User',$1,'x',$3,'APPROVED')`,
    [userId, email, role],
  );
  const wallet = id();
  await sql(`insert into wallets (id,user_id,currency,balance) values ($1,$2,'USDT',$3)`, [wallet, userId, balance]);
  const token = jwt.sign({ userId, role, email }, SECRET);
  return { id: userId, email, wallet, token };
}

const balanceOf = async (u) =>
  (await one(`select balance, locked_balance from wallets where id=$1`, [u.wallet]));
const statusOf = async (table, rowId) => (await one(`select status from ${table} where id=$1`, [rowId])).status;

async function call(user, path, body = {}) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${user.token}` },
    body: JSON.stringify(body),
  });
  await res.arrayBuffer();
  return res.status;
}
const get = async (user, path) =>
  (await fetch(BASE + path, { headers: { authorization: `Bearer ${user.token}` } })).json();
const many = (fn) => Promise.all(Array.from({ length: N }, fn));
const successes = (statuses) => statuses.filter((s) => s < 300).length;
const noServerErrors = (statuses) => assert.ok(statuses.every((s) => s < 500), `server errors: ${statuses}`);

let admin;
before(async () => {
  admin = await makeUser({ role: "SUPER_ADMIN" });
});

async function pendingTx(user, { type = "DEPOSIT", amount = "0", metadata = {} } = {}) {
  const txId = id();
  await sql(
    `insert into transactions (id,user_id,wallet_id,type,status,amount,currency,balance_before,balance_after,reference,metadata)
     values ($1,$2,$3,$4,'PENDING',$5,'USDT',0,0,$1,$6)`,
    [txId, user.id, user.wallet, type, amount, JSON.stringify(metadata)],
  );
  return txId;
}
const userDeposit = (u) => pendingTx(u, { metadata: { depositSessionId: id(), asset: "USDT" } });
async function adminCredit(u, amount) {
  await call(admin, `/admin/users/${u.id}/credit`, { currency: "USDT", amount, source: "test", pending: true });
  return (await one(`select id from transactions where user_id=$1 and status='PENDING' order by created_at desc`, [u.id])).id;
}

// ---- deposits -------------------------------------------------------------

test("approving a deposit many times at once credits it once", async () => {
  const u = await makeUser({ balance: "5" });
  const tx = await userDeposit(u);
  const res = await many(() => call(admin, `/admin/deposits/${tx}/approve`, { amount: "100" }));
  noServerErrors(res);
  assert.equal(successes(res), 1);
  assert.equal((await balanceOf(u)).balance, "105.00000000");
});

test("different deposits approved at once are all credited", async () => {
  const u = await makeUser();
  const txs = [];
  for (let i = 0; i < N; i++) txs.push(await userDeposit(u));
  const res = await Promise.all(txs.map((t) => call(admin, `/admin/deposits/${t}/approve`, { amount: "10" })));
  assert.equal(successes(res), N);
  assert.equal((await balanceOf(u)).balance, "80.00000000");
});

test("approve and reject at once: only one wins and the balance matches", async () => {
  for (let i = 0; i < 5; i++) {
    const u = await makeUser();
    const tx = await userDeposit(u);
    const res = await Promise.all([
      call(admin, `/admin/deposits/${tx}/approve`, { amount: "100" }),
      call(admin, `/admin/deposits/${tx}/reject`, { reason: "no" }),
    ]);
    assert.equal(successes(res), 1);
    const expected = (await statusOf("transactions", tx)) === "COMPLETED" ? "100.00000000" : "0.00000000";
    assert.equal((await balanceOf(u)).balance, expected);
  }
});

test("large balances are added exactly", async () => {
  const u = await makeUser({ balance: "1000000000.00000001" });
  await call(admin, `/admin/deposits/${await userDeposit(u)}/approve`, { amount: "0.00000001" });
  assert.equal((await balanceOf(u)).balance, "1000000000.00000002");
});

test("confirming one deposit session many times creates one deposit", async () => {
  const u = await makeUser();
  const { session } = await makeSession(u);
  const res = await many(() => call(u, `/deposits/sessions/${session}/confirm-sent`));
  noServerErrors(res);
  assert.equal(successes(res), 1);
  assert.equal((await one(`select count(*)::int c from transactions where user_id=$1`, [u.id])).c, 1);
});

async function makeSession(u) {
  const config = id();
  await sql(`insert into deposit_wallets (id,asset,network,address) values ($1,'USDT',$1,'addr')`, [config]);
  const session = id();
  await sql(
    `insert into deposit_sessions (id,user_id,wallet_id,asset,network,address,expires_at)
     values ($1,$2,$3,'USDT',$3,'addr',now() + interval '1 hour')`,
    [session, u.id, config],
  );
  return { session, network: config };
}

// ---- pending admin credits ------------------------------------------------

test("releasing a pending credit many times at once pays it once", async () => {
  const u = await makeUser();
  const tx = await adminCredit(u, "50");
  const res = await many(() => call(admin, `/admin/transactions/${tx}/release`));
  noServerErrors(res);
  assert.equal(successes(res), 1);
  assert.deepEqual(await balanceOf(u), { balance: "50.00000000", locked_balance: "0.00000000" });
});

test("a user deposit cannot be released and is not listed as a pending credit", async () => {
  const u = await makeUser();
  const tx = await userDeposit(u);
  assert.equal(await call(admin, `/admin/transactions/${tx}/release`), 409);
  assert.equal(await statusOf("transactions", tx), "PENDING");
  assert.ok(!(await get(admin, "/admin/credits/pending")).some((r) => r.id === tx));
});

test("a pending credit is still listed", async () => {
  const u = await makeUser();
  const tx = await adminCredit(u, "5");
  assert.ok((await get(admin, "/admin/credits/pending")).some((r) => r.id === tx));
});

test("only deposits can be released", async () => {
  const u = await makeUser();
  const tx = await pendingTx(u, { type: "WITHDRAWAL", amount: "40" });
  assert.equal(await call(admin, `/admin/transactions/${tx}/release`), 409);
  assert.equal((await balanceOf(u)).balance, "0.00000000");
});

test("a pending credit cannot be approved or rejected as a user deposit", async () => {
  const u = await makeUser();
  const tx = await adminCredit(u, "50");
  assert.equal(await call(admin, `/admin/deposits/${tx}/approve`, { amount: "50" }), 409);
  assert.equal(await call(admin, `/admin/deposits/${tx}/reject`, { reason: "no" }), 409);
  assert.deepEqual(await balanceOf(u), { balance: "0.00000000", locked_balance: "50.00000000" });
});

// ---- withdrawals ----------------------------------------------------------

async function withdraw(u, amount = "30") {
  const { network } = await makeSession(u);
  const status = await call(u, "/withdrawals", { asset: "USDT", network, destinationAddress: "0xabcdef0123456789", amount });
  assert.equal(status, 201);
  return (await one(`select id, transaction_id from withdrawals where user_id=$1`, [u.id]));
}

test("rejecting a withdrawal many times at once refunds it once", async () => {
  const u = await makeUser({ balance: "100" });
  const w = await withdraw(u);
  assert.equal((await balanceOf(u)).balance, "70.00000000");
  const res = await many(() => call(admin, `/admin/withdrawals/${w.id}/reject`, { reason: "no" }));
  noServerErrors(res);
  assert.equal(successes(res), 1);
  assert.equal((await balanceOf(u)).balance, "100.00000000");
});

test("approve and reject at once: a paid withdrawal is never also refunded", async () => {
  for (let i = 0; i < 5; i++) {
    const u = await makeUser({ balance: "100" });
    const w = await withdraw(u);
    const res = await Promise.all([
      call(admin, `/admin/withdrawals/${w.id}/approve`, { txHash: "0x1" }),
      call(admin, `/admin/withdrawals/${w.id}/reject`, { reason: "no" }),
    ]);
    assert.equal(successes(res), 1);
    const approved = (await statusOf("withdrawals", w.id)) === "APPROVED";
    assert.equal((await balanceOf(u)).balance, approved ? "70.00000000" : "100.00000000");
    assert.equal(await statusOf("transactions", w.transaction_id), approved ? "COMPLETED" : "FAILED");
  }
});

// ---- transfers ------------------------------------------------------------

async function transfer(u, { status = "QUOTED", amount = "40", held = null } = {}) {
  const t = id();
  await sql(
    `insert into transfer_requests (id,user_id,source_currency,source_amount,destination_type,destination_details,status,quoted_total,held_amount)
     values ($1,$2,'USDT',$3,'BANK_WIRE','{}',$4,$3,$5)`,
    [t, u.id, amount, status, held],
  );
  return t;
}

test("accepting a transfer quote many times at once debits once", async () => {
  const u = await makeUser({ balance: "100" });
  const t = await transfer(u);
  const res = await many(() => call(u, `/transfers/${t}/accept-quote`));
  noServerErrors(res);
  assert.equal(successes(res), 1);
  assert.equal((await balanceOf(u)).balance, "60.00000000");
});

test("a transfer quote larger than the balance takes nothing", async () => {
  const u = await makeUser({ balance: "39.99999999" });
  const t = await transfer(u);
  assert.equal(await call(u, `/transfers/${t}/accept-quote`), 400);
  assert.equal((await balanceOf(u)).balance, "39.99999999");
  assert.equal(await statusOf("transfer_requests", t), "QUOTED");
});

test("rejecting a paid transfer many times at once refunds once", async () => {
  const u = await makeUser({ balance: "60" });
  const t = await transfer(u, { status: "PAID_HOLDING", held: "40" });
  const res = await many(() => call(admin, `/admin/transfers/${t}/reject`, { reason: "no" }));
  noServerErrors(res);
  assert.equal(successes(res), 1);
  assert.equal((await balanceOf(u)).balance, "100.00000000");
});

test("complete and reject at once: a completed transfer is never also refunded", async () => {
  for (let i = 0; i < 8; i++) {
    const u = await makeUser({ balance: "60" });
    const t = await transfer(u, { status: "PROCESSING", held: "40" });
    const res = await Promise.all([
      call(admin, `/admin/transfers/${t}/complete`, { reference: "r" }),
      call(admin, `/admin/transfers/${t}/reject`, { reason: "no" }),
    ]);
    assert.equal(successes(res), 1);
    const done = (await statusOf("transfer_requests", t)) === "COMPLETED";
    assert.equal((await balanceOf(u)).balance, done ? "60.00000000" : "100.00000000");
  }
});

test("cancel and accept at once: a cancelled transfer never keeps the money", async () => {
  for (let i = 0; i < 8; i++) {
    const u = await makeUser({ balance: "100" });
    const t = await transfer(u);
    const res = await Promise.all([call(u, `/transfers/${t}/accept-quote`), call(u, `/transfers/${t}/cancel`)]);
    assert.equal(successes(res), 1);
    const paid = (await statusOf("transfer_requests", t)) === "PAID_HOLDING";
    assert.equal((await balanceOf(u)).balance, paid ? "60.00000000" : "100.00000000");
  }
});

test("users sending to each other at once neither deadlock nor lose money", async () => {
  const a = await makeUser({ balance: "100" });
  const b = await makeUser({ balance: "100" });
  const send = (from, to) =>
    call(from, "/transfers", {
      sourceCurrency: "USDT",
      sourceAmount: "1",
      destinationType: "INTERNAL_USER",
      destinationDetails: { recipientEmail: to.email },
    });
  const res = await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? send(a, b) : send(b, a))));
  noServerErrors(res);
  assert.equal(successes(res), 20);
  assert.equal((await balanceOf(a)).balance, "100.00000000");
  assert.equal((await balanceOf(b)).balance, "100.00000000");
});

// ---- concierge ------------------------------------------------------------

async function concierge(u, { status = "QUOTED", held = null } = {}) {
  const r = id();
  await sql(
    `insert into concierge_requests (id,user_id,category,title,details,status,quoted_amount,held_amount)
     values ($1,$2,'GIFT','t','{}',$3,'25',$4)`,
    [r, u.id, status, held],
  );
  return r;
}

test("accepting a concierge quote many times at once debits once", async () => {
  const u = await makeUser({ balance: "100" });
  const r = await concierge(u);
  const res = await many(() => call(u, `/concierge/requests/${r}/accept-quote`));
  noServerErrors(res);
  assert.equal(successes(res), 1);
  assert.equal((await balanceOf(u)).balance, "75.00000000");
});

test("cancel-refunding a concierge request many times at once refunds once", async () => {
  const u = await makeUser({ balance: "75" });
  const r = await concierge(u, { status: "PAID_HOLDING", held: "25" });
  const res = await many(() => call(admin, `/admin/concierge/requests/${r}/cancel-refund`, { reason: "no" }));
  noServerErrors(res);
  assert.equal(successes(res), 1);
  assert.equal((await balanceOf(u)).balance, "100.00000000");
});

test("complete and cancel-refund at once: only one happens", async () => {
  for (let i = 0; i < 8; i++) {
    const u = await makeUser({ balance: "75" });
    const r = await concierge(u, { status: "FULFILLING", held: "25" });
    const res = await Promise.all([
      call(admin, `/admin/concierge/requests/${r}/complete`),
      call(admin, `/admin/concierge/requests/${r}/cancel-refund`, { reason: "no" }),
    ]);
    assert.equal(successes(res), 1);
    const done = (await statusOf("concierge_requests", r)) === "COMPLETED";
    assert.equal((await balanceOf(u)).balance, done ? "75.00000000" : "100.00000000");
  }
});

test("user cancel and accept at once: a cancelled request never keeps the money", async () => {
  for (let i = 0; i < 8; i++) {
    const u = await makeUser({ balance: "100" });
    const r = await concierge(u);
    const res = await Promise.all([
      call(u, `/concierge/requests/${r}/accept-quote`),
      call(u, `/concierge/requests/${r}/cancel`),
    ]);
    assert.equal(successes(res), 1);
    const paid = (await statusOf("concierge_requests", r)) === "PAID_HOLDING";
    assert.equal((await balanceOf(u)).balance, paid ? "75.00000000" : "100.00000000");
  }
});

test("a paid concierge request cannot be re-quoted and charged twice", async () => {
  const u = await makeUser({ balance: "75" });
  const r = await concierge(u, { status: "PAID_HOLDING", held: "25" });
  assert.equal(await call(admin, `/admin/concierge/requests/${r}/quote`, { amount: "10" }), 409);
  assert.equal(await statusOf("concierge_requests", r), "PAID_HOLDING");
});

// ---- phase 2a: ledger rows, transfer recipients, audit ----------------------

const ledgerOf = (u) =>
  sql(`select type, status, amount, balance_before, balance_after, metadata
       from transactions where user_id=$1 order by created_at, id`, [u.id]);

const sendInternal = (from, details, amount = "10") =>
  call(from, "/transfers", {
    sourceCurrency: "USDT",
    sourceAmount: amount,
    destinationType: "INTERNAL_USER",
    destinationDetails: details,
  });

test("the app's transfer body (recipientUsername) is accepted and moves the money", async () => {
  const a = await makeUser({ balance: "100" });
  const b = await makeUser();
  // makeUser gives each user the username equal to their id.
  assert.equal(await sendInternal(a, { recipientUsername: b.id.toUpperCase() }), 201);
  assert.equal((await balanceOf(a)).balance, "90.00000000");
  assert.equal((await balanceOf(b)).balance, "10.00000000");
});

test("a recipient email works in either field", async () => {
  const a = await makeUser({ balance: "100" });
  const b = await makeUser();
  assert.equal(await sendInternal(a, { recipientUsername: b.email }), 201);
  assert.equal(await sendInternal(a, { recipientEmail: b.email }), 201);
  assert.equal((await balanceOf(b)).balance, "20.00000000");
});

test("an unknown or missing recipient moves nothing", async () => {
  const a = await makeUser({ balance: "100" });
  assert.equal(await sendInternal(a, { recipientUsername: "nobody-here" }), 404);
  assert.equal(await sendInternal(a, {}), 400);
  assert.equal((await balanceOf(a)).balance, "100.00000000");
  assert.equal((await ledgerOf(a)).length, 0);
});

test("an internal transfer writes one TRANSFER_OUT and one TRANSFER_IN row", async () => {
  const a = await makeUser({ balance: "100" });
  const b = await makeUser({ balance: "5" });
  assert.equal(await sendInternal(a, { recipientUsername: b.id }, "12.5"), 201);
  const [out] = await ledgerOf(a);
  const [inn] = await ledgerOf(b);
  assert.deepEqual(
    [out.type, out.status, out.amount, out.balance_before, out.balance_after],
    ["TRANSFER_OUT", "COMPLETED", "12.50000000", "100.00000000", "87.50000000"],
  );
  assert.deepEqual(
    [inn.type, inn.status, inn.amount, inn.balance_before, inn.balance_after],
    ["TRANSFER_IN", "COMPLETED", "12.50000000", "5.00000000", "17.50000000"],
  );
  assert.equal(out.metadata.transferRequestId, inn.metadata.transferRequestId);
});

test("a transfer hold and its refund each write a ledger row", async () => {
  const u = await makeUser({ balance: "100" });
  const t = await transfer(u);
  assert.equal(await call(u, `/transfers/${t}/accept-quote`), 200);
  assert.equal(await call(admin, `/admin/transfers/${t}/reject`, { reason: "no" }), 200);
  const rows = await ledgerOf(u);
  assert.deepEqual(rows.map((r) => [r.type, r.balance_after]), [
    ["TRANSFER_OUT", "60.00000000"],
    ["REFUND", "100.00000000"],
  ]);
  assert.equal((await balanceOf(u)).balance, "100.00000000");
});

test("concurrent hold attempts write exactly one ledger row", async () => {
  const u = await makeUser({ balance: "100" });
  const t = await transfer(u);
  noServerErrors(await many(() => call(u, `/transfers/${t}/accept-quote`)));
  assert.equal((await ledgerOf(u)).length, 1);
});

test("a concierge payment is recorded by category and its refund as REFUND", async () => {
  const u = await makeUser({ balance: "100" });
  const r = await concierge(u);
  assert.equal(await call(u, `/concierge/requests/${r}/accept-quote`), 200);
  assert.equal(await call(admin, `/admin/concierge/requests/${r}/cancel-refund`, { reason: "no" }), 200);
  const rows = await ledgerOf(u);
  assert.deepEqual(rows.map((x) => [x.type, x.amount, x.balance_after]), [
    ["GIFT_SENT", "25.00000000", "75.00000000"],
    ["REFUND", "25.00000000", "100.00000000"],
  ]);
});

test("rows written since phase 2a rebuild the balance exactly", async () => {
  const a = await makeUser({ balance: "100" });
  const b = await makeUser();
  await sendInternal(a, { recipientUsername: b.id }, "30");
  const t = await transfer(a, { amount: "20" });
  await call(a, `/transfers/${t}/accept-quote`);
  await call(admin, `/admin/transfers/${t}/reject`, { reason: "no" });
  const r = await concierge(a);
  await call(a, `/concierge/requests/${r}/accept-quote`);
  const rows = await ledgerOf(a);
  // Each row starts where the previous one ended, and the last one is the balance.
  for (let i = 1; i < rows.length; i++) assert.equal(rows[i].balance_before, rows[i - 1].balance_after);
  assert.equal(rows.at(-1).balance_after, (await balanceOf(a)).balance);
  assert.equal((await balanceOf(a)).balance, "45.00000000");
});

test("if the audit row cannot be written, the deposit approval rolls back", async () => {
  const u = await makeUser();
  const tx = await userDeposit(u);
  // A valid admin token for a user that does not exist: the audit row's foreign key fails.
  const ghost = { token: jwt.sign({ userId: id(), role: "SUPER_ADMIN", email: "ghost@test.local" }, SECRET) };
  assert.equal(await call(ghost, `/admin/deposits/${tx}/approve`, { amount: "50" }), 500);
  assert.equal((await balanceOf(u)).balance, "0.00000000");
  assert.equal(await statusOf("transactions", tx), "PENDING");
});

test("cancelling a pending credit clears the hold and leaves the balance alone", async () => {
  const u = await makeUser({ balance: "10" });
  const tx = await adminCredit(u, "50");
  assert.equal((await balanceOf(u)).locked_balance, "50.00000000");
  assert.equal(await call(admin, `/admin/transactions/${tx}/cancel`, {}), 400);
  const res = await many(() => call(admin, `/admin/transactions/${tx}/cancel`, { reason: "mistake" }));
  noServerErrors(res);
  assert.equal(successes(res), 1);
  assert.deepEqual(await balanceOf(u), { balance: "10.00000000", locked_balance: "0.00000000" });
  assert.equal(await statusOf("transactions", tx), "CANCELLED");
  assert.equal(await call(admin, `/admin/transactions/${tx}/release`), 409);
  const [audit] = await sql(`select action from audit_logs where target_id=$1 and action='CANCEL_PENDING_CREDIT'`, [tx]);
  assert.ok(audit);
});

test("cancel and release at once: a credit is never both paid and cancelled", async () => {
  for (let i = 0; i < 8; i++) {
    const u = await makeUser();
    const tx = await adminCredit(u, "50");
    const res = await Promise.all([
      call(admin, `/admin/transactions/${tx}/cancel`, { reason: "no" }),
      call(admin, `/admin/transactions/${tx}/release`),
    ]);
    assert.equal(successes(res), 1);
    const released = (await statusOf("transactions", tx)) === "COMPLETED";
    assert.deepEqual(await balanceOf(u), {
      balance: released ? "50.00000000" : "0.00000000",
      locked_balance: "0.00000000",
    });
  }
});

test("a user deposit cannot be cancelled as a pending credit", async () => {
  const u = await makeUser();
  const tx = await userDeposit(u);
  assert.equal(await call(admin, `/admin/transactions/${tx}/cancel`, { reason: "x" }), 409);
  assert.equal(await statusOf("transactions", tx), "PENDING");
});

// ---- phase 2b with USD accounting off -----------------------------------------

test("with USD accounting off, conversion preview is refused", async () => {
  const u = await makeUser();
  const tx = await userDeposit(u);
  const res = await fetch(`${BASE}/admin/deposits/${tx}/preview`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${admin.token}` },
    body: JSON.stringify({ originalAmount: "1", method: "RATE", usdRate: "1", rateSource: "x" }),
  });
  assert.equal(res.status, 409);
  assert.deepEqual(await (await fetch(`${BASE}/config`)).json(), { usdAccounting: false });
});

test("an approval amount with more than 8 decimals is refused instead of rounding to zero", async () => {
  const u = await makeUser();
  const tx = await userDeposit(u);
  assert.equal(await call(admin, `/admin/deposits/${tx}/approve`, { amount: "0.000000001" }), 400);
  assert.equal(await statusOf("transactions", tx), "PENDING");
  assert.equal((await balanceOf(u)).balance, "0.00000000");
});

test("with USD accounting off, a rejected withdrawal is still refunded to USDT", async () => {
  const u = await makeUser({ balance: "60" });
  const w = await withdraw(u, "40");
  assert.equal((await balanceOf(u)).balance, "20.00000000");
  assert.equal(await call(admin, `/admin/withdrawals/${w.id}/reject`, { reason: "no" }), 200);
  assert.equal((await balanceOf(u)).balance, "60.00000000");
});

test("with USD accounting off, a new user still gets the four wallets", async () => {
  const name = `u${id().slice(0, 8)}`;
  const res = await fetch(`${BASE}/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: `${name}@test.local`, password: "Str0ng!Passw0rd", firstName: "New", lastName: "User", username: name }),
  });
  assert.equal(res.status, 201);
  const { user } = await res.json();
  const wallets = (await sql(`select currency::text from wallets where user_id=$1 order by currency::text`, [user.id])).map((w) => w.currency);
  assert.deepEqual(wallets, ["EUR", "GBP", "USD", "USDT"]);
});

// ---- phase 3: dashboard overview ----------------------------------------------

test("the dashboard overview adds up from the ledger", async () => {
  const a = await makeUser({ balance: "100" });
  const b = await makeUser();
  assert.equal(await sendInternal(a, { recipientUsername: b.id }, "30"), 201);
  const t = await transfer(a, { amount: "20" });
  await call(a, `/transfers/${t}/accept-quote`);
  await call(admin, `/admin/transfers/${t}/reject`, { reason: "no" });
  const r = await concierge(a);
  await call(a, `/concierge/requests/${r}/accept-quote`);
  await userDeposit(a);

  const { overview } = await get(a, "/dashboard/summary");
  assert.equal(overview.currency, "USDT");
  assert.equal(overview.balance, "45.00000000");
  assert.deepEqual(overview.month, { moneyIn: "0.00000000", moneyOut: "55.00000000", net: "-55.00000000" });
  // Largest first.
  assert.deepEqual(overview.spend.categories.map((c) => [c.key, c.amount, c.count]), [
    ["transfers", "30.00000000", 1],
    ["concierge", "25.00000000", 1],
  ]);
  assert.equal(overview.spend.total, "55.00000000");
  assert.equal(overview.spend.periodDays, 30);
  assert.equal(overview.spend.moneyIn, "0.00000000");
  assert.equal(overview.spend.deployed.total, "25.00000000");
  assert.deepEqual(overview.spend.deployed.items.map((x) => [x.key, x.amount]), [
    ["savings", "0.00000000"], ["concierge", "25.00000000"], ["investments", "0.00000000"],
  ]);
  assert.deepEqual(overview.spend.deployed.notDeployed.map((x) => [x.key, x.amount]), [["transfers", "30.00000000"]]);
  assert.equal(overview.held.total, "25.00000000");
  assert.deepEqual(overview.held.items.map((h) => h.kind), ["CONCIERGE"]);
  assert.equal(overview.pending.depositsInReview, 1);
  assert.deepEqual(overview.accounts.map((x) => [x.currency, x.isPrimary]), [["USDT", true]]);

  const other = (await get(b, "/dashboard/summary")).overview;
  assert.deepEqual(other.month, { moneyIn: "30.00000000", moneyOut: "0.00000000", net: "30.00000000" });
});

test("a pending withdrawal shows as held and as spending", async () => {
  const u = await makeUser({ balance: "100" });
  await withdraw(u, "30");
  const { overview } = await get(u, "/dashboard/summary");
  assert.equal(overview.held.total, "30.00000000");
  assert.deepEqual(overview.spend.categories.map((c) => [c.key, c.amount]), [["withdrawals", "30.00000000"]]);
});

test("Spend Insight covers the last 30 days, not just this month, and counts money in", async () => {
  const u = await makeUser({ balance: "500" });
  const w = (await sql(`select id from wallets where user_id=$1 and currency='USDT'`, [u.id]))[0].id;
  const row = (type, amount, daysAgo) => sql(
    `insert into transactions (id,user_id,wallet_id,type,status,amount,currency,balance_before,balance_after,reference,created_at)
     values ($1,$2,$3,$4,'COMPLETED',$5,'USDT',0,0,$1, now() - ($6 || ' days')::interval)`,
    [`t${id()}`, u.id, w, type, amount, String(daysAgo)]);
  await row("DEPOSIT", "400", 25);       // inside the window, even if it was last month
  await row("BILL_PAYMENT", "60", 20);
  await row("FEE", "2", 20);
  await row("BILL_PAYMENT", "999", 45);  // outside the window
  await row("SAVINGS_DEPOSIT", "150", 10);
  await row("SAVINGS_WITHDRAWAL", "40", 5);
  const { overview } = await get(u, "/dashboard/summary");
  assert.equal(overview.spend.moneyIn, "400.00000000");
  assert.equal(overview.spend.total, "62.00000000");
  assert.equal(overview.spend.transactionCount, 3);
  assert.deepEqual(overview.spend.categories.map((c) => [c.key, c.amount, c.count]), [
    ["bills", "60.00000000", 1],
    ["fees", "2.00000000", 1],
  ]);
  // Deployed: HiveSave net of what came back out, plus bills paid (concierge).
  assert.equal(overview.spend.deployed.total, "170.00000000");
  assert.deepEqual(overview.spend.deployed.items.map((x) => [x.key, x.amount]), [
    ["savings", "110.00000000"], ["concierge", "60.00000000"], ["investments", "0.00000000"],
  ]);
  assert.deepEqual(overview.spend.deployed.notDeployed.map((x) => [x.key, x.amount]), [["fees", "2.00000000"]]);
});
