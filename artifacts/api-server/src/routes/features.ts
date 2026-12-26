// Service on/off switches.
//   GET /api/features                  { loans: true, ... } — any signed-in user
//   GET /api/admin/features            list with labels and who changed them last
//   PUT /api/admin/features/:key       { enabled } — audited
import { Router } from "express";
import { db, platformFeaturesTable, auditLogsTable, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";
import { HttpError } from "../lib/money";
import { generateId } from "../lib/id";
import { FEATURES, allFeatures, isFeatureKey, type FeatureKey } from "../lib/features";

export const featuresRouter = Router();
featuresRouter.get("/", requireAuth, async (_req, res) => {
  res.json(await allFeatures());
});

export const adminFeaturesRouter = Router();
adminFeaturesRouter.use(requireAuth, requireAdmin);

async function list() {
  const rows = await db
    .select({ f: platformFeaturesTable, firstName: usersTable.firstName, lastName: usersTable.lastName })
    .from(platformFeaturesTable)
    .leftJoin(usersTable, eq(usersTable.id, platformFeaturesTable.updatedBy));
  return (Object.keys(FEATURES) as FeatureKey[]).map((key) => {
    const r = rows.find((x) => x.f.key === key);
    return {
      key,
      label: FEATURES[key].label,
      enabled: r?.f.enabled ?? FEATURES[key].default,
      updatedAt: r?.f.updatedAt.toISOString() ?? null,
      updatedBy: r ? `${r.firstName ?? ""} ${r.lastName ?? ""}`.trim() || null : null,
    };
  });
}

adminFeaturesRouter.get("/", async (_req, res) => {
  res.json({ features: await list() });
});

adminFeaturesRouter.put("/:key", async (req, res) => {
  const key = req.params.key;
  if (!isFeatureKey(key)) throw new HttpError(404, "Unknown feature");
  const enabled = (req.body as { enabled?: unknown })?.enabled;
  if (typeof enabled !== "boolean") throw new HttpError(400, "enabled must be true or false");
  const before = (await list()).find((f) => f.key === key)!.enabled;
  await db.transaction(async (tx) => {
    await tx.insert(platformFeaturesTable)
      .values({ key, enabled, updatedBy: req.user!.userId, updatedAt: new Date() })
      .onConflictDoUpdate({ target: platformFeaturesTable.key, set: { enabled, updatedBy: req.user!.userId, updatedAt: new Date() } });
    await tx.insert(auditLogsTable).values({
      id: generateId("aud"), adminId: req.user!.userId, action: enabled ? "FEATURE_ON" : "FEATURE_OFF", targetType: "feature", targetId: key,
      ipAddress: req.ip || "unknown", userAgent: req.headers["user-agent"] ?? null, beforeState: { enabled: before }, afterState: { enabled },
    });
  });
  res.json({ features: await list() });
});
