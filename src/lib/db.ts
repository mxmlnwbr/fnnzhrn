import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";
import { cleanEnv, withStrictSsl } from "./env";

// Kept on globalThis so dev-server reloads don't open a new pool each time.
const globalPool = globalThis as unknown as { depotPool?: Pool };

/** Connection pool for the Neon database, or null when DATABASE_URL isn't set. */
export function getPool(): Pool | null {
  const url = cleanEnv(process.env.DATABASE_URL);
  if (!url) return null;
  // Serverless functions each hold a pool; Neon's pooled connection string keeps the total in check.
  if (!globalPool.depotPool) {
    globalPool.depotPool = new Pool({ connectionString: withStrictSsl(url), max: 5 });
    // Fluid compute suspends instances between requests; Neon closes the idle connections meanwhile, and a pool that
    // reuses one fails with "Connection terminated unexpectedly". This releases idle clients before a suspend.
    attachDatabasePool(globalPool.depotPool);
  }
  return globalPool.depotPool;
}
