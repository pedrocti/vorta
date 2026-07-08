import { Router } from "express";
import { db } from "@workspace/db";
import { feeScheduleTable } from "@workspace/db";
import { eq, asc } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";

const router = Router();

export function mapFee(row: typeof feeScheduleTable.$inferSelect) {
  return {
    key: row.key,
    label: row.label,
    category: row.category,
    percentageRate: row.percentageRate,
    enabled: row.enabled,
    description: row.description,
    lastUpdatedAt: row.lastUpdatedAt.toISOString(),
  };
}

// GET /api/fees — public read (any authenticated user)
router.get("/", requireAuth, async (_req, res) => {
  const rows = await db
    .select()
    .from(feeScheduleTable)
    .where(eq(feeScheduleTable.enabled, true))
    .orderBy(asc(feeScheduleTable.category), asc(feeScheduleTable.key));
  res.json(rows.map(mapFee));
});

export default router;
