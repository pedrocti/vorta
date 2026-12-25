// Merchant deposit tests against a throwaway local Postgres. See test/README.md.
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
let admin;

const id = () => randomUUID();
const sql = async (text, params) => (await pool.query(text, params)).rows;
const one = async (text, params) => (await sql(text, params))[0];

before(async () => {
  // USD accounting stays off: merchant deposits credit USD either way.
  server = spawn("node", [fileURLToPath(new URL("../dist/index.mjs", import.meta.url))], {
    env: { PATH: process.env.PATH, DATABASE_URL, JWT_SECRET: SECRET, PORT: String(PORT), LOG_LEVEL: "silent", SAVINGS_SCHEDULER: "off" },
    stdio: ["ignore", "ignore", "inherit"],
  });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${BASE}/healthz`)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  admin = await makeUser("SUPER_ADMIN");
});

after(async () => {
  server?.kill();
  await pool.end();
});

async function makeUser(role = "USER") {
  const userId = id();
  const email = `${userId}@test.local`;
  await sql(
    `insert into users (id,email,first_name,last_name,username,password_hash,role,kyc_status)
     values ($1,$2,'Test','User',$1,'x',$3,'APPROVED')`,
    [userId, email, role],
  );
  return { id: userId, email, token: jwt.sign({ userId, role, email }, SECRET) };
}

async function call(user, method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${user.token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}
const post = (u, path, body = {}) => call(u, "POST", path, body);
const get = (u, path) => call(u, "GET", path);

const instructions = { merchantName: "Acme Pay", merchantDetails: "Acct 0123456789\nAcme Bank", instructions: "Use reference VRT-1. Up to 1 hour." };
const gbpRate = { originalAmount: "200", method: "RATE", usdRate: "1.3", rateSource: "Merchant settlement" };

async function request(u, amount = "200", currency = "GBP") {
  const res = await post(u, "/merchant-deposits", { amount, currency, note: "Prefer bank app" });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.id;
}
async function readyToApprove(u) {
  const md = await request(u);
  assert.equal((await post(admin, `/admin/merchant-deposits/${md}/instructions`, instructions)).status, 200);
  assert.equal((await post(u, `/merchant-deposits/${md}/paid`, { paymentReference: "RCPT-77" })).status, 200);
  return md;
}
const usdOf = async (u) => (await one(`select balance from wallets where user_id=$1 and currency='USD'`, [u.id]))?.balance;
const statusOf = async (md) => (await one(`select status from merchant_deposits where id=$1`, [md])).status;

test("the full merchant flow credits USD once, with a complete record", async () => {
  const u = await makeUser();
  const md = await request(u);
  assert.equal((await post(u, `/merchant-deposits/${md}/paid`, { paymentReference: "x" })).status, 409, "can't pay before instructions");

  const open = await get(admin, "/admin/merchant-deposits");
  assert.ok(open.body.some((r) => r.id === md && r.userEmail === u.email));

  const sent = await post(admin, `/admin/merchant-deposits/${md}/instructions`, instructions);
  assert.equal(sent.body.status, "INSTRUCTIONS_SENT");
  const mine = await get(u, `/merchant-deposits/${md}`);
  assert.equal(mine.body.merchantName, "Acme Pay");

  assert.equal((await post(u, `/merchant-deposits/${md}/paid`, { paymentReference: "RCPT-77" })).status, 200);
  assert.equal((await post(u, `/merchant-deposits/${md}/paid`, { paymentReference: "again" })).status, 409, "only once");

  const preview = await post(admin, `/admin/merchant-deposits/${md}/preview`, gbpRate);
  assert.equal(preview.body.usdCredit, "260.00");
  assert.equal(await statusOf(md), "PAID", "preview writes nothing");

  const approved = await post(admin, `/admin/merchant-deposits/${md}/approve`, { ...gbpRate, note: "welcome" });
  assert.equal(approved.status, 200);
  assert.equal(approved.body.usdCredit, "260.00");
  assert.equal(await usdOf(u), "260.00000000");

  const row = await one(`select status, transaction_id from merchant_deposits where id=$1`, [md]);
  assert.equal(row.status, "APPROVED");
  const tx = await one(`select type, status, currency, amount, metadata from transactions where id=$1`, [row.transaction_id]);
  assert.deepEqual([tx.type, tx.status, tx.currency, tx.amount], ["DEPOSIT", "COMPLETED", "USD", "260.00000000"]);
  assert.equal(tx.metadata.merchantDepositId, md);
  const c = await one(`select original_asset, original_network, original_amount, usd_rate, usd_credit, approved_by from deposit_conversions where transaction_id=$1`, [row.transaction_id]);
  assert.deepEqual(
    [c.original_asset, c.original_network, c.original_amount, c.usd_rate, c.usd_credit, c.approved_by],
    ["GBP", "MERCHANT", "200.000000000000000000", "1.3000000000", "260.00", admin.id],
  );
  const actions = (await sql(`select action from audit_logs where target_id=$1 order by created_at`, [md])).map((a) => a.action);
  assert.deepEqual(actions, ["MERCHANT_DEPOSIT_INSTRUCTIONS", "APPROVE_MERCHANT_DEPOSIT"]);

  assert.equal((await post(admin, `/admin/merchant-deposits/${md}/approve`, gbpRate)).status, 409);
  const detail = await get(admin, `/admin/merchant-deposits/${md}`);
  assert.equal(detail.body.conversion.usdCredit, "260.00");
});

test("approving one merchant deposit many times at once credits it once", async () => {
  const u = await makeUser();
  const md = await readyToApprove(u);
  const res = await Promise.all(Array.from({ length: 8 }, () => post(admin, `/admin/merchant-deposits/${md}/approve`, gbpRate)));
  assert.ok(res.every((r) => r.status < 500), res.map((r) => r.status).join(","));
  assert.equal(res.filter((r) => r.status === 200).length, 1);
  assert.equal(await usdOf(u), "260.00000000");
  assert.equal((await sql(`select id from deposit_conversions where user_id=$1`, [u.id])).length, 1);
});

test("approve and reject at once: only one wins", async () => {
  for (let i = 0; i < 5; i++) {
    const u = await makeUser();
    const md = await readyToApprove(u);
    const res = await Promise.all([
      post(admin, `/admin/merchant-deposits/${md}/approve`, gbpRate),
      post(admin, `/admin/merchant-deposits/${md}/reject`, { reason: "no record" }),
    ]);
    assert.equal(res.filter((r) => r.status === 200).length, 1);
    const approved = (await statusOf(md)) === "APPROVED";
    assert.equal(await usdOf(u), approved ? "260.00000000" : undefined);
  }
});

test("a rejected merchant deposit credits nothing and stays closed", async () => {
  const u = await makeUser();
  const md = await readyToApprove(u);
  const res = await post(admin, `/admin/merchant-deposits/${md}/reject`, { reason: "Merchant has no record" });
  assert.equal(res.body.status, "REJECTED");
  assert.equal(await usdOf(u), undefined);
  assert.equal((await post(admin, `/admin/merchant-deposits/${md}/approve`, gbpRate)).status, 409);
  assert.equal((await post(u, `/merchant-deposits/${md}/cancel`)).status, 409);
});

test("a user can cancel before paying, not after", async () => {
  const u = await makeUser();
  const a = await request(u);
  assert.equal((await post(u, `/merchant-deposits/${a}/cancel`)).body.status, "CANCELLED");
  assert.equal((await post(admin, `/admin/merchant-deposits/${a}/instructions`, instructions)).status, 409);
  const b = await readyToApprove(u);
  assert.equal((await post(u, `/merchant-deposits/${b}/cancel`)).status, 409);
});

test("bad requests are refused", async () => {
  const u = await makeUser();
  assert.equal((await post(u, "/merchant-deposits", { amount: "10.005", currency: "USD" })).status, 400);
  assert.equal((await post(u, "/merchant-deposits", { amount: "0", currency: "USD" })).status, 400);
  assert.equal((await post(u, "/merchant-deposits", { amount: "10", currency: "naira" })).status, 400);
  assert.equal((await post(u, "/merchant-deposits", { amount: "10", currency: "NGN" })).status, 400, "naira is not offered");
  const md = await request(u);
  assert.equal((await post(admin, `/admin/merchant-deposits/${md}/instructions`, { merchantName: "x" })).status, 400);
  assert.equal((await post(admin, `/admin/merchant-deposits/${md}/reject`, {})).status, 400);
  await post(admin, `/admin/merchant-deposits/${md}/instructions`, instructions);
  assert.equal((await post(u, `/merchant-deposits/${md}/paid`, {})).status, 400, "reference required");
  assert.equal((await post(admin, `/admin/merchant-deposits/${md}/approve`, { ...gbpRate, usdRate: "0" })).status, 400);
});

test("a user can have at most three merchant deposits in progress", async () => {
  const u = await makeUser();
  for (let i = 0; i < 3; i++) await request(u, "10", "USD");
  assert.equal((await post(u, "/merchant-deposits", { amount: "10", currency: "USD" })).status, 400);
});

test("users only see and act on their own merchant deposits", async () => {
  const owner = await makeUser();
  const other = await makeUser();
  const md = await request(owner);
  assert.equal((await get(other, `/merchant-deposits/${md}`)).status, 404);
  assert.equal((await post(other, `/merchant-deposits/${md}/cancel`)).status, 404);
  assert.equal((await get(other, "/merchant-deposits")).body.length, 0);
  assert.equal((await get(other, "/admin/merchant-deposits")).status, 403);
  assert.equal((await post(other, `/admin/merchant-deposits/${md}/instructions`, instructions)).status, 403);
});
