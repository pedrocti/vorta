// Email through Resend's HTTPS API, against a local stand-in for api.resend.com.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

const DATABASE_URL = process.env.TEST_DATABASE_URL;
if (!DATABASE_URL) throw new Error("Set TEST_DATABASE_URL to a throwaway local database");
if (!["localhost", "127.0.0.1"].includes(new URL(DATABASE_URL).hostname)) throw new Error("TEST_DATABASE_URL must point at localhost");
const require = createRequire(new URL("../../../lib/db/package.json", import.meta.url));
const pg = require("pg");
const jwt = createRequire(import.meta.url)("jsonwebtoken");
const SECRET = "test-only-secret";
const PORT = 8936, FAKE_PORT = 8937;
const BASE = `http://127.0.0.1:${PORT}/api`;
const pool = new pg.Pool({ connectionString: DATABASE_URL });
const sql = async (t, p) => (await pool.query(t, p)).rows;
let server, fake;
const received = [];
let fakeReply = { status: 200, body: { id: "msg_1" } };

before(async () => {
  await sql(`delete from smtp_settings`);
  fake = createServer((req, res) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      received.push({ auth: req.headers.authorization, body: JSON.parse(data || "{}") });
      res.writeHead(fakeReply.status, { "content-type": "application/json" });
      res.end(JSON.stringify(fakeReply.body));
    });
  }).listen(FAKE_PORT);
  server = spawn("node", [fileURLToPath(new URL("../dist/index.mjs", import.meta.url))], {
    env: {
      PATH: process.env.PATH, DATABASE_URL, JWT_SECRET: SECRET, PORT: String(PORT), LOG_LEVEL: "silent",
      SAVINGS_SCHEDULER: "off", EMAIL_CREDENTIAL_KEY: "a-test-only-credential-key-of-32-plus-chars",
      RESEND_API_URL: `http://127.0.0.1:${FAKE_PORT}/emails`, APP_BASE_URL: "https://vortahive.example",
    },
    stdio: ["ignore", "ignore", "inherit"],
  });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${BASE}/healthz`)).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("API did not start");
});
after(async () => { server?.kill(); fake?.close(); await sql(`delete from smtp_settings`); await pool.end(); });

async function makeUser(role = "USER") {
  const id = randomUUID(); const email = `${id}@test.local`;
  await sql(`insert into users (id,email,first_name,last_name,username,password_hash,role) values ($1,$2,'Ada','Okoro',$1,'x',$3)`, [id, email, role]);
  return { id, email, token: jwt.sign({ userId: id, role, email }, SECRET) };
}
async function req(user, method, path, body) {
  const res = await fetch(BASE + path, { method, headers: { "content-type": "application/json", ...(user ? { authorization: `Bearer ${user.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : {}, raw: text };
}
const waitFor = async (n) => { for (let i = 0; i < 50 && received.length < n; i++) await new Promise((r) => setTimeout(r, 100)); };
const RESEND = { provider: "RESEND", fromAddress: "noreply@vortahive.example", fromName: "Vorta", enabled: true };

test("admin sets up Resend; the key is checked, stored encrypted and never returned", async () => {
  const admin = await makeUser("ADMIN");
  assert.equal((await req(admin, "GET", "/admin/smtp")).body.provider, "RESEND", "Resend is the default choice");
  assert.equal((await req(admin, "PUT", "/admin/smtp", { ...RESEND })).status, 400, "key required the first time");
  assert.equal((await req(admin, "PUT", "/admin/smtp", { ...RESEND, apiKey: "sk_wrong" })).status, 400, "not a Resend key");
  assert.equal((await req(admin, "PUT", "/admin/smtp", { ...RESEND, apiKey: "re_ok", fromAddress: "nope" })).status, 400, "bad from address");
  const saved = await req(admin, "PUT", "/admin/smtp", { ...RESEND, apiKey: "re_test_key_123" });
  assert.equal(saved.status, 200, saved.raw);
  assert.equal(saved.body.provider, "RESEND");
  assert.equal(saved.body.hasSecret, true);
  assert.ok(!saved.raw.includes("re_test_key_123"), "key not echoed");
  const [row] = await sql(`select provider, password_encrypted from smtp_settings`);
  assert.equal(row.provider, "RESEND");
  assert.ok(!row.password_encrypted.includes("re_test_key_123"), "key encrypted at rest");
  // Saving again without a key keeps it.
  assert.equal((await req(admin, "PUT", "/admin/smtp", { ...RESEND, fromName: "Vorta Team" })).status, 200);
  // Switching to SMTP needs that provider's own password.
  assert.equal((await req(admin, "PUT", "/admin/smtp", { provider: "SMTP", host: "smtp.x", port: 465, username: "u", fromAddress: "a@b.co", fromName: "V" })).status, 400);
});

