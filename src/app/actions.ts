"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { z } from "zod";
import { db } from "@/db";
import * as auth from "@/lib/auth";
import { startDemo } from "@/lib/demo";
import { AppError } from "@/lib/errors";
import * as input from "@/lib/input";
import * as projects from "@/lib/projects";
import { COOKIE, requireUser, setSession } from "@/lib/session";

export type State = { error?: string; invite?: string } | undefined;

/** Turns expected problems into a message. Anything else is logged and hidden from the user. */
async function attempt<T>(work: () => Promise<T>): Promise<{ ok: T } | { error: string }> {
  try { return { ok: await work() }; }
  catch (e) {
    if (e instanceof AppError) return { error: e.message };
    console.error(e);
    return { error: "Something went wrong. Try again." };
  }
}

function read<S extends z.ZodType>(schema: S, form: FormData): z.infer<S> {
  const r = schema.safeParse(Object.fromEntries(form));
  if (!r.success) throw new AppError(r.error.issues[0].message);
  return r.data;
}

/** Only an invite page may be a return address, so the form can't send people to another site. */
const nextPath = (form: FormData) => {
  const n = String(form.get("next") ?? "");
  return /^\/join\/[\w-]{43}$/.test(n) ? n : "/";
};

export async function registerAction(_: State, form: FormData): Promise<State> {
  const r = await attempt(async () => setSession(await auth.register(db(), read(input.registerInput, form))));
  if ("error" in r) return r;
  redirect(nextPath(form));
}

export async function loginAction(_: State, form: FormData): Promise<State> {
  const r = await attempt(async () => setSession(await auth.login(db(), read(input.loginInput, form))));
  if ("error" in r) return r;
  redirect(nextPath(form));
}

export async function demoAction(): Promise<State> {
  const r = await attempt(async () => { const d = await startDemo(db()); await setSession(d.session); return d.projectId; });
  if ("error" in r) return r;
  redirect(`/projects/${r.ok}`);
}

export async function logoutAction() {
  const jar = await cookies(), token = jar.get(COOKIE)?.value;
  if (token) await auth.endSession(db(), token);
  jar.delete(COOKIE);
  redirect("/login");
}

export async function createProjectAction(_: State, form: FormData): Promise<State> {
  const user = await requireUser();
  const r = await attempt(() => projects.createProject(db(), user.id, read(input.projectInput, form)));
  if ("error" in r) return r;
  redirect(`/projects/${r.ok}`);
}

export async function joinAction(token: string, _: State): Promise<State> {
  const user = await requireUser();
  const r = await attempt(() => projects.acceptInvite(db(), user.id, String(token)));
  if ("error" in r) return r;
  redirect(`/projects/${r.ok}`);
}

/** All buttons and small forms on the project page. The form's "do" field says which one. */
export async function projectAction(projectId: string, _: State, form: FormData): Promise<State> {
  const user = await requireUser();
  const r = await attempt(async () => {
    const pid = input.idInput.safeParse(projectId);
    if (!pid.success) throw new AppError("Project not found.");
    const p = pid.data, d = db();
    const item = () => { const i = input.idInput.safeParse(form.get("id")); if (!i.success) throw new AppError("Item not found."); return i.data; };
    switch (form.get("do")) {
      case "add-journey": await projects.addJourney(d, user.id, p, read(input.journeyInput, form)); break;
      case "verify": await projects.setJourney(d, user.id, p, item(), true); break;
      case "unverify": await projects.setJourney(d, user.id, p, item(), false); break;
      case "add-defect": await projects.addDefect(d, user.id, p, read(input.defectInput, form)); break;
      case "fix": await projects.setDefect(d, user.id, p, item(), true); break;
      case "unfix": await projects.setDefect(d, user.id, p, item(), false); break;
      case "hand-over": await projects.handOver(d, user.id, p); break;
      case "reopen": await projects.reopen(d, user.id, p); break;
      case "invite": return projects.createInvite(d, user.id, p);
      default: throw new AppError("Unknown action.");
    }
  });
  if ("error" in r) return r;
  revalidatePath(`/projects/${projectId}`);
  return r.ok ? { invite: `/join/${r.ok}` } : undefined;
}
