import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import type { Db } from "@/db/types";
import * as auth from "@/lib/auth";
import { isRobot, startDemo } from "@/lib/demo";
import * as input from "@/lib/input";
import * as p from "@/lib/projects";

let db: Db;
let dev: string, client: string, stranger: string, id: string;

beforeAll(async () => {
  const d = drizzle(new PGlite(), { schema });
  await migrate(d, { migrationsFolder: "drizzle" });
  db = d as unknown as Db;
});

const signUp = async (name: string) => {
  const s = await auth.register(db, { name, email: `${name}-${crypto.randomUUID()}@example.com`, password: "long-enough-1" });
  return (await auth.userFromToken(db, s.token))!.id;
};

beforeEach(async () => {
  [dev, client, stranger] = await Promise.all(["dev", "client", "stranger"].map(signUp));
  id = await p.createProject(db, dev, { name: "Shop", brief: "A small shop" });
});

describe("accounts", () => {
  it("stores neither the password nor the session token", async () => {
    const s = await auth.register(db, { name: "A", email: "plain@example.com", password: "my-secret-pass" });
    const all = JSON.stringify([await db.select().from(schema.users), await db.select().from(schema.sessions)]);
    expect(all).not.toContain("my-secret-pass");
    expect(all).not.toContain(s.token);
  });
  it("ends a session on sign out and refuses an expired one", async () => {
    const a = await auth.createSession(db, dev), b = await auth.createSession(db, dev);
    await auth.endSession(db, a.token);
    expect(await auth.userFromToken(db, a.token)).toBeNull();
    await db.update(schema.sessions).set({ expiresAt: new Date(0) });
    expect(await auth.userFromToken(db, b.token)).toBeNull();
  });
  it("refuses a second account with the same email", async () => {
    const a = { name: "A", email: "same@example.com", password: "long-enough-1" };
    await auth.register(db, a);
    await expect(auth.register(db, a)).rejects.toThrow("already exists");
  });
  it("locks an email after five failed tries, even with the right password", async () => {
    const a = { email: "lock@example.com", password: "long-enough-1" };
    await auth.register(db, { name: "L", ...a });
    for (let i = 0; i < 5; i++) await expect(auth.login(db, { ...a, password: "wrong" })).rejects.toThrow("wrong");
    await expect(auth.login(db, a)).rejects.toThrow("Too many");
  });
  it("checks input", () => {
    expect(input.registerInput.safeParse({ name: " ", email: "x", password: "short" }).success).toBe(false);
    expect(input.registerInput.parse({ name: "A", email: " A@B.com ", password: "long-enough-1" }).email).toBe("a@b.com");
    expect(input.defectInput.safeParse({ title: "x", severity: "urgent" }).success).toBe(false);
  });
});

describe("access", () => {
  it("hides a project from people who are not part of it", async () => {
    await expect(p.getProject(db, stranger, id)).rejects.toThrow("not found");
    await expect(p.addDefect(db, stranger, id, { title: "x", severity: "low" })).rejects.toThrow("not found");
    expect(await p.listProjects(db, stranger)).toEqual([]);
  });
  it("lets a client report defects but not verify, fix or hand over", async () => {
    await p.acceptInvite(db, client, await p.createInvite(db, dev, id));
    await p.addDefect(db, client, id, { title: "Button does nothing", severity: "high" });
    const seen = await p.getProject(db, client, id);
    expect(seen.role).toBe("client");
    expect(seen).not.toHaveProperty("inviteHash");
    await expect(p.setDefect(db, client, id, seen.defects[0].id, true)).rejects.toThrow("Only the developer");
    await expect(p.handOver(db, client, id)).rejects.toThrow("Only the developer");
  });
  it("accepts an invite once and cancels an older link", async () => {
    const old = await p.createInvite(db, dev, id), now = await p.createInvite(db, dev, id);
    await expect(p.acceptInvite(db, client, old)).rejects.toThrow("not valid");
    await expect(p.acceptInvite(db, dev, now)).rejects.toThrow("your own project");
    await p.acceptInvite(db, client, now);
    await expect(p.acceptInvite(db, stranger, now)).rejects.toThrow("not valid");
  });
  it("cannot change an item that belongs to another project", async () => {
    await p.addJourney(db, dev, id, { title: "Pay" });
    const j = (await p.getProject(db, dev, id)).journeys[0];
    const other = await p.createProject(db, stranger, { name: "Other", brief: "x" });
    await p.setJourney(db, stranger, other, j.id, true);
    expect((await p.getProject(db, dev, id)).journeys[0].verifiedAt).toBeNull();
  });
});

describe("handover", () => {
  it("is refused until every journey is verified and every defect is fixed", async () => {
    await expect(p.handOver(db, dev, id)).rejects.toThrow("Add at least one user journey");
    await p.addJourney(db, dev, id, { title: "Pay for an order" });
    await p.addDefect(db, dev, id, { title: "Total is wrong", severity: "high" });
    await expect(p.handOver(db, dev, id)).rejects.toThrow("Verify 1 user journey; Fix 1 open defect");
    const now = await p.getProject(db, dev, id);
    await p.setJourney(db, dev, id, now.journeys[0].id, true);
    await p.setDefect(db, dev, id, now.defects[0].id, true);
    await p.handOver(db, dev, id);
    expect((await p.getProject(db, dev, id)).handedOverAt).not.toBeNull();
  });
  it("freezes the project until it is reopened", async () => {
    await p.addJourney(db, dev, id, { title: "Sign in" });
    await p.setJourney(db, dev, id, (await p.getProject(db, dev, id)).journeys[0].id, true);
    await p.handOver(db, dev, id);
    await expect(p.addDefect(db, dev, id, { title: "late", severity: "low" })).rejects.toThrow("Reopen it");
    await p.reopen(db, dev, id);
    await p.addDefect(db, dev, id, { title: "late", severity: "low" });
    expect((await p.getProject(db, dev, id)).blockers).toEqual(["Fix 1 open defect"]);
  });
});

describe("demo", () => {
  it("gives each visitor a separate sample and removes old ones", async () => {
    const a = await startDemo(db), ua = (await auth.userFromToken(db, a.session.token))!;
    expect((await p.getProject(db, ua.id, a.projectId)).blockers).toEqual(["Verify 1 user journey", "Fix 1 open defect"]);
    await db.update(schema.users).set({ createdAt: new Date(0) }).where(eq(schema.users.id, ua.id));
    const b = await startDemo(db), ub = (await auth.userFromToken(db, b.session.token))!;
    expect(await auth.userFromToken(db, a.session.token)).toBeNull();
    await expect(p.getProject(db, ub.id, a.projectId)).rejects.toThrow("not found");
    expect(await auth.userFromToken(db, (await auth.createSession(db, dev)).token)).not.toBeNull(); // real accounts stay
  });
  it("does not make samples for link previews and prefetches", () => {
    const h = (o: Record<string, string>) => isRobot(new Headers(o)), chrome = "Mozilla/5.0 (Macintosh) Chrome/150.0 Safari/537.36";
    expect(h({ "user-agent": chrome })).toBe(false);
    expect(h({ "user-agent": "LinkedInBot/1.0" })).toBe(true);
    expect(h({ "user-agent": chrome, "sec-purpose": "prefetch" })).toBe(true);
  });
});
