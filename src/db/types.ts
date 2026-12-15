import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "./schema";

/** Works for both PostgreSQL in the app and PGlite in the tests. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
