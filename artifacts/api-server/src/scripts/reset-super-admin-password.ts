// One-off reset of an existing SUPER_ADMIN password, run by hand from a terminal:
//   pnpm --filter @workspace/scripts run reset-super-admin <email>
// It never creates an account and never changes a role, 2FA or sessions.
import { and, eq } from "drizzle-orm";
import { auditLogsTable, db, pool, usersTable } from "@workspace/db";
import { hashPassword, validatePassword } from "../lib/auth";
import { generateId } from "../lib/id";

// Messages that are safe to print as they are.
class Refusal extends Error {}

// Reads a line without echoing it.
function askHidden(label: string): Promise<string> {
  const { stdin, stdout } = process;
  return new Promise((resolve, reject) => {
    let value = "";
    const finish = (error?: Error) => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk: string) => {
      if (chunk.startsWith("\u001b")) return; // arrow keys and the like
      for (const char of chunk) {
        if (char === "\r" || char === "\n") return finish();
        if (char === "\u0003" || char === "\u0004") return finish(new Refusal("Cancelled."));
        if (char === "\u007f" || char === "\b") value = value.slice(0, -1);
        else if (char >= " ") value += char;
      }
    };
    stdout.write(label);
    stdin.setEncoding("utf8");
    stdin.setRawMode(true);
    stdin.on("data", onData);
    stdin.resume();
  });
}

async function main(): Promise<void> {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || process.argv.length > 3) {
    throw new Refusal("Pass the account email as the only argument. Never pass the password.");
  }
  if (!process.stdin.isTTY) {
    throw new Refusal("Run this in an interactive terminal so the password stays hidden.");
  }

  // Same lowercase match as login.
  const [user] = await db
    .select({
      id: usersTable.id,
      role: usersTable.role,
      isActive: usersTable.isActive,
      isSuspended: usersTable.isSuspended,
    })
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  if (!user) throw new Refusal("No account has that email. Nothing was changed.");
  if (user.role !== "SUPER_ADMIN") {
    throw new Refusal(`That account is ${user.role}, not SUPER_ADMIN. Nothing was changed.`);
  }

  console.log(`Found SUPER_ADMIN ${email} (id ${user.id}).`);
  if (!user.isActive || user.isSuspended) {
    console.log("Warning: this account is deactivated or suspended, so it still cannot sign in after a reset.");
  }

  const password = await askHidden("New password: ");
  const passwordError = validatePassword(password);
  if (passwordError) throw new Refusal(`${passwordError}. Nothing was changed.`);
  if ((await askHidden("Repeat new password: ")) !== password) {
    throw new Refusal("The passwords do not match. Nothing was changed.");
  }

  const passwordHash = await hashPassword(password);

  // The password and its audit entry are saved together or not at all.
  await db.transaction(async (tx) => {
    const updated = await tx
      .update(usersTable)
      .set({ passwordHash })
      .where(and(eq(usersTable.id, user.id), eq(usersTable.role, "SUPER_ADMIN")))
      .returning({ id: usersTable.id });
    if (updated.length !== 1) {
      throw new Refusal("The account changed while this was running. Nothing was changed.");
    }

    // audit_logs needs an admin user id; a terminal run is recorded against the account itself.
    await tx.insert(auditLogsTable).values({
      id: generateId("aud"),
      adminId: user.id,
      action: "RESET_PASSWORD_SCRIPT",
      targetType: "user",
      targetId: user.id,
      ipAddress: "terminal",
      userAgent: "reset-super-admin-password script",
    });
  });

  console.log("Password reset. Existing sessions and two-factor settings are unchanged.");
}

main()
  .catch((error) => {
    if (error instanceof Refusal) {
      console.error(error.message);
    } else {
      // Database errors can carry query parameters, so print only the error code.
      const code = error?.cause?.code ?? error?.code ?? "unknown";
      console.error(`Reset failed (error code: ${code}). Check the database connection before retrying.`);
    }
    process.exitCode = 1;
  })
  .finally(() => pool.end());
