import { and, desc, inArray, like, lt } from "drizzle-orm";
import { users } from "@/db/schema";
import type { Db } from "@/db/types";
import { createSession, hashPassword, newToken } from "./auth";
import * as projects from "./projects";

export const DOMAIN = "@demo.invalid", DAY = 86_400_000, MAX_DEMOS = 200;

export const isDemoEmail = (email: string) => email.endsWith(DOMAIN);

export const isRobot = (h: Headers) =>
  h.has("rsc") || /prefetch/i.test(h.get("sec-purpose") ?? h.get("purpose") ?? "") || /bot|crawl|spider|preview|facebookexternalhit|whatsapp|curl|python|uptime/i.test(h.get("user-agent") ?? "bot");

// Nobody knows this password, so a sample account can only be opened through its session.
let unusable: Promise<string> | undefined;

/** A private throwaway account with a sample project. Accounts older than a day are removed with their data. */
export async function startDemo(db: Db) {
  const isDemo = like(users.email, `%${DOMAIN}`);
  await db.delete(users).where(and(isDemo, lt(users.createdAt, new Date(Date.now() - DAY))));
  const extra = await db.select({ id: users.id }).from(users).where(isDemo).orderBy(desc(users.createdAt)).offset(MAX_DEMOS - 1);
  if (extra.length) await db.delete(users).where(inArray(users.id, extra.map((u) => u.id))); // keep only the newest
  const [user] = await db.insert(users).values({ name: "Demo developer", email: newToken().toLowerCase() + DOMAIN, passwordHash: await (unusable ??= hashPassword(newToken())) }).returning({ id: users.id });
  const id = await projects.createProject(db, user.id, { name: "Bakery ordering app (sample)", brief: "Customers order cakes online, and the shop sees every order for the day." });
  for (const title of ["A customer can place an order", "The shop can see today’s orders"]) await projects.addJourney(db, user.id, id, { title });
  await projects.addDefect(db, user.id, id, { title: "Order total is missing the delivery charge", severity: "high" });
  const first = (await projects.getProject(db, user.id, id)).journeys.find((j) => j.title.startsWith("A customer"))!;
  await projects.setJourney(db, user.id, id, first.id, true);
  return { session: await createSession(db, user.id), projectId: id };
}
