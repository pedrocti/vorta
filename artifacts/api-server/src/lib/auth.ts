import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { logger } from "./logger";

const JWT_SECRET = process.env.JWT_SECRET || process.env.SESSION_SECRET || "vorta-dev-secret-change-in-production";
const JWT_EXPIRES_IN = "7d";

export interface JwtPayload {
  userId: string;
  role: string;
  email: string;
}

export function signToken(payload: JwtPayload, rememberMe = false): string {
  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: rememberMe ? "30d" : JWT_EXPIRES_IN,
  });
}

// Issued after the password when 2FA is on. It only proves the first step, so it
// is short-lived and verifyToken rejects it.
export function signTwoFactorToken(payload: JwtPayload): string {
  return jwt.sign({ ...payload, purpose: "2fa" }, JWT_SECRET, { expiresIn: "5m" });
}

export function verifyToken(token: string, { allowTwoFactor = false } = {}): JwtPayload | null {
  try {
    const payload = jwt.verify(token, JWT_SECRET) as JwtPayload & { purpose?: string };
    if (payload.purpose && !(allowTwoFactor && payload.purpose === "2fa")) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function validatePassword(password: string): string | null {
  if (password.length < 10) return "Password must be at least 10 characters";
  if (!/[A-Z]/.test(password)) return "Password must contain an uppercase letter";
  if (!/[a-z]/.test(password)) return "Password must contain a lowercase letter";
  if (!/[0-9]/.test(password)) return "Password must contain a number";
  if (!/[^A-Za-z0-9]/.test(password)) return "Password must contain a special character";
  return null;
}

// Simple in-memory rate limiter — swap for Redis in production
// Only failed login attempts count against the limit; successful logins never increment it.
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_FAILED_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000;

export function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);

  if (!entry || entry.resetAt < now) {
    return false;
  }

  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    logger.warn({ ip }, "Rate limit exceeded for login");
    return true;
  }

  return false;
}

export function recordFailedLoginAttempt(ip: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(ip);

  if (!entry || entry.resetAt < now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }

  entry.count++;
}

export function resetRateLimit(ip: string): void {
  loginAttempts.delete(ip);
}
