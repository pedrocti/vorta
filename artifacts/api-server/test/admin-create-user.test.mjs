// Admin → Create account: user + wallet + optional opening balance + set-password link.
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
const PORT = 8937;
const BASE = `http://127.0.0.1:${PORT}/api`;
const pool = new pg.Pool({ connectionString: DATABASE_URL });
let server;
const sql = async (t, p) => (await pool.query(t, p)).rows;

before(async () => {
  server = spawn("node", [fileURLToPath(new URL("../dist/index.mjs", import.meta.url))], {
    env: { PATH: process.env.PATH, DATABASE_URL, JWT_SECRET: SECRET, PORT: String(PORT), LOG_LEVEL: "silent", SAVINGS_SCHEDULER: "off", USD_ACCOUNTING: "on", APP_BASE_URL: "https://vortahive.example" },
    stdio: ["ignore", "ignore", "inherit"],
  });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${BASE}/healthz`)).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("API did not start");
});
after(async () => { server?.kill(); await pool.end(); });

async function makeUser(role = "USER") {
  const id = randomUUID(); const email = `${id}@test.local`;
  await sql(`insert into users (id,email,first_name,last_name,username,password_hash,role,kyc_status) values ($1,$2,'Ada','Okoro',$1,'x',$3,'APPROVED')`, [id, email, role]);
  return { id, email, token: jwt.sign({ userId: id, role, email }, SECRET) };
}
async function post(user, path, body) {
  const res = await fetch(BASE + path, { method: "POST", headers: { "content-type": "application/json", ...(user ? { authorization: `Bearer ${user.token}` } : {}) }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
const fresh = () => `new-${randomUUID().slice(0, 8)}@test.local`;

test("creates an account with a spendable opening balance, and the link sets a working password", async () => {
  const admin = await makeUser("ADMIN");
  const email = fresh();
  const res = await post(admin, "/admin/users", { firstName: "Test", lastName: "One", email, openingBalance: "250.00", pending: false, source: "Test account – not real funds" });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const { user, openingBalance, setPasswordUrl, transactionId } = res.body;
  assert.equal(user.email, email);
  assert.equal(user.kycStatus, "NOT_STARTED", "starts unverified, like a normal sign-up");
  assert.deepEqual(openingBalance, { amount: "250.00", currency: "USD", pending: false });
  assert.match(setPasswordUrl, /^https:\/\/vortahive\.example\/reset-password\?token=/);

  const [w] = await sql(`select balance, locked_balance from wallets where user_id=$1 and currency='USD'`, [user.id]);
  assert.deepEqual([w.balance, w.locked_balance], ["250.00000000", "0.00000000"]);
  const [tx] = await sql(`select type, status, amount, description from transactions where id=$1`, [transactionId]);
  assert.deepEqual([tx.type, tx.status, tx.amount, tx.description], ["DEPOSIT", "COMPLETED", "250.00000000", "Test account – not real funds"]);
  const actions = (await sql(`select action from audit_logs where target_id=$1 order by created_at`, [user.id])).map((a) => a.action);
  assert.deepEqual(actions, ["ADMIN_CREATE_USER", "CREDIT_BALANCE"]);

  // Nobody can sign in until the user sets a password; then they can.
  const token = new URL(setPasswordUrl).searchParams.get("token");
  assert.equal((await post(null, "/auth/reset-password", { token, password: "Str0ng!Passw0rd" })).status, 200);
  assert.equal((await post(null, "/auth/reset-password", { token, password: "An0ther!Passw0rd" })).status, 400, "link works once");
  const login = await post(null, "/auth/login", { email, password: "Str0ng!Passw0rd" });
  assert.equal(login.status, 200, JSON.stringify(login.body));
  assert.ok(login.body.token);
});

test("a pending opening balance is held, not spendable", async () => {
  const admin = await makeUser("ADMIN");
  const res = await post(admin, "/admin/users", { firstName: "Test", lastName: "Two", email: fresh(), openingBalance: "100", pending: true, source: "Test account – pending" });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const [w] = await sql(`select balance, locked_balance from wallets where user_id=$1 and currency='USD'`, [res.body.user.id]);
  assert.deepEqual([w.balance, w.locked_balance], ["0.00000000", "100.00000000"]);
  const [tx] = await sql(`select status from transactions where id=$1`, [res.body.transactionId]);
  assert.equal(tx.status, "PENDING");
});

test("no balance, duplicates, missing source and non-admins", async () => {
  const admin = await makeUser("ADMIN");
  const email = fresh();
  const plain = await post(admin, "/admin/users", { firstName: "No", lastName: "Money", email });
  assert.equal(plain.status, 201);
  assert.equal(plain.body.openingBalance, null);
  assert.equal(plain.body.transactionId, null);
  assert.ok(plain.body.user.username, "username made from the email");
  assert.equal((await post(admin, "/admin/users", { firstName: "A", lastName: "B", email })).status, 409, "email taken");
  assert.equal((await post(admin, "/admin/users", { firstName: "A", lastName: "B", email: fresh(), username: plain.body.user.username })).status, 409, "username taken");
  assert.equal((await post(admin, "/admin/users", { firstName: "A", lastName: "B", email: fresh(), openingBalance: "50" })).status, 400, "source required");
  assert.equal((await post(admin, "/admin/users", { firstName: "A", lastName: "B", email: fresh(), openingBalance: "1.123456789", source: "x" })).status, 400, "max 8 decimals");
  assert.equal((await post(admin, "/admin/users", { firstName: "A", lastName: "B", email: "not-an-email" })).status, 400);
  const user = await makeUser();
  assert.equal((await post(user, "/admin/users", { firstName: "A", lastName: "B", email: fresh() })).status, 403);
});
