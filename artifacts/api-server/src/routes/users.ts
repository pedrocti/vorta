import { Router } from "express";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { mapUser } from "./auth";

const router = Router();

// PATCH /api/users/profile
router.patch("/profile", requireAuth, async (req, res) => {
  const { firstName, lastName, phoneNumber, country, address, dateOfBirth } = req.body;

  const updates: Partial<typeof usersTable.$inferInsert> = {};
  if (firstName !== undefined) updates.firstName = firstName;
  if (lastName !== undefined) updates.lastName = lastName;
  if (phoneNumber !== undefined) updates.phoneNumber = phoneNumber;
  if (country !== undefined) updates.country = country;
  if (address !== undefined) updates.address = address;
  if (dateOfBirth !== undefined) updates.dateOfBirth = dateOfBirth;

  const [updated] = await db
    .update(usersTable)
    .set(updates)
    .where(eq(usersTable.id, req.user!.userId))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  res.json(mapUser(updated));
});

export default router;
