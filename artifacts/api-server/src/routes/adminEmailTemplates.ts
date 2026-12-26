// Every email Vorta sends, for admins to review.
//   GET  /api/admin/email-templates             list: name, when, who, subject
//   GET  /api/admin/email-templates/:key        one email rendered with sample data
//   POST /api/admin/email-templates/:key/send-test { toAddress }  send that sample
import { Router } from "express";
import { EMAIL_CATALOG, renderCatalogEntry, sendEmail, type CatalogEntry } from "@workspace/email";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";
import { HttpError } from "../lib/money";
import { db, auditLogsTable } from "@workspace/db";
import { generateId } from "../lib/id";

const router = Router();
router.use(requireAuth, requireAdmin);

function summary(e: CatalogEntry) {
  const { subject } = renderCatalogEntry(e);
  return { key: e.key, name: e.name, area: e.area, audience: e.audience, trigger: e.trigger, file: e.file, subject };
}

function find(key: string) {
  const e = EMAIL_CATALOG.find((x) => x.key === key);
  if (!e) throw new HttpError(404, "No email with that name");
  return e;
}

router.get("/", (_req, res) => {
  res.json({ templates: EMAIL_CATALOG.map(summary) });
});

router.get("/:key", (req, res) => {
  const e = find(req.params.key);
  const r = renderCatalogEntry(e);
  res.json({ ...summary(e), html: r.html, text: r.text });
});

router.post("/:key/send-test", async (req, res) => {
  const e = find(req.params.key);
  const to = String((req.body as { toAddress?: string })?.toAddress ?? "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new HttpError(400, "Enter a valid email address");
  const result = await sendEmail(e.key, to, e.sample as never, req.log);
  await db.insert(auditLogsTable).values({
    id: generateId("aud"), adminId: req.user!.userId, action: "SEND_TEMPLATE_TEST", targetType: "email_template", targetId: e.key,
    ipAddress: req.ip || "unknown", userAgent: req.headers["user-agent"] ?? null, beforeState: null, afterState: { to, success: result.success },
  });
  res.json({ success: result.success, message: result.success ? `Sample "${e.name}" sent to ${to}` : (result.error ?? "Send failed") });
});

export default router;
