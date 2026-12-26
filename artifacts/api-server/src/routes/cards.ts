import { Router } from "express";
import { db } from "@workspace/db";
import { cardApplicationsTable, usersTable } from "@workspace/db";
import { eq, and, desc, inArray } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { generateId } from "../lib/id";
import { sendEmail } from "@workspace/email";
import { appBaseUrl } from "../lib/appUrl";

const router = Router();

function mapCard(c: typeof cardApplicationsTable.$inferSelect) {
  return {
    id: c.id,
    userId: c.userId,
    cardholderName: c.cardholderName,
    shippingAddress: c.shippingAddress,
    pinPreference: c.pinPreference,
    status: c.status,
    cardBrand: c.cardBrand,
    cardLast4: c.cardLast4,
    cardExpiry: c.cardExpiry,
    // Note: partnerCardId is intentionally NOT exposed to users
    reviewedAt: c.reviewedAt?.toISOString() ?? null,
    declineReason: c.declineReason,
    shippedAt: c.shippedAt?.toISOString() ?? null,
    activatedAt: c.activatedAt?.toISOString() ?? null,
    suspendedAt: c.suspendedAt?.toISOString() ?? null,
    suspensionReason: c.suspensionReason,
    closedAt: c.closedAt?.toISOString() ?? null,
    closureReason: c.closureReason,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

// GET /api/cards — list user's own applications (all statuses)
router.get("/", requireAuth, async (req, res) => {
  const rows = await db
    .select()
    .from(cardApplicationsTable)
    .where(eq(cardApplicationsTable.userId, req.user!.userId))
    .orderBy(desc(cardApplicationsTable.createdAt));
  res.json(rows.map(mapCard));
});

// POST /api/cards — user submits new application
router.post("/", requireAuth, async (req, res) => {
  const { cardholderName, shippingAddress, pinPreference } = req.body as {
    cardholderName?: string;
    shippingAddress?: unknown;
    pinPreference?: string;
  };

  if (!cardholderName || typeof cardholderName !== "string" || cardholderName.trim().length < 2) {
    res.status(400).json({ error: "Cardholder name is required (min 2 characters)" });
    return;
  }
  if (cardholderName.trim().length > 26) {
    res.status(400).json({ error: "Cardholder name too long (max 26 characters for card embossing)" });
    return;
  }
  if (!shippingAddress || typeof shippingAddress !== "object") {
    res.status(400).json({ error: "Shipping address is required" });
    return;
  }
  const addr = shippingAddress as Record<string, unknown>;
  if (!addr.line1 || !addr.city || !addr.country) {
    res.status(400).json({ error: "Shipping address requires line1, city, and country" });
    return;
  }

  // Check for existing PENDING or active card — one card per user for MVP
  const existing = await db
    .select()
    .from(cardApplicationsTable)
    .where(and(
      eq(cardApplicationsTable.userId, req.user!.userId),
    ));
  const blockingStatuses = ["PENDING", "APPROVED", "SHIPPED", "ACTIVE", "SUSPENDED"];
  const blocked = existing.find((c) => blockingStatuses.includes(c.status));
  if (blocked) {
    res.status(409).json({ error: "You already have an active or pending card application" });
    return;
  }

  const [created] = await db.insert(cardApplicationsTable).values({
    id: generateId("card"),
    userId: req.user!.userId,
    cardholderName: cardholderName.trim(),
    shippingAddress: shippingAddress,
    pinPreference: pinPreference?.trim() || null,
    status: "PENDING",
  }).returning();

  void (async () => {
    try {
      const admins = await db
        .select({ email: usersTable.email })
        .from(usersTable)
        .where(and(inArray(usersTable.role, ["ADMIN", "SUPER_ADMIN"]), eq(usersTable.isActive, true)));
      const [applyingUser] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.userId)).limit(1);
      const adminUrl = `${appBaseUrl()}/admin/cards/${created.id}`;
      for (const admin of admins) {
        await sendEmail(
          "cardApplicationAdmin",
          admin.email,
          {
            userName: applyingUser ? `${applyingUser.firstName} ${applyingUser.lastName}`.trim() : req.user!.email,
            userEmail: applyingUser?.email ?? req.user!.email,
            cardholderName: created.cardholderName,
            submittedAt: new Date(),
            adminUrl,
          },
        );
      }
    } catch (err) {
      req.log.error({ err, cardId: created.id }, "Failed to send card application admin notification");
    }
  })();

  res.status(201).json(mapCard(created));
});

// POST /api/cards/:id/report-lost — user reports card lost/stolen (suspends it)
router.post("/:id/report-lost", requireAuth, async (req, res) => {
  const id = req.params["id"] as string;
  const [card] = await db
    .select()
    .from(cardApplicationsTable)
    .where(and(
      eq(cardApplicationsTable.id, id),
      eq(cardApplicationsTable.userId, req.user!.userId),
    ))
    .limit(1);
  if (!card) { res.status(404).json({ error: "Card not found" }); return; }
  if (!["ACTIVE", "SHIPPED"].includes(card.status)) {
    res.status(409).json({ error: `Cannot report card in status ${card.status}` });
    return;
  }
  await db.update(cardApplicationsTable).set({
    status: "SUSPENDED",
    suspendedAt: new Date(),
    suspensionReason: "Reported lost/stolen by user",
  }).where(eq(cardApplicationsTable.id, id));

  res.json({ success: true, message: "Card suspended. Contact support to arrange replacement." });
});

export { mapCard };
export default router;
