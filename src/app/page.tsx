import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { listProjects } from "@/lib/projects";
import { currentUser } from "@/lib/session";
import { createProjectAction } from "./actions";
import { ActionForm } from "./form";

export default async function Home() {
  const user = (await currentUser()) ?? redirect("/demo");
  const items = await listProjects(db(), user.id);
  return (
    <div className="grid gap-12 md:grid-cols-[3fr_2fr]">
      <section>
        <h1 className="text-3xl font-bold">Your projects</h1>
        {items.length === 0 && <p className="mt-4">No projects yet. Create one, or open the invite link your developer sent you.</p>}
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {items.map((p) => (
            <li key={p.id}>
              <Link href={`/projects/${p.id}`} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-4 hover:bg-ink/5">
                <span className="text-lg font-semibold">{p.name}</span>
                <span>{p.handedOverAt ? "Handed over" : `${p.unverified} to verify, ${p.open} open ${p.open === 1 ? "defect" : "defects"}`}{p.ownerId !== user.id && " (client)"}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="text-xl font-bold">New project</h2>
        <ActionForm action={createProjectAction} label="Create project" main className="mt-4 grid gap-4">
          <label className="font-semibold">Project name<input name="name" required maxLength={100} className="field" /></label>
          <label className="font-semibold">Brief: what did the client ask for?<textarea name="brief" required maxLength={2000} rows={5} className="field" /></label>
        </ActionForm>
      </section>
    </div>
  );
}
