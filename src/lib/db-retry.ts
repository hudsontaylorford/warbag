import type { Pool, PoolClient, QueryConfig, QueryResult } from "pg";

/**
 * Retrying the database when the connection, not the query, failed: Neon
 * waking up, a refused or dropped connection, a connect timeout.
 *
 * The rule:
 * - Getting a connection (pool.connect) is always retried: nothing was sent.
 * - A query is retried when it never reached the server (the client was
 *   already broken and refused to send it), or when it is a plain read
 *   (see isPlainRead). A write that was sent may have committed, so it is
 *   never retried; its error goes to the caller as before.
 * - Queries inside a transaction (client.query on a connected client) are
 *   never retried here; the caller owns that client.
 * - Errors from Postgres itself (bad SQL, constraint, permission) are never
 *   retried.
 *
 * Kept free of "server-only" so tests can import it; only src/lib/db.ts uses it.
 */

export type RetryOptions = {
  /** Waits before the 2nd, 3rd, ... try. Its length + 1 is the number of tries. */
  delaysMs: readonly number[];
  sleep?: (ms: number) => Promise<void>;
  onRetry?: (err: unknown, attempt: number) => void;
  /** A checked-out connection broke (see guardWhileOut). */
  onClientError?: (err: Error) => void;
};

export const DEFAULT_DELAYS_MS = [200, 600] as const; // 3 tries, under a second of waiting

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const CONNECTION_CODES = new Set(["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "EPIPE", "EAI_AGAIN", "ENOTFOUND", "ENETUNREACH", "EHOSTUNREACH"]);
// SQLSTATE: 08xxx connection exception, 57P01 admin shutdown (Neon suspending), 57P03 cannot connect now (starting up).
const CONNECTION_SQLSTATE = /^(08...|57P01|57P03)$/;
const CONNECTION_MESSAGES = [
  /connection terminated/i, // "Connection terminated unexpectedly", "... due to connection timeout"
  /timeout exceeded when trying to connect/i,
  /not queryable/i,
  /couldn't connect to compute node/i, // Neon proxy while the compute wakes
  /compute node .*(starting|unavailable)/i,
  /control plane request failed/i,
];
// pg refuses to send on a client that already broke or closed: the query never left.
const NOT_SENT = /is not queryable/i;

function errorFields(err: unknown): { code?: string; message: string } {
  if (!err || typeof err !== "object") return { message: String(err ?? "") };
  const e = err as { code?: unknown; message?: unknown };
  return { code: typeof e.code === "string" ? e.code : undefined, message: typeof e.message === "string" ? e.message : "" };
}

/** The connection failed (or was never made), as opposed to the query itself being wrong. */
export function isConnectionError(err: unknown): boolean {
  const { code, message } = errorFields(err);
  if (code && (CONNECTION_CODES.has(code) || CONNECTION_SQLSTATE.test(code))) return true;
  return CONNECTION_MESSAGES.some((re) => re.test(message));
}

/** The query was refused before anything was sent, so even a write is safe to try again. */
export function wasNotSent(err: unknown): boolean {
  return NOT_SENT.test(errorFields(err).message);
}

const WRITE_WORDS =
  /\b(insert|update|delete|merge|into|truncate|create|alter|drop|grant|revoke|lock|nextval|setval|pg_advisory\w*|pg_notify|set_config|copy|call|do)\b/i;

/**
 * A single SELECT (or SHOW) that can't change anything. Deliberately strict:
 * no WITH (it can hold a write), no SELECT ... INTO / FOR UPDATE, no
 * sequence, lock or notify functions, one statement only. Anything else
 * counts as a write.
 */
export function isPlainRead(sql: string): boolean {
  const text = sql.replace(/--[^\n]*/g, " ").replace(/\/\*[\s\S]*?\*\//g, " ").trim().replace(/;\s*$/, "");
  if (!/^(select|show)\b/i.test(text)) return false;
  if (text.includes(";")) return false;
  // Ignore words inside string literals and quoted identifiers ("update" as a column name is fine).
  const bare = text.replace(/'(?:[^']|'')*'/g, "''").replace(/"(?:[^"]|"")*"/g, '""');
  return !WRITE_WORDS.test(bare);
}

/** Runs fn, trying again with backoff while shouldRetry says so. */
export async function withRetry<T>(fn: () => Promise<T>, shouldRetry: (err: unknown) => boolean, opts: RetryOptions): Promise<T> {
  const sleep = opts.sleep ?? defaultSleep;
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= opts.delaysMs.length || !shouldRetry(err)) throw err;
      opts.onRetry?.(err, attempt + 1);
      await sleep(opts.delaysMs[attempt]);
    }
  }
}

