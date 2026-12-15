import { and, asc, count, desc, eq, isNull, or } from "drizzle-orm";
import type { z } from "zod";
import { defects, journeys, projects, users } from "@/db/schema";
import type { Db } from "@/db/types";
import { hashToken, newToken } from "./auth";
import { AppError } from "./errors";
import type { defectInput, journeyInput, projectInput } from "./input";

type Role = "developer" | "client";

/** Every read and write goes through here. A project you are not part of looks the same as one that does not exist. */
async function access(db: Db, userId: string, projectId: string, need?: Role, lock = false) {
  const q = db.select().from(projects).where(and(eq(projects.id, projectId), or(eq(projects.ownerId, userId), eq(projects.clientId, userId))));
  const [project] = await (lock ? q.for("update") : q);
  if (!project) throw new AppError("Project not found.");
  const role: Role = project.ownerId === userId ? "developer" : "client";
  if (need && role !== need) throw new AppError("Only the developer can do this.");
  return { project, role };
}

/** Locks the project row, so nothing can be added while a handover is being decided. */
const change = <T>(db: Db, userId: string, projectId: string, need: Role | undefined, work: (tx: Db) => Promise<T>) =>
  db.transaction(async (tx) => {
    const { project } = await access(tx as Db, userId, projectId, need, true);
    if (project.handedOverAt) throw new AppError("This project is handed over. Reopen it to make changes.");
    return work(tx as Db);
  });

export const listProjects = (db: Db, userId: string) =>
  db.select({
    id: projects.id, name: projects.name, ownerId: projects.ownerId, handedOverAt: projects.handedOverAt,
    unverified: db.$count(journeys, and(eq(journeys.projectId, projects.id), isNull(journeys.verifiedAt))),
    open: db.$count(defects, and(eq(defects.projectId, projects.id), isNull(defects.fixedAt))),
  }).from(projects).where(or(eq(projects.ownerId, userId), eq(projects.clientId, userId))).orderBy(desc(projects.createdAt));

export async function getProject(db: Db, userId: string, projectId: string) {
  const { project, role } = await access(db, userId, projectId);
  const { inviteHash, ...safe } = project;
  const [js, ds, [client]] = await Promise.all([
    db.select().from(journeys).where(eq(journeys.projectId, projectId)).orderBy(asc(journeys.createdAt)),
    db.select({ id: defects.id, title: defects.title, severity: defects.severity, fixedAt: defects.fixedAt, reporter: users.name }).from(defects)
      .leftJoin(users, eq(users.id, defects.reportedBy)).where(eq(defects.projectId, projectId)).orderBy(asc(defects.createdAt)),
    project.clientId ? db.select({ name: users.name }).from(users).where(eq(users.id, project.clientId)) : Promise.resolve([]),
  ]);
  return { ...safe, role, clientName: client?.name ?? null, invitePending: inviteHash !== null, journeys: js, defects: ds, blockers: blockers(js, ds) };
}

/** What still stops the handover. An empty list means the project is ready. */
export function blockers(js: { verifiedAt: Date | null }[], ds: { fixedAt: Date | null }[]) {
  const open = js.filter((j) => !j.verifiedAt).length, bugs = ds.filter((d) => !d.fixedAt).length, out: string[] = [];
  if (js.length === 0) out.push("Add at least one user journey");
  if (open) out.push(`Verify ${open} user ${open === 1 ? "journey" : "journeys"}`);
  if (bugs) out.push(`Fix ${bugs} open ${bugs === 1 ? "defect" : "defects"}`);
  return out;
}

export async function createProject(db: Db, userId: string, input: z.infer<typeof projectInput>) {
  const [p] = await db.insert(projects).values({ ...input, ownerId: userId }).returning({ id: projects.id });
  return p.id;
}

export const addJourney = (db: Db, userId: string, projectId: string, input: z.infer<typeof journeyInput>) =>
  change(db, userId, projectId, "developer", async (tx) => { await tx.insert(journeys).values({ ...input, projectId }); });

export const setJourney = (db: Db, userId: string, projectId: string, id: string, verified: boolean) =>
  change(db, userId, projectId, "developer", async (tx) => {
    await tx.update(journeys).set({ verifiedAt: verified ? new Date() : null }).where(and(eq(journeys.id, id), eq(journeys.projectId, projectId)));
  });

/** Both sides can report a defect. Only the developer can mark it fixed. */
export const addDefect = (db: Db, userId: string, projectId: string, input: z.infer<typeof defectInput>) =>
  change(db, userId, projectId, undefined, async (tx) => { await tx.insert(defects).values({ ...input, projectId, reportedBy: userId }); });

export const setDefect = (db: Db, userId: string, projectId: string, id: string, fixed: boolean) =>
  change(db, userId, projectId, "developer", async (tx) => {
    await tx.update(defects).set({ fixedAt: fixed ? new Date() : null }).where(and(eq(defects.id, id), eq(defects.projectId, projectId)));
  });

export const handOver = (db: Db, userId: string, projectId: string) =>
  change(db, userId, projectId, "developer", async (tx) => {
    const js = await tx.select().from(journeys).where(eq(journeys.projectId, projectId));
    const ds = await tx.select().from(defects).where(eq(defects.projectId, projectId));
    const left = blockers(js, ds);
    if (left.length) throw new AppError(`Not ready: ${left.join("; ")}.`);
    await tx.update(projects).set({ handedOverAt: new Date() }).where(eq(projects.id, projectId));
  });

export async function reopen(db: Db, userId: string, projectId: string) {
  await access(db, userId, projectId, "developer");
  await db.update(projects).set({ handedOverAt: null }).where(eq(projects.id, projectId));
}

/** Returns the secret once. A new invite replaces the old one. */
export async function createInvite(db: Db, userId: string, projectId: string) {
  const { project } = await access(db, userId, projectId, "developer");
  if (project.clientId) throw new AppError("A client has already joined this project.");
  const token = newToken();
  await db.update(projects).set({ inviteHash: hashToken(token) }).where(eq(projects.id, projectId));
  return token;
}

/** Works once: the same statement sets the client and removes the invite. */
export async function acceptInvite(db: Db, userId: string, token: string) {
  const [own] = await db.select({ n: count() }).from(projects).where(and(eq(projects.inviteHash, hashToken(token)), eq(projects.ownerId, userId)));
  if (own.n) throw new AppError("This is your own project. Send the link to your client.");
  const [p] = await db.update(projects).set({ clientId: userId, inviteHash: null })
    .where(and(eq(projects.inviteHash, hashToken(token)), isNull(projects.clientId))).returning({ id: projects.id });
  if (!p) throw new AppError("This invite link is not valid any more. Ask the developer for a new one.");
  return p.id;
}
