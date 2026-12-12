import { describe, expect, it, vi } from "vitest";
import { EventEmitter } from "node:events";
import net from "node:net";
import pg from "pg";
import type { PoolClient } from "pg";
import { connectWithRetry, explicitSslMode, guardWhileOut, isConnectionError, isPlainRead, makeResilient, queryWithRetry } from "@/lib/db-retry";
import { describeDb } from "../support/db";

const noWait = { delaysMs: [1, 1], sleep: async () => {} };

function refused() {
  return Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:5432"), { code: "ECONNREFUSED" });
}
const terminated = () => new Error("Connection terminated unexpectedly");
const notQueryable = () => new Error("Client has encountered a connection error and is not queryable");

/** A stand-in client whose query runs `behave` (throw to fail). */
function fakeClient(behave: () => unknown) {
  const release = vi.fn();
  const query = vi.fn(async () => behave());
  return { client: { query, release } as unknown as PoolClient, query, release };
}

describe("which failures count as the connection", () => {
  it("knows refused, dropped, timed out and Neon waking", () => {
    expect(isConnectionError(refused())).toBe(true);
    expect(isConnectionError(terminated())).toBe(true);
    expect(isConnectionError(new Error("timeout exceeded when trying to connect"))).toBe(true);
    expect(isConnectionError(new Error("Connection terminated due to connection timeout"))).toBe(true);
    expect(isConnectionError(Object.assign(new Error("terminating connection due to administrator command"), { code: "57P01" }))).toBe(true);
    expect(isConnectionError(Object.assign(new Error("the database system is starting up"), { code: "57P03" }))).toBe(true);
    expect(isConnectionError(new Error("Couldn't connect to compute node"))).toBe(true);
  });
  it("leaves query errors alone", () => {
    expect(isConnectionError(Object.assign(new Error("duplicate key"), { code: "23505" }))).toBe(false);
    expect(isConnectionError(Object.assign(new Error("syntax error"), { code: "42601" }))).toBe(false);
    expect(isConnectionError(new Error("something else"))).toBe(false);
    expect(isConnectionError(undefined)).toBe(false);
  });
});

describe("which statements are plain reads", () => {
  it("accepts single selects", () => {
    expect(isPlainRead("select 1")).toBe(true);
    expect(isPlainRead(`  -- who\n SELECT id, "update" from "user" where name = 'insert into' ;`)).toBe(true);
    expect(isPlainRead("show search_path")).toBe(true);
  });
  it("treats anything that might write as a write", () => {
    for (const sql of [
      `insert into notes values (1)`,
      `update "user" set x = 1`,
      `delete from t`,
      `with x as (delete from t returning *) select * from x`,
      `select * into t2 from t`,
      `select * from t for update`,
      `select nextval('s')`,
      `select pg_advisory_xact_lock(1)`,
      `select 1; delete from t`,
      `begin`,
    ]) {
      expect(isPlainRead(sql), sql).toBe(false);
    }
  });
});

describe("getting a connection", () => {
  it("retries a refused connect, then succeeds", async () => {
    const { client } = fakeClient(() => ({}));
    const connect = vi.fn().mockRejectedValueOnce(refused()).mockRejectedValueOnce(terminated()).mockResolvedValue(client);
    await expect(connectWithRetry(connect, noWait)).resolves.toBe(client);
    expect(connect).toHaveBeenCalledTimes(3);
  });
  it("gives up after three tries", async () => {
    const connect = vi.fn().mockRejectedValue(refused());
    await expect(connectWithRetry(connect, noWait)).rejects.toThrow("ECONNREFUSED");
    expect(connect).toHaveBeenCalledTimes(3);
  });
  it("does not retry a non-connection error", async () => {
    const connect = vi.fn().mockRejectedValue(Object.assign(new Error("password authentication failed"), { code: "28P01" }));
    await expect(connectWithRetry(connect, noWait)).rejects.toThrow("password");
    expect(connect).toHaveBeenCalledTimes(1);
  });
});

