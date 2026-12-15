import { and, count, like, lt } from "drizzle-orm";
import { users } from "@/db/schema";
import type { Db } from "@/db/types";
import { createSession, hashPassword, newToken } from "./auth";
import { AppError } from "./errors";
import * as projects from "./projects";

const DOMAIN = "@demo.invalid", DAY = 86_400_000, MAX_DEMOS = 200;

/** A private throwaway account with a sample project. Accounts older than a day are removed with their data. */
export async function startDemo(db: Db) {
  const isDemo = like(users.email, `%${DOMAIN}`);
  await db.delete(users).where(and(isDemo, lt(users.createdAt, new Date(Date.now() - DAY))));
  const [{ n }] = await db.select({ n: count() }).from(users).where(isDemo);
  if (n >= MAX_DEMOS) throw new AppError("The demo is busy today. Create an account instead.");
  const [user] = await db.insert(users).values({ name: "Demo developer", email: newToken().toLowerCase() + DOMAIN, passwordHash: await hashPassword(newToken()) }).returning({ id: users.id });
  const id = await projects.createProject(db, user.id, { name: "Bakery ordering app (sample)", brief: "Customers order cakes online, and the shop sees every order for the day." });
  for (const title of ["A customer can place an order", "The shop can see today’s orders"]) await projects.addJourney(db, user.id, id, { title });
  await projects.addDefect(db, user.id, id, { title: "Order total is missing the delivery charge", severity: "high" });
  const first = (await projects.getProject(db, user.id, id)).journeys.find((j) => j.title.startsWith("A customer"))!;
  await projects.setJourney(db, user.id, id, first.id, true);
  return { session: await createSession(db, user.id), projectId: id };
}