test("test email and password reset go out through Resend", async () => {
  const admin = await makeUser("ADMIN");
  received.length = 0;
  const t = await req(admin, "POST", "/admin/smtp/test", { toAddress: "ops@vortahive.example" });
  assert.equal(t.body.success, true, t.raw);
  assert.equal(received.length, 1);
  assert.equal(received[0].auth, "Bearer re_test_key_123");
  assert.deepEqual(received[0].body.to, ["ops@vortahive.example"]);
  assert.match(received[0].body.from, /Vorta Team.*noreply@vortahive\.example/);
  assert.ok(received[0].body.subject && received[0].body.html && received[0].body.text);
  assert.equal((await req(admin, "GET", "/admin/smtp")).body.lastTestStatus, "success");

  const user = await makeUser();
  await req(null, "POST", "/auth/forgot-password", { email: user.email });
  await waitFor(2);
  const reset = received[1];
  assert.ok(reset, "reset email sent");
  assert.deepEqual(reset.body.to, [user.email]);
  assert.match(reset.body.html, /https:\/\/vortahive\.example\/reset-password\?token=rst/);
});

test("Resend's error message reaches the admin", async () => {
  const admin = await makeUser("ADMIN");
  fakeReply = { status: 403, body: { statusCode: 403, name: "validation_error", message: "The vortahive.example domain is not verified." } };
  const t = await req(admin, "POST", "/admin/smtp/test", { toAddress: "ops@vortahive.example" });
  fakeReply = { status: 200, body: { id: "msg_2" } };
  assert.equal(t.body.success, false);
  assert.match(t.body.message, /Resend 403: The vortahive\.example domain is not verified/);
  assert.match((await req(admin, "GET", "/admin/smtp")).body.lastTestStatus, /not verified/);
});

test("Email Templates lists every email, previews it and sends a sample", async () => {
  const admin = await makeUser("ADMIN");
  const user = await makeUser();
  assert.equal((await req(user, "GET", "/admin/email-templates")).status, 403, "admins only");

  const { body } = await req(admin, "GET", "/admin/email-templates");
  const { readdirSync } = await import("node:fs");
  const files = readdirSync(new URL("../../../lib/email/src/templates/", import.meta.url))
    .filter((f) => f.endsWith(".ts") && !f.startsWith("_") && f !== "index.ts").map((f) => f.replace(/\.ts$/, "")).sort();
  assert.deepEqual(body.templates.map((t) => t.key).sort(), files, "every template file is listed once");
  for (const t of body.templates) {
    assert.ok(t.name && t.trigger && t.subject && ["USER", "ADMIN"].includes(t.audience), t.key);
  }

  const one = await req(admin, "GET", "/admin/email-templates/passwordResetUser");
  assert.equal(one.status, 200);
  assert.match(one.body.html, /reset-password\?token=rst_sample/);
  assert.ok(one.body.text.length > 20);
  assert.equal((await req(admin, "GET", "/admin/email-templates/nope")).status, 404);

  received.length = 0;
  const sent = await req(admin, "POST", "/admin/email-templates/loanStatusUser/send-test", { toAddress: "me@vortahive.example" });
  assert.equal(sent.body.success, true, sent.raw);
  assert.deepEqual(received[0].body.to, ["me@vortahive.example"]);
  assert.equal((await req(admin, "POST", "/admin/email-templates/loanStatusUser/send-test", { toAddress: "bad" })).status, 400);
});
