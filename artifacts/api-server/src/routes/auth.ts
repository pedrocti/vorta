import { Router } from "express";
import { db } from "@workspace/db";
import { sendEmail } from "@workspace/email";
import {
  usersTable,
  walletsTable,
  passwordResetTokensTable,
} from "@workspace/db";
import { eq, and, inArray } from "drizzle-orm";
import speakeasy from "speakeasy";
import QRCode from "qrcode";
import { generateId } from "../lib/id";
import type { Tx } from "../lib/money";
import { usdAccountingOn } from "../lib/usd";
import {
  hashPassword,
  verifyPassword,
  validatePassword,
  signToken,
  signTwoFactorToken,
  verifyToken,
  isRateLimited,
  recordFailedLoginAttempt,
  resetRateLimit,
} from "../lib/auth";
import { requireAuth, requireTwoFactorStep } from "../middlewares/requireAuth";

const router = Router();

const LEGACY_CURRENCIES = ["USDT", "EUR", "USD", "GBP"] as const;

// New users get one USD wallet once USD accounting is on, and the four legacy
// wallets until then. Runs in the same transaction that creates the user.
export async function createUserWallets(tx: Tx, userId: string) {
  const currencies = usdAccountingOn() ? (["USD"] as const) : LEGACY_CURRENCIES;
  for (const currency of currencies) {
    await tx.insert(walletsTable).values({
      id: generateId("wal"),
      userId,
      currency,
      balance: "0",
      lockedBalance: "0",
    });
  }
}

function mapUser(user: typeof usersTable.$inferSelect) {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    firstName: user.firstName,
    lastName: user.lastName,
    phoneNumber: user.phoneNumber ?? null,
    country: user.country ?? null,
    address: user.address ?? null,
    dateOfBirth: user.dateOfBirth ?? null,
    profileImage: user.profileImage ?? null,
    role: user.role,
    kycStatus: user.kycStatus,
    kycTier: user.kycTier,
    twoFactorEnabled: user.twoFactorEnabled,
    isActive: user.isActive,
    isSuspended: user.isSuspended,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}

// POST /api/auth/register
router.post("/register", async (req, res) => {
  const { email, password, firstName, lastName, username, phoneNumber, country, dateOfBirth } = req.body;

  if (!email || !password || !firstName || !lastName || !username) {
    res.status(400).json({ error: "Missing required fields" });
    return;
  }

  const passwordError = validatePassword(password);
  if (passwordError) {
    res.status(400).json({ error: passwordError });
    return;
  }

  const existing = await db.select().from(usersTable).where(eq(usersTable.email, email.toLowerCase())).limit(1);
  if (existing.length > 0) {
    res.status(409).json({ error: "Email already in use" });
    return;
  }

  const existingUsername = await db.select().from(usersTable).where(eq(usersTable.username, username)).limit(1);
  if (existingUsername.length > 0) {
    res.status(409).json({ error: "Username already taken" });
    return;
  }

  const passwordHash = await hashPassword(password);
  const userId = generateId("usr");

  const user = await db.transaction(async (tx) => {
    const [created] = await tx.insert(usersTable).values({
      id: userId,
      email: email.toLowerCase(),
      passwordHash,
      username,
      firstName,
      lastName,
      phoneNumber: phoneNumber || null,
      country: country || null,
      dateOfBirth: dateOfBirth || null,
    }).returning();
    await createUserWallets(tx, userId);
    return created!;
  });

  const token = signToken({ userId: user.id, role: user.role, email: user.email });

  void (async () => {
    try {
      const admins = await db
        .select({ email: usersTable.email })
        .from(usersTable)
        .where(and(inArray(usersTable.role, ["ADMIN", "SUPER_ADMIN"]), eq(usersTable.isActive, true)));
      const adminUrl = `${process.env["APP_BASE_URL"] ?? ""}/admin/users`;
      for (const admin of admins) {
        await sendEmail(
          "newSignupAdmin",
          admin.email,
          { userName: `${user.firstName} ${user.lastName}`.trim(), userEmail: user.email, signupAt: new Date(), adminUrl },
        );
      }
    } catch (err) {
      req.log.error({ err, userId: user.id }, "Failed to send new signup admin notification");
    }
  })();

  res.status(201).json({ user: mapUser(user), token, requiresTwoFactor: false, tempToken: null });
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  const ip = req.ip || "unknown";

  if (isRateLimited(ip)) {
    res.status(429).json({ error: "Too many failed login attempts. Try again in 15 minutes." });
    return;
  }

  const { email, password, rememberMe } = req.body;

  if (!email || !password) {
    res.status(400).json({ error: "Email and password required" });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email.toLowerCase())).limit(1);

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    recordFailedLoginAttempt(ip);
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  if (!user.isActive) {
    res.status(401).json({ error: "Account is deactivated" });
    return;
  }

  if (user.isSuspended) {
    res.status(401).json({ error: "Account is suspended" });
    return;
  }

  resetRateLimit(ip);

  await db.update(usersTable).set({ lastLoginAt: new Date() }).where(eq(usersTable.id, user.id));

  if (user.twoFactorEnabled) {
    const tempToken = signTwoFactorToken({ userId: user.id, role: user.role, email: user.email });
    res.json({ user: mapUser(user), token: tempToken, requiresTwoFactor: true, tempToken });
    return;
  }

  const token = signToken({ userId: user.id, role: user.role, email: user.email }, rememberMe);
  res.json({ user: mapUser(user), token, requiresTwoFactor: false, tempToken: null });
});

// POST /api/auth/logout
router.post("/logout", requireAuth, async (_req, res) => {
  res.json({ success: true, message: "Logged out" });
});

