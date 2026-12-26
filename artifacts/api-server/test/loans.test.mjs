// Loan applications: users apply, admins review; nothing lends money.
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
const PERSONAL = { loanType: "PERSONAL", amount: "50,000", termMonths: 12, purpose: "School fees for my two children", employmentStatus: "employed", monthlyIncomeBand: "3K_5K", preferredContact: "EMAIL", acceptTerms: true };
const BUSINESS = { loanType: "BUSINESS", amount: "750000", termMonths: 24, purpose: "Buy stock for the new shop branch", businessName: "Okoro Motors Ltd", businessRegistration: "RC123456", businessYears: "1_3", monthlyRevenueBand: "20K_50K", preferredContact: "PHONE", contactPhone: "+1 512 555 0100", acceptTerms: true };

test("personal and business applications, then admin review", async () => {
  const user = await makeUser();
  const admin = await makeUser("ADMIN");
  const p = await req(user, "POST", "/loans/applications", PERSONAL);
  assert.equal(p.status, 201, JSON.stringify(p.body));
  assert.match(p.body.reference, /^LN-\d{6}$/);
  assert.equal(p.body.amount, "50000.00");
  assert.equal(p.body.status, "SUBMITTED");
  assert.equal(p.body.employmentStatus, "EMPLOYED");
  assert.equal(p.body.adminNote, undefined, "internal notes never go to the user");
  const bz = await req(user, "POST", "/loans/applications", BUSINESS);
  assert.equal(bz.status, 201, JSON.stringify(bz.body));
  assert.equal(bz.body.businessName, "Okoro Motors Ltd");
  assert.equal(bz.body.employmentStatus, null);
  // Only two open at a time.
  assert.equal((await req(user, "POST", "/loans/applications", PERSONAL)).status, 409);

  const mine = await req(user, "GET", "/loans/applications");
  assert.equal(mine.body.applications.length, 2);

  const list = await req(admin, "GET", "/admin/loans");
  assert.ok(list.body.applications.some((a) => a.id === p.body.id));
  assert.equal((await req(admin, "POST", `/admin/loans/${p.body.id}/status`, { status: "DECLINED" })).status, 400, "decline needs a reason");
  const st = await req(admin, "POST", `/admin/loans/${p.body.id}/status`, { status: "CONTACTED", userNote: "We'll call you tomorrow", adminNote: "Looks strong" });
  assert.equal(st.status, 200);
  assert.equal(st.body.status, "CONTACTED");
  const seen = await req(user, "GET", `/loans/applications/${p.body.id}`);
  assert.equal(seen.body.userNote, "We'll call you tomorrow");
  assert.equal(seen.body.adminNote, undefined);
  const detail = await req(admin, "GET", `/admin/loans/${p.body.id}`);
  assert.equal(detail.body.adminNote, "Looks strong");
  assert.deepEqual(detail.body.history.map((h) => h.action), ["LOAN_STATUS"]);
  // No money moves.
  const [t] = await sql(`select count(*)::int as n from transactions where user_id=$1`, [user.id]);
  assert.equal(t.n, 0);

  // Withdraw, then admins can't change it.
  const w = await req(user, "POST", `/loans/applications/${bz.body.id}/withdraw`);
  assert.equal(w.body.status, "WITHDRAWN");
  assert.equal((await req(admin, "POST", `/admin/loans/${bz.body.id}/status`, { status: "APPROVED" })).status, 409);
});

test("validation and access", async () => {
  const user = await makeUser();
  const other = await makeUser();
  const bad = (extra) => req(user, "POST", "/loans/applications", { ...PERSONAL, ...extra });
  assert.equal((await bad({ acceptTerms: false })).status, 400, "terms must be accepted");
  assert.equal((await bad({ amount: "49999" })).status, 400, "below the $50,000 minimum");
  assert.equal((await bad({ amount: "1000001" })).status, 400, "above the personal maximum");
  assert.equal((await bad({ termMonths: 0 })).status, 400);
  assert.equal((await bad({ purpose: "cash" })).status, 400, "purpose needs a few words");
  assert.equal((await bad({ employmentStatus: "" })).status, 400);
  assert.equal((await bad({ preferredContact: "PHONE" })).status, 400, "phone needed to call");
  assert.equal((await bad({ preferredContact: "WHATSAPP", contactPhone: "+1 512 555 0100" })).status, 400, "only email or call");
  assert.equal((await req(user, "POST", "/loans/applications", { ...BUSINESS, businessName: "" })).status, 400);
  assert.equal((await req(user, "POST", "/loans/applications", { ...BUSINESS, amount: "499999" })).status, 400, "below the $500,000 business minimum");
  const ok = await req(user, "POST", "/loans/applications", PERSONAL);
  assert.equal((await req(other, "GET", `/loans/applications/${ok.body.id}`)).status, 404, "can't see someone else's");
  assert.equal((await req(user, "GET", "/admin/loans")).status, 403);
  assert.equal((await req(null, "POST", "/loans/applications", PERSONAL)).status, 401);
});

test("admin can switch Loans off and on for users", async () => {
  await sql(`delete from platform_features`);
  const admin = await makeUser("ADMIN");
  const user = await makeUser();
  assert.deepEqual((await req(user, "GET", "/features")).body, { loans: true }, "on by default");

  const app = await req(user, "POST", "/loans/applications", PERSONAL);
  assert.equal(app.status, 201);

  assert.equal((await req(user, "PUT", "/admin/features/loans", { enabled: false })).status, 403, "admins only");
  assert.equal((await req(admin, "PUT", "/admin/features/nope", { enabled: false })).status, 404);
  assert.equal((await req(admin, "PUT", "/admin/features/loans", { enabled: "no" })).status, 400);
  const off = await req(admin, "PUT", "/admin/features/loans", { enabled: false });
  assert.equal(off.status, 200);
  assert.equal(off.body.features.find((f) => f.key === "loans").enabled, false);
  assert.ok(off.body.features[0].updatedBy, "shows who changed it");

  assert.deepEqual((await req(user, "GET", "/features")).body, { loans: false });
  const blocked = await req(user, "POST", "/loans/applications", PERSONAL);
  assert.equal(blocked.status, 403, "no new applications while off");
  assert.match(blocked.body.error, /aren't available/);
  assert.equal((await req(user, "GET", `/loans/applications/${app.body.id}`)).status, 200, "existing application still viewable");
  assert.equal((await req(admin, "GET", `/admin/loans/${app.body.id}`)).status, 200, "admins can still review");

  const [audit] = await sql(`select action, before_state, after_state from audit_logs where target_type='feature' and target_id='loans' order by created_at desc limit 1`);
  assert.equal(audit.action, "FEATURE_OFF");

  await req(admin, "PUT", "/admin/features/loans", { enabled: true });
  assert.equal((await req(user, "POST", "/loans/applications", { ...PERSONAL })).status, 201, "open again");
  await sql(`delete from platform_features`);
});
