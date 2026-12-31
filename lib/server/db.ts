import "server-only";
import { Pool } from "pg";

declare global {
  // eslint-disable-next-line no-var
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