// GET /api/auth/me
router.get("/me", requireAuth, async (req, res) => {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.userId)).limit(1);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json(mapUser(user));
});

// POST /api/auth/forgot-password
router.post("/forgot-password", async (req, res) => {
  const { email } = req.body;
  // Silently succeed even if email doesn't exist (security best practice)
  if (email) {
    const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email.toLowerCase())).limit(1);
    if (user) {
      // In production, send email. For now, log to console.
      const tokenId = generateId("rst");
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
      await db.insert(passwordResetTokensTable).values({
        id: tokenId,
        userId: user.id,
        tokenHash: tokenId,
        expiresAt,
        used: false,
      });
      const resetUrl = `${process.env["APP_BASE_URL"] ?? ""}/reset-password?token=${tokenId}`;
      // Fire-and-forget; never block the response on email delivery
      void (async () => {
        try {
          await sendEmail(
            "passwordResetUser",
            user.email,
            { userName: user.firstName, resetUrl },
            req.log,
          );
        } catch (err) {
          req.log.error({ err, userId: user.id }, "Failed to send password reset email");
        }
      })();
    }
  }
  res.json({ success: true, message: "If that email exists, a reset link has been sent." });
});

// POST /api/auth/reset-password
router.post("/reset-password", async (req, res) => {
  const { token, password } = req.body;
  if (!token || !password) {
    res.status(400).json({ error: "Token and password required" });
    return;
  }

  const passwordError = validatePassword(password);
  if (passwordError) {
    res.status(400).json({ error: passwordError });
    return;
  }

  const [resetToken] = await db.select().from(passwordResetTokensTable).where(eq(passwordResetTokensTable.tokenHash, token)).limit(1);

  if (!resetToken || resetToken.used || resetToken.expiresAt < new Date()) {
    res.status(400).json({ error: "Invalid or expired reset token" });
    return;
  }

  const passwordHash = await hashPassword(password);
  await db.update(usersTable).set({ passwordHash }).where(eq(usersTable.id, resetToken.userId));
  await db.update(passwordResetTokensTable).set({ used: true }).where(eq(passwordResetTokensTable.id, resetToken.id));

  res.json({ success: true, message: "Password reset successfully" });
});

// POST /api/auth/change-password
router.post("/change-password", requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.userId)).limit(1);
  if (!user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    res.status(401).json({ error: "Current password is incorrect" });
    return;
  }

  const passwordError = validatePassword(newPassword);
  if (passwordError) {
    res.status(400).json({ error: passwordError });
    return;
  }

  const passwordHash = await hashPassword(newPassword);
  await db.update(usersTable).set({ passwordHash }).where(eq(usersTable.id, user.id));

  res.json({ success: true, message: "Password changed successfully" });
});

// POST /api/auth/2fa/setup
router.post("/2fa/setup", requireAuth, async (req, res) => {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.userId)).limit(1);
  if (!user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const secretObj = speakeasy.generateSecret({ name: `Vorta (${user.email})`, length: 20 });
  const secret = secretObj.base32;
  const otpAuthUrl = secretObj.otpauth_url!;
  const qrCode = await QRCode.toDataURL(otpAuthUrl);

  // Generate 10 backup codes
  const backupCodes = Array.from({ length: 10 }, () =>
    Math.random().toString(36).substring(2, 10).toUpperCase()
  );

  // Store secret temporarily (user must verify before enabling)
  await db.update(usersTable).set({ twoFactorSecret: secret }).where(eq(usersTable.id, user.id));

  res.json({ qrCode, secret, backupCodes });
});

// POST /api/auth/2fa/verify
router.post("/2fa/verify", requireTwoFactorStep, async (req, res) => {
  const { code } = req.body;

  // Six digits can be guessed, so wrong codes are limited per account.
  const limitKey = `2fa:${req.user!.userId}`;
  if (isRateLimited(limitKey)) {
    res.status(429).json({ error: "Too many wrong codes. Try again in 15 minutes." });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.userId)).limit(1);
  if (!user || !user.twoFactorSecret) {
    res.status(401).json({ error: "2FA not set up" });
    return;
  }

  const isValid = speakeasy.totp.verify({ token: code, secret: user.twoFactorSecret!, encoding: "base32" });
  if (!isValid) {
    recordFailedLoginAttempt(limitKey);
    res.status(401).json({ error: "Invalid 2FA code" });
    return;
  }
  resetRateLimit(limitKey);

  // Enable 2FA if not already enabled
  if (!user.twoFactorEnabled) {
    await db.update(usersTable).set({ twoFactorEnabled: true }).where(eq(usersTable.id, user.id));
  }

  const token = signToken({ userId: user.id, role: user.role, email: user.email });
  res.json({ user: mapUser(user), token, requiresTwoFactor: false, tempToken: null });
});

// POST /api/auth/2fa/disable
router.post("/2fa/disable", requireAuth, async (req, res) => {
  const { code } = req.body;

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.userId)).limit(1);
  if (!user || !user.twoFactorSecret) {
    res.status(400).json({ error: "2FA is not enabled" });
    return;
  }

  const isValid = speakeasy.totp.verify({ token: code, secret: user.twoFactorSecret!, encoding: "base32" });
  if (!isValid) {
    res.status(401).json({ error: "Invalid 2FA code" });
    return;
  }

  await db.update(usersTable).set({ twoFactorEnabled: false, twoFactorSecret: null }).where(eq(usersTable.id, user.id));

  res.json({ success: true, message: "2FA disabled" });
});

export { mapUser };
export default router;
