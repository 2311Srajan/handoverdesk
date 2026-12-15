import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";
import type { Db } from "./types";

const globals = globalThis as unknown as { pool?: Pool };

/** One pool per process, created on first use so that `next build` needs no database. */
export function db(): Db {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  globals.pool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
  return drizzle(globals.pool, { schema }) as unknown as Db;
}
