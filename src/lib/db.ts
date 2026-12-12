import "server-only";
import { Pool } from "pg";
import { DEFAULT_DELAYS_MS, explicitSslMode, makeResilient } from "./db-retry";

// One pool per server instance. Only server code imports this file.
// Better Auth is given this same pool (src/lib/auth.ts), so it gets the retry too.
const globalForDb = globalThis as unknown as { warbagPool?: Pool };

function createPool(): Pool {
  const pool = new Pool({
    connectionString: explicitSslMode(process.env.DATABASE_URL),
    max: 5,
    idleTimeoutMillis: 10_000,
    // A waking Neon compute answers in well under this; past it, give up and retry.
    connectionTimeoutMillis: 5_000,
  });
  // An idle connection the server dropped (Neon suspending, a network blip)
  // must not crash the process; the pool already threw that client away.
  pool.on("error", (err) => {
    console.warn(`[db] idle connection closed: ${err.message}`);
  });
  // Connection failures are retried; see the rule in ./db-retry.ts.
  return makeResilient(pool, {
    delaysMs: DEFAULT_DELAYS_MS,
    onClientError: (err) => console.warn(`[db] connection in use closed: ${err.message}`),
    onRetry: (err, attempt) => console.warn(`[db] connection failed, retry ${attempt}: ${err instanceof Error ? err.message : String(err)}`),
  });
}

export const pool = globalForDb.warbagPool ?? createPool();

if (process.env.NODE_ENV !== "production") globalForDb.warbagPool = pool;
