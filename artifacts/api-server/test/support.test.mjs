// Support ticket tests against the built API and a throwaway local Postgres.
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
    env: { PATH: process.env.PATH, DATABASE_URL, JWT_SECRET: SECRET, PORT: String(PORT), LOG_LEVEL: "silent", SAVINGS_SCHEDULER: "off" },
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
async function req(user, method, path, body) {
  const res = await fetch(BASE + path, { method, headers: { "content-type": "application/json", authorization: `Bearer ${user.token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
const NEW = { category: "DEPOSIT", subject: "Deposit not showing", message: "I sent 50 USDT an hour ago and it is not in my account yet." };

test("a user opens a ticket and support replies, through to closed", async () => {
  const user = await makeUser();
  const admin = await makeUser("ADMIN");
  const created = await req(user, "POST", "/support/tickets", NEW);
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const t = created.body;
  assert.match(t.reference, /^VH-\d{6}$/);
  assert.equal(t.status, "OPEN");
  assert.equal(t.messages.length, 1);

  const queue = (await req(admin, "GET", "/admin/support/tickets?status=open")).body;
  assert.ok(queue.tickets.some((x) => x.id === t.id && x.user.email === user.email));

  // Support replies: the ticket waits on the user, who sees "VortaHive Support".
  const replied = await req(admin, "POST", `/admin/support/tickets/${t.id}/messages`, { body: "Thanks Ada, it was confirmed and is now in your account." });
  assert.equal(replied.body.status, "PENDING_USER");
  const seen = (await req(user, "GET", `/support/tickets/${t.id}`)).body;
  assert.equal(seen.messages.at(-1).authorName, "VortaHive Support");

  // The user replies: back to the support team.
  assert.equal((await req(user, "POST", `/support/tickets/${t.id}/messages`, { body: "Got it, thank you!" })).body.status, "OPEN");
  // Resolved, then a user reply reopens it.
  assert.equal((await req(admin, "POST", `/admin/support/tickets/${t.id}/messages`, { body: "Glad to help.", resolve: true })).body.status, "RESOLVED");
  assert.equal((await req(user, "POST", `/support/tickets/${t.id}/messages`, { body: "One more question about fees." })).body.status, "OPEN");

  // Closed by the user: no more replies from anyone.
  const closed = await req(user, "POST", `/support/tickets/${t.id}/close`);
  assert.equal(closed.body.status, "CLOSED");
  assert.equal((await req(user, "POST", `/support/tickets/${t.id}/messages`, { body: "hello?" })).status, 409);
  assert.equal((await req(admin, "POST", `/admin/support/tickets/${t.id}/messages`, { body: "hello" })).status, 409);
  const audit = await sql(`select action from audit_logs where target_id=$1 order by created_at`, [t.id]);
  assert.deepEqual(audit.map((a) => a.action), ["SUPPORT_REPLY", "SUPPORT_REPLY"]);
});

test("tickets are private and inputs are checked", async () => {
  const owner = await makeUser();
  const other = await makeUser();
  const t = (await req(owner, "POST", "/support/tickets", NEW)).body;
  assert.equal((await req(other, "GET", `/support/tickets/${t.id}`)).status, 404);
  assert.equal((await req(other, "POST", `/support/tickets/${t.id}/messages`, { body: "hi" })).status, 404);
  assert.ok(!(await req(other, "GET", "/support/tickets")).body.some((x) => x.id === t.id));
  assert.equal((await req(owner, "POST", "/support/tickets", { ...NEW, category: "NOPE" })).status, 400);
  assert.equal((await req(owner, "POST", "/support/tickets", { ...NEW, message: "short" })).status, 400);
  assert.equal((await req(owner, "GET", "/admin/support/tickets")).status, 403);
});

test("admins can change status, and a user can have at most 10 open tickets", async () => {
  const user = await makeUser();
  const admin = await makeUser("ADMIN");
  const first = (await req(user, "POST", "/support/tickets", NEW)).body;
  assert.equal((await req(admin, "POST", `/admin/support/tickets/${first.id}/status`, { status: "RESOLVED" })).body.status, "RESOLVED");
  assert.equal((await req(admin, "POST", `/admin/support/tickets/${first.id}/status`, { status: "BOGUS" })).status, 400);
  for (let i = 0; i < 10; i++) assert.equal((await req(user, "POST", "/support/tickets", NEW)).status, 201);
  assert.equal((await req(user, "POST", "/support/tickets", NEW)).status, 409);
});

test("audit logs record the visitor's real IP from Railway's proxy, and it can't be faked", async () => {
  const user = await makeUser();
  const admin = await makeUser("ADMIN");
  const t = (await req(user, "POST", "/support/tickets", NEW)).body;
  const call = (xff, status) => fetch(`${BASE}/admin/support/tickets/${t.id}/status`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${admin.token}`, "x-forwarded-for": xff },
    body: JSON.stringify({ status }),
  });
  // What Railway sends: the visitor's address, added by its proxy.
  assert.equal((await call("203.0.113.7", "PENDING_USER")).status, 200);
  // A visitor who sends their own X-Forwarded-For: Railway appends the real address after it.
  assert.equal((await call("1.1.1.1, 198.51.100.9", "RESOLVED")).status, 200);
  const ips = (await sql(`select ip_address from audit_logs where target_id=$1 and action='SUPPORT_STATUS' order by created_at`, [t.id])).map((r) => r.ip_address);
  assert.deepEqual(ips, ["203.0.113.7", "198.51.100.9"]);
});

