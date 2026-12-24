import { db, walletsTable } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Thrown inside a database transaction to roll it back and answer the request.
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// Balances are only ever changed by arithmetic inside Postgres, on the stored
// numeric value, so nothing is lost to floating point or to a stale read.
// `amount` is a decimal string. Both return the balance either side of the
// change.

export async function creditWallet(tx: Tx, walletId: string, amount: string) {
  const [row] = await tx
    .update(walletsTable)
    .set({ balance: sql`${walletsTable.balance} + ${amount}::numeric(18,8)` })
    .where(eq(walletsTable.id, walletId))
    .returning({
      balanceBefore: sql<string>`(${walletsTable.balance} - ${amount}::numeric(18,8))::numeric(18,8)`,
      balanceAfter: walletsTable.balance,
    });
  if (!row) throw new HttpError(500, "Wallet missing");
  return row;
}

// Returns null, changing nothing, when the balance is too small.
export async function debitWallet(tx: Tx, walletId: string, amount: string) {
  const [row] = await tx
    .update(walletsTable)
    .set({ balance: sql`${walletsTable.balance} - ${amount}::numeric(18,8)` })
    .where(and(eq(walletsTable.id, walletId), sql`${walletsTable.balance} >= ${amount}::numeric(18,8)`))
    .returning({
      balanceBefore: sql<string>`(${walletsTable.balance} + ${amount}::numeric(18,8))::numeric(18,8)`,
      balanceAfter: walletsTable.balance,
    });
  return row ?? null;
}