const SENT = Symbol("warbag.db.sent");

type Connect = () => Promise<PoolClient>;
type QueryArg = string | QueryConfig;

function sqlOf(q: QueryArg): string {
  return typeof q === "string" ? q : q.text;
}

/** pool.connect with retry on connection errors. */
export function connectWithRetry(connect: Connect, opts: RetryOptions): Promise<PoolClient> {
  return withRetry(connect, isConnectionError, opts);
}

/**
 * pool.query with the rule above: one connection per try, released (and
 * thrown away when it broke) before the next.
 */
export async function queryWithRetry(connect: Connect, q: QueryArg, values: unknown[] | undefined, opts: RetryOptions): Promise<QueryResult> {
  const read = isPlainRead(sqlOf(q));
  return withRetry(
    async () => {
      const client = await connect(); // a failure here: nothing was sent
      try {
        const result = await client.query(q as string, values);
        client.release();
        return result;
      } catch (err) {
        // A broken connection goes back as broken so the pool closes it.
        client.release(isConnectionError(err) ? (err as Error) : undefined);
        if (err && typeof err === "object") (err as { [SENT]?: boolean })[SENT] = true;
        throw err;
      }
    },
    (err) => {
      if (!isConnectionError(err)) return false;
      const sent = !!(err as { [SENT]?: boolean })[SENT];
      return !sent || wasNotSent(err) || read;
    },
    opts,
  );
}
/**
 * pg-pool listens for a client's "error" only while it sits idle; once
 * checked out, a connection dropped mid-query (or between a transaction's
 * queries) emits "error" with no listener, which crashes the process.
 * pg's own pool.query guards that; our pool.query and pool.connect go
 * around it, so this listens for as long as the client is out. The query
 * that was running still rejects on its own, so the retry rule applies;
 * a broken client isn't queryable and the pool closes it on release.
 */
export function guardWhileOut(client: PoolClient, onError?: (err: Error) => void): PoolClient {
  const listener = (err: Error) => onError?.(err);
  client.on("error", listener);
  const release = client.release.bind(client);
  client.release = ((err?: Error | boolean) => {
    client.removeListener("error", listener);
    return release(err);
  }) as PoolClient["release"];
  return client;
}

/**
 * Makes a pg Pool retry connection failures: pool.connect and pool.query
 * follow the rule at the top of this file. It stays the same Pool object, so
 * Better Auth (which is given this pool) and every caller get it.
 */
export function makeResilient(pool: Pool, opts: RetryOptions = { delaysMs: DEFAULT_DELAYS_MS }): Pool {
  const rawConnect = pool.connect.bind(pool) as (cb?: (...args: unknown[]) => void) => Promise<PoolClient> | void;
  const rawQuery = pool.query.bind(pool) as (...a: unknown[]) => unknown;
  const once: Connect = async () => guardWhileOut(await (rawConnect() as Promise<PoolClient>), opts.onClientError);

  // Callback forms (pg-pool's own internals) go straight through.
  const connect = (cb?: (...args: unknown[]) => void) => (cb ? rawConnect(cb) : connectWithRetry(once, opts));
  const query = (q: QueryArg, values?: unknown, cb?: unknown) => {
    if (typeof values === "function" || typeof cb === "function" || (q && typeof q === "object" && "submit" in q)) {
      // Callback style or a Submittable (cursor): leave to pg.
      return rawQuery(q, values, cb);
    }
    return queryWithRetry(once, q, values as unknown[] | undefined, opts);
  };
  Object.assign(pool, { connect, query });
  return pool;
}

/**
 * Makes sslmode explicit: pg 8 treats prefer, require and verify-ca as
 * verify-full and warns on every new pool. Writing verify-full keeps exactly
 * that behaviour and stops the warning. Other modes, and URLs that opt into
 * libpq semantics, are left alone.
 */
export function explicitSslMode(url: string | undefined): string | undefined {
  if (!url || /[?&]uselibpqcompat=/i.test(url)) return url;
  return url.replace(/([?&]sslmode=)(prefer|require|verify-ca)(?=&|#|$)/i, "$1verify-full");
}