describe("running a query", () => {
  it("retries a write when the connect was refused (nothing sent)", async () => {
    const ok = fakeClient(() => ({ rows: [{ id: 1 }] }));
    const connect = vi.fn().mockRejectedValueOnce(refused()).mockResolvedValue(ok.client);
    const result = await queryWithRetry(connect, "insert into t values (1) returning id", [], noWait);
    expect(result.rows).toEqual([{ id: 1 }]);
    expect(ok.query).toHaveBeenCalledTimes(1);
    expect(ok.release).toHaveBeenCalledWith();
  });

  it("never retries a write that was sent", async () => {
    const broken = fakeClient(() => {
      throw terminated();
    });
    const connect = vi.fn().mockResolvedValue(broken.client);
    await expect(queryWithRetry(connect, "update t set x = 1", [], noWait)).rejects.toThrow("terminated");
    expect(connect).toHaveBeenCalledTimes(1);
    expect(broken.query).toHaveBeenCalledTimes(1);
    // The broken connection goes back as broken, so the pool closes it.
    expect(broken.release).toHaveBeenCalledWith(expect.any(Error));
  });

  it("retries a write the client refused to send", async () => {
    const broken = fakeClient(() => {
      throw notQueryable();
    });
    const ok = fakeClient(() => ({ rows: [] }));
    const connect = vi.fn().mockResolvedValueOnce(broken.client).mockResolvedValue(ok.client);
    await queryWithRetry(connect, "insert into t values (1)", [], noWait);
    expect(ok.query).toHaveBeenCalledTimes(1);
  });

  it("retries a plain read that was dropped", async () => {
    const broken = fakeClient(() => {
      throw terminated();
    });
    const ok = fakeClient(() => ({ rows: [{ n: 1 }] }));
    const connect = vi.fn().mockResolvedValueOnce(broken.client).mockResolvedValue(ok.client);
    const result = await queryWithRetry(connect, "select 1 as n", [], noWait);
    expect(result.rows).toEqual([{ n: 1 }]);
    expect(broken.release).toHaveBeenCalledWith(expect.any(Error));
  });

  it("does not retry a query error, and keeps the connection", async () => {
    const bad = fakeClient(() => {
      throw Object.assign(new Error("relation does not exist"), { code: "42P01" });
    });
    const connect = vi.fn().mockResolvedValue(bad.client);
    await expect(queryWithRetry(connect, "select * from nope", [], noWait)).rejects.toThrow("does not exist");
    expect(connect).toHaveBeenCalledTimes(1);
    expect(bad.release).toHaveBeenCalledWith(undefined);
  });

  it("waits a little longer between each try", async () => {
    const waits: number[] = [];
    const connect = vi.fn().mockRejectedValue(refused());
    await expect(queryWithRetry(connect, "select 1", [], { delaysMs: [200, 600], sleep: async (ms) => void waits.push(ms) })).rejects.toThrow();
    expect(waits).toEqual([200, 600]);
  });
});

describe("the SSL mode", () => {
  it("writes verify-full for the modes pg already treats as verify-full", () => {
    expect(explicitSslMode("postgres://u:p@h/db?sslmode=require")).toBe("postgres://u:p@h/db?sslmode=verify-full");
    expect(explicitSslMode("postgres://u:p@h/db?sslmode=prefer&channel_binding=require")).toBe(
      "postgres://u:p@h/db?sslmode=verify-full&channel_binding=require",
    );
    expect(explicitSslMode("postgres://u:p@h/db?a=1&sslmode=verify-ca")).toBe("postgres://u:p@h/db?a=1&sslmode=verify-full");
  });
  it("leaves other URLs alone", () => {
    for (const url of [
      "postgres://u:p@h/db",
      "postgres://u:p@h/db?sslmode=disable",
      "postgres://u:p@h/db?sslmode=verify-full",
      "postgres://u:p@h/db?uselibpqcompat=true&sslmode=require",
      undefined,
    ]) {
      expect(explicitSslMode(url)).toBe(url);
    }
  });
});

