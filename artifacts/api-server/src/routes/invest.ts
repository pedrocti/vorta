import { Router } from "express";
import { db } from "@workspace/db";
import { investPartnersTable } from "@workspace/db";
import { eq, asc } from "drizzle-orm";

const router = Router();

function mapPartner(p: typeof investPartnersTable.$inferSelect) {
  return {
    id: p.id,
    name: p.name,
    logoUrl: p.logoUrl,
    category: p.category,
    description: p.description,
    ctaLabel: p.ctaLabel,
    ctaUrl: p.ctaUrl,
    displayOrder: p.displayOrder,
    isActive: p.isActive,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

// GET /api/invest/partners — public, only active partners, ordered
router.get("/partners", async (_req, res) => {
  const rows = await db
    .select()
    .from(investPartnersTable)
    .where(eq(investPartnersTable.isActive, true))
    .orderBy(asc(investPartnersTable.displayOrder), asc(investPartnersTable.name));
  res.json(rows.map(mapPartner));
});

export { mapPartner };
export default router;
