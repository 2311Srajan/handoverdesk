import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { and, count, eq, gt, lt } from "drizzle-orm";
import type { z } from "zod";
import { loginFailures, sessions, users } from "@/db/schema";
import type { Db } from "@/db/types";
import { AppError } from "./errors";
import type { loginInput, registerInput } from "./input";

const DAY = 86_400_000;
export const SESSION_MS = 7 * DAY;
const MAX_FAILURES = 5, WINDOW_MS = 15 * 60_000;
const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((ok, fail) => scrypt(password, salt, 32, COST, (e, key) => (e ? fail(e) : ok(key))));

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("base64")}.${(await derive(password, salt)).toString("base64")}`;
}

export async function checkPassword(password: string, stored: string) {
  const [salt, key] = stored.split(".").map((s) => Buffer.from(s, "base64"));
  return timingSafeEqual(await derive(password, salt), key);
}

// Checked when the email is unknown, so both cases take the same time.
let dummy: Promise<string> | undefined;

export async function createSession(db: Db, userId: string) {
  const token = newToken(), expiresAt = new Date(Date.now() + SESSION_MS);
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt });
  return { token, expiresAt };
}

export async function userFromToken(db: Db, token: string | undefined) {
  if (!token) return null;
  const [row] = await db.select({ id: users.id, name: users.name, email: users.email }).from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())));
  return row ?? null;
}

export const endSession = (db: Db, token: string) => db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));

export async function register(db: Db, input: z.infer<typeof registerInput>) {
  const passwordHash = await hashPassword(input.password);
  const [user] = await db.insert(users).values({ name: input.name, email: input.email, passwordHash }).onConflictDoNothing().returning({ id: users.id });
  if (!user) throw new AppError("An account with this email already exists. Sign in instead.");
  return createSession(db, user.id);
}

export async function login(db: Db, input: z.infer<typeof loginInput>) {
  const since = new Date(Date.now() - WINDOW_MS);
  const [{ n }] = await db.select({ n: count() }).from(loginFailures).where(and(eq(loginFailures.email, input.email), gt(loginFailures.createdAt, since)));
  if (n >= MAX_FAILURES) throw new AppError("Too many failed tries. Wait 15 minutes and try again.");
  const [user] = await db.select().from(users).where(eq(users.email, input.email));
  const ok = await checkPassword(input.password, user?.passwordHash ?? (await (dummy ??= hashPassword(newToken()))));
  if (!user || !ok) {
    await db.delete(loginFailures).where(lt(loginFailures.createdAt, since));
    await db.insert(loginFailures).values({ email: input.email });
    throw new AppError("The email or password is wrong.");
  }
  await db.delete(loginFailures).where(eq(loginFailures.email, input.email));
  return createSession(db, user.id);
}
