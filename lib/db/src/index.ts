import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// Time limits so a dropped connection fails fast instead of leaving a request
// (and the page waiting on it) hanging. Hosted Postgres poolers close idle
// connections; keepAlive and the idle timeout stop the app reusing dead ones.
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: Number(process.env.DB_POOL_MAX) || 10,
  connectionTimeoutMillis: 10_000,
  idleTimeoutMillis: 10_000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
  query_timeout: 20_000,
});
// An idle connection dropped by the server must not crash the process.
pool.on("error", (err) => {
  console.error("Postgres pool: idle connection error", err.message);
});
export const db = drizzle(pool, { schema });

export * from "./schema";