describeDb("a real pool", () => {
  it("survives a refused first connect and an idle connection error", async () => {
    const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 2 });
    pool.on("error", () => {});
    const realConnect = pool.connect.bind(pool);
    let failNext = true;
    // pg's own connect, refused once, as on a cold Neon compute.
    (pool as unknown as { connect: () => Promise<PoolClient> }).connect = () => {
      if (failNext) {
        failNext = false;
        return Promise.reject(refused());
      }
      return realConnect();
    };
    makeResilient(pool, noWait);
    try {
      const { rows } = await pool.query<{ n: number }>("select $1::int as n", [7]);
      expect(rows[0].n).toBe(7);
      // Kysely (Better Auth) uses pool.connect directly.
      failNext = true;
      const client = await pool.connect();
      expect((await client.query("select 1 as one")).rows[0].one).toBe(1);
      client.release();
      // A dropped idle connection is reported to pool.on("error"), not thrown.
      expect(() => pool.emit("error", terminated())).not.toThrow();
    } finally {
      await pool.end();
    }
  });
});

describe("a connection that breaks while checked out", () => {
  it("is listened to until released, so its error can't crash the process", () => {
    const client = Object.assign(new EventEmitter(), { release: vi.fn() }) as unknown as PoolClient;
    const seen: string[] = [];
    guardWhileOut(client, (err) => seen.push(err.message));
    expect(() => client.emit("error", terminated())).not.toThrow();
    expect(seen).toEqual(["Connection terminated unexpectedly"]);
    client.release(true);
    expect((client as unknown as EventEmitter).listenerCount("error")).toBe(0);
  });
});

/** A TCP proxy in front of the test database that can drop every connection, like a network blip. */
async function dropProxy(target: URL) {
  const sockets = new Set<net.Socket>();
  let connections = 0;
  const server = net.createServer((client) => {
    connections++;
    const upstream = net.connect(Number(target.port || 5432), target.hostname);
    for (const s of [client, upstream]) {
      sockets.add(s);
      s.on("error", () => {});
      s.on("close", () => sockets.delete(s));
    }
    client.pipe(upstream).pipe(client);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as net.AddressInfo).port;
  const url = new URL(target.href);
  url.hostname = "127.0.0.1";
  url.port = String(port);
  return {
    url: url.href,
    connections: () => connections,
    dropAll: () => {
      for (const s of sockets) s.destroy();
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

describeDb("a real pool whose connection drops mid-query", () => {
  async function setup() {
    const proxy = await dropProxy(new URL(process.env.TEST_DATABASE_URL!));
    const pool = new pg.Pool({ connectionString: proxy.url, max: 2 });
    pool.on("error", () => {});
    const clientErrors: string[] = [];
    makeResilient(pool, { ...noWait, onClientError: (err) => clientErrors.push(err.message) });
    // Drop every connection while the next query is running.
    const dropSoon = () => setTimeout(proxy.dropAll, 150);
    return { proxy, pool, clientErrors, dropSoon };
  }

  it("retries a plain read, without an uncaught error", async () => {
    const { proxy, pool, clientErrors, dropSoon } = await setup();
    try {
      dropSoon();
      const { rows } = await pool.query<{ n: number }>("select 1 as n from pg_sleep(0.6)");
      expect(rows[0].n).toBe(1);
      expect(proxy.connections()).toBe(2);
      expect(clientErrors.length).toBeGreaterThan(0);
    } finally {
      await pool.end();
      await proxy.close();
    }
  });

  it("never retries a write that was sent", async () => {
    const { proxy, pool, dropSoon } = await setup();
    try {
      await pool.query("create table if not exists retry_probe (n int)");
      const before = proxy.connections();
      dropSoon();
      await expect(pool.query("insert into retry_probe select 1 from pg_sleep(0.6)")).rejects.toThrow(/terminated/i);
      expect(proxy.connections()).toBe(before);
    } finally {
      await pool.end();
      await proxy.close();
    }
  });

  it("a transaction's client (pool.connect) breaking doesn't crash either", async () => {
    const { proxy, pool, clientErrors, dropSoon } = await setup();
    try {
      const client = await pool.connect();
      await client.query("begin");
      dropSoon();
      await expect(client.query("select pg_sleep(0.6)")).rejects.toThrow(/terminated/i);
      client.release(true);
      expect(clientErrors.length).toBeGreaterThan(0);
      // The pool still works afterwards.
      expect((await pool.query<{ one: number }>("select 1 as one")).rows[0].one).toBe(1);
    } finally {
      await pool.end();
      await proxy.close();
    }
  });
});

