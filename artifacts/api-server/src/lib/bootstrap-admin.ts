import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { hashPassword, validatePassword } from "./auth";
import { generateId } from "./id";
import { logger } from "./logger";

// Creates a new admin from NEW_ADMIN_EMAIL and NEW_ADMIN_PASSWORD on startup.
// It never changes an existing account, so restarts are harmless.
export async function bootstrapAdmin(): Promise<void> {
  const email = process.env["NEW_ADMIN_EMAIL"]?.trim().toLowerCase();
  const password = process.env["NEW_ADMIN_PASSWORD"];
  if (!email || !password) return;

  const passwordError = validatePassword(password);
  if (passwordError) {
    logger.warn(`Admin not created: ${passwordError}`);
    return;
  }

  const [existing] = await db.select({ role: usersTable.role }).from(usersTable).where(eq(usersTable.email, email)).limit(1);
  if (existing) {
    logger.warn({ role: existing.role }, "Admin not created: an account with NEW_ADMIN_EMAIL already exists");
    return;
  }

  const id = generateId("usr");
  await db.insert(usersTable).values({
    id,
    email,
    passwordHash: await hashPassword(password),
    username: `admin_${id.slice(-8)}`,
    firstName: "Admin",
    lastName: "User",
    role: "SUPER_ADMIN",
  });
  logger.info("Admin account created; remove NEW_ADMIN_PASSWORD from the service variables");
}
