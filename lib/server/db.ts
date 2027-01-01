import "server-only";
import { Pool } from "pg";

declare global {
  var bdgramPool: Pool | undefined;
  var bdgramRateLimitPool: Pool | undefined;
}

function createPool(applicationName: string, max: number) {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not configured.");
  return new Pool({
    connectionString,
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    application_name: applicationName,
  });
}

function getMainPool() {
  if (!globalThis.bdgramPool) globalThis.bdgramPool = createPool("bdgram-web", 20);
  return globalThis.bdgramPool;
}

function getRateLimitPool() {
  if (!globalThis.bdgramRateLimitPool) globalThis.bdgramRateLimitPool = createPool("bdgram-rate-limits", 2);
  return globalThis.bdgramRateLimitPool;
}

// Pools are created lazily on first database use, not during Next.js build-time
// route collection. This keeps CI builds independent from production secrets.
export const db = new Proxy({} as Pool, {
  get(_target, property) {
    const pool = getMainPool();
    const value = Reflect.get(pool, property, pool) as unknown;
    return typeof value === "function" ? value.bind(pool) : value;
  },
});

export const rateLimitDb = new Proxy({} as Pool, {
  get(_target, property) {
    const pool = getRateLimitPool();
    const value = Reflect.get(pool, property, pool) as unknown;
    return typeof value === "function" ? value.bind(pool) : value;
  },
});