test("plain-HTTP visits are sent to HTTPS, and HTTPS answers carry HSTS", async () => {
  const plain = await fetch(`${BASE}/healthz?x=1`, { redirect: "manual", headers: { "x-forwarded-proto": "http" } });
  assert.equal(plain.status, 301);
  assert.equal(plain.headers.get("location"), `https://127.0.0.1:${PORT}/api/healthz?x=1`);
  const secure = await fetch(`${BASE}/healthz`, { headers: { "x-forwarded-proto": "https" } });
  assert.equal(secure.status, 200);
  assert.match(secure.headers.get("strict-transport-security") ?? "", /max-age=\d+/);
  const direct = await fetch(`${BASE}/healthz`);
  assert.equal(direct.status, 200, "health checks without the header still work");
  assert.equal(direct.headers.get("strict-transport-security"), null);
});

test("website pages use clean addresses; old .html links redirect", async () => {
  const root = BASE.replace(/\/api$/, "");
  const get = (p) => fetch(root + p, { redirect: "manual" });
  for (const [old, clean] of [["/about.html", "/about"], ["/index.html", "/"], ["/savings.html", "/save-invest"], ["/open-account.html?type=business", "/open-account?type=business"]]) {
    const r = await get(old);
    assert.equal(r.status, 301, old);
    assert.equal(r.headers.get("location"), clean, old);
  }
  // Serving the pages needs the built website, which the CI test job doesn't build.
  const { existsSync } = await import("node:fs");
  if (!existsSync(new URL("../../vorta/dist/public/about.html", import.meta.url))) return;
  for (const [path, title] of [["/about", "About"], ["/personal", "Personal"], ["/login", "Log in"], ["/save-invest", "Save & Invest"], ["/open-account", ""]]) {
    const r = await get(path);
    assert.equal(r.status, 200, path);
    const html = await r.text();
    assert.match(html, /<html/i, path);
    if (title) assert.ok(html.includes(title), `${path} serves its page`);
    assert.ok(!/href="[a-z-]+\.html/.test(html), `${path} has no .html links`);
  }
  // The app's own routes are untouched.
  const app = await (await get("/savings")).text();
  assert.ok(!app.includes("Save & Invest | VortaHive"), "/savings is still the app");
  assert.equal((await get("/about/")).status, 200, "trailing slash works");
});
