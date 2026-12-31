import "server-only";
import { Pool } from "pg";

declare global {
  var bdgramPool: Pool | undefined;
}

function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not configured.");
  return new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    application_name: "bdgram-web",
  });
}

export const db = globalThis.bdgramPool ?? createPool();
if (process.env.NODE_ENV !== "production") globalThis.bdgramPool = db;


declare global {
  var bdgramRateLimitPool: Pool | undefined;
}

function createRateLimitPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not configured.");
  return new Pool({
    connectionString,
    max: 2,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    application_name: "bdgram-rate-limits",
  });
}

// Kept separate from transaction connections so concurrent auth transactions
// cannot exhaust the main pool while waiting for rate-limit writes.
export const rateLimitDb = globalThis.bdgramRateLimitPool ?? createRateLimitPool();
if (process.env.NODE_ENV !== "production") globalThis.bdgramRateLimitPool = rateLimitDb;
