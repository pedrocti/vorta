// Payment links: admin creates, client pays via /pay/:code, admin confirms.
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
const PORT = 8936;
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

async function req(user, method, path, body) {
  const res = await fetch(BASE + path, { method, headers: { "content-type": "application/json", ...(user ? { authorization: `Bearer ${user.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
const CRYPTO = { title: "Flight booking: Lagos → London", amount: "850.50", currency: "USDT", method: "CRYPTO", cryptoAsset: "usdt", cryptoNetwork: "TRC20", cryptoAddress: "TJKw77zcCFsU7jtCtP1d9ngAy4yughPoC5", expiresInMinutes: 60 };

test("full lifecycle: create, client views and submits, admin confirms", async () => {
  const admin = await makeUser("ADMIN");
  const client = await makeUser();
  const made = await req(admin, "POST", "/admin/payment-links", { ...CRYPTO, userId: client.id, sendEmail: false });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const link = made.body;
  assert.match(link.reference, /^PL-\d{6}$/);
  assert.match(link.payUrl, /^https:\/\/vortahive\.example\/pay\/[A-Za-z0-9_-]{22}$/);
  assert.equal(link.clientName, "Ada Okoro", "name taken from the account");
  assert.equal(link.clientEmail, client.email);
  assert.equal(link.cryptoAsset, "USDT");
  assert.equal(link.status, "ACTIVE");

  // Public page: no login, no internal ids or email.
  const pub = await req(null, "GET", `/pay/${link.code}`);
  assert.equal(pub.status, 200);
  assert.equal(pub.body.amount, "850.5");
  assert.equal(pub.body.crypto.address, CRYPTO.cryptoAddress);
  assert.match(pub.body.crypto.qr, /^data:image\/png;base64,/);
  assert.equal(pub.body.id, undefined);
  assert.equal(pub.body.clientEmail, undefined);

  // It shows on the client's account.
  const mine = await req(client, "GET", "/payment-links/mine");
  assert.equal(mine.body.links.length, 1);
  assert.equal(mine.body.links[0].reference, link.reference);

  assert.equal((await req(null, "POST", `/pay/${link.code}/submit`, { reference: "" })).status, 400);
  const sub = await req(null, "POST", `/pay/${link.code}/submit`, { reference: "0xabc123txhash", note: "Sent from Binance" });
  assert.equal(sub.status, 200);
  assert.equal(sub.body.status, "SUBMITTED");
  assert.equal((await req(null, "POST", `/pay/${link.code}/submit`, { reference: "again" })).status, 409, "only once");
  assert.equal((await req(admin, "PATCH", `/admin/payment-links/${link.id}`, { amount: "1", reason: "typo" })).status, 409, "no edits after submit");

  const conf = await req(admin, "POST", `/admin/payment-links/${link.id}/confirm`, { note: "Seen on Tronscan" });
  assert.equal(conf.status, 200);
  assert.equal(conf.body.status, "CONFIRMED");
  const detail = await req(admin, "GET", `/admin/payment-links/${link.id}`);
  assert.deepEqual(detail.body.history.map((h) => h.action), ["PAYMENT_LINK_CONFIRM", "PAYMENT_LINK_CREATE"]);
  // Confirming records the payment only; no balance moves.
  const [w] = await sql(`select count(*)::int as n from transactions where user_id=$1`, [client.id]);
  assert.equal(w.n, 0);
});

test("merchant pay, edit with a reason, reopen a bad reference, cancel", async () => {
  const admin = await makeUser("ADMIN");
  const made = await req(admin, "POST", "/admin/payment-links", {
    title: "Event tickets", amount: "120", currency: "USD", method: "MERCHANT", clientName: "Walk-in Client",
    merchantName: "Sky Merchants", paymentDetails: "Pay to Sky Merchants\nAccount: 1234567890", expiresInMinutes: 30,
  });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const id = made.body.id;
  assert.equal(made.body.cryptoAddress, null);

  assert.equal((await req(admin, "PATCH", `/admin/payment-links/${id}`, { amount: "150" })).status, 400, "reason required");
  const ed = await req(admin, "PATCH", `/admin/payment-links/${id}`, { amount: "150", expiresInMinutes: 1440, reason: "Price went up" });
  assert.equal(ed.status, 200, JSON.stringify(ed.body));
  assert.equal(ed.body.amount, "150");
  assert.equal(ed.body.editCount, 1);
  // Switching to crypto needs crypto details, and clears the merchant ones.
  assert.equal((await req(admin, "PATCH", `/admin/payment-links/${id}`, { method: "CRYPTO", reason: "switch" })).status, 400);
  const sw = await req(admin, "PATCH", `/admin/payment-links/${id}`, { method: "CRYPTO", cryptoAsset: "BTC", cryptoAddress: "bc1q6ggnk4wgc7ases0ujpu97e4ttjhvghhq7us508", reason: "client prefers BTC" });
  assert.equal(sw.status, 200);
  assert.equal(sw.body.merchantName, null);
  assert.equal(sw.body.paymentDetails, null);

  const code = made.body.code;
  await req(null, "POST", `/pay/${code}/submit`, { reference: "fake-ref" });
  const re = await req(admin, "POST", `/admin/payment-links/${id}/reopen`, { reason: "Reference not found on chain" });
  assert.equal(re.body.status, "ACTIVE");
  assert.equal(re.body.payerReference, null);
  const can = await req(admin, "POST", `/admin/payment-links/${id}/cancel`, { reason: "Client withdrew" });
  assert.equal(can.body.status, "CANCELLED");
  assert.equal((await req(null, "POST", `/pay/${code}/submit`, { reference: "late" })).status, 409);
});

test("expired links can't be paid; validation; access rules", async () => {
  const admin = await makeUser("ADMIN");
  const made = await req(admin, "POST", "/admin/payment-links", { ...CRYPTO, clientName: "Someone" });
  await sql(`update payment_links set expires_at = now() - interval '1 minute' where id=$1`, [made.body.id]);
  const pub = await req(null, "GET", `/pay/${made.body.code}`);
  assert.equal(pub.body.status, "EXPIRED");
  assert.equal((await req(null, "POST", `/pay/${made.body.code}/submit`, { reference: "x123" })).status, 409);
  const list = await req(admin, "GET", "/admin/payment-links?status=expired");
  assert.ok(list.body.links.some((l) => l.id === made.body.id));

  const bad = (extra) => req(admin, "POST", "/admin/payment-links", { ...CRYPTO, clientName: "X", ...extra });
  assert.equal((await bad({ currency: "NGN" })).status, 400, "no naira");
  assert.equal((await bad({ amount: "0" })).status, 400);
  assert.equal((await bad({ expiresInMinutes: 4 })).status, 400, "5 minutes minimum");
  assert.equal((await bad({ expiresInMinutes: 12 * 7 * 24 * 60 + 1 })).status, 400, "12 weeks maximum");
  assert.equal((await bad({ cryptoAddress: "short" })).status, 400);
  assert.equal((await req(admin, "POST", "/admin/payment-links", { ...CRYPTO })).status, 400, "client name needed without an account");

  assert.equal((await req(null, "GET", "/pay/not-a-real-code-123456")).status, 404);
  const user = await makeUser();
  assert.equal((await req(user, "GET", "/admin/payment-links")).status, 403);
  assert.equal((await req(user, "POST", "/admin/payment-links", CRYPTO)).status, 403);
  assert.equal((await req(null, "GET", "/payment-links/mine")).status, 401);
});
