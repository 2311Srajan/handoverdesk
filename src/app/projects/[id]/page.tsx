import { notFound } from "next/navigation";
import { projectAction } from "@/app/actions";
import { ActionForm } from "@/app/form";
import { db } from "@/db";
import { AppError } from "@/lib/errors";
import { idInput } from "@/lib/input";
import { getProject } from "@/lib/projects";
import { requireUser } from "@/lib/session";

export default async function Project({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(), { id } = await params;
  if (!idInput.safeParse(id).success) notFound();
  const p = await getProject(db(), user.id, id).catch((e) => { if (e instanceof AppError) notFound(); throw e; });
  const act = projectAction.bind(null, id), dev = p.role === "developer", done = p.handedOverAt !== null, ready = p.blockers.length === 0;
  return (
    <>
      <h1 className="text-3xl font-bold">{p.name}</h1>
      <p className="mt-2 max-w-prose whitespace-pre-wrap">{p.brief}</p>

      <section aria-label="Handover status" className={`mt-8 rounded-lg p-6 ${done || ready ? "bg-go" : "bg-hold"}`}>
        <h2 className="text-2xl font-bold">{done ? "Handed over" : ready ? "Ready to hand over" : "Not ready to hand over"}</h2>
        {done && <p className="mt-1">On {p.handedOverAt!.toLocaleDateString("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" })}. Reopen the project to make changes.</p>}
        {!done && !ready && <ul className="mt-2 list-disc pl-5">{p.blockers.map((b) => <li key={b}>{b}</li>)}</ul>}
        {dev && (done || ready) && <ActionForm action={act} hidden={{ do: done ? "reopen" : "hand-over" }} label={done ? "Reopen project" : "Hand over to client"} main={!done} className="mt-4" />}
      </section>

      <div className="mt-10 grid gap-12 md:grid-cols-2">
        <section>
          <h2 className="text-xl font-bold">User journeys</h2>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {p.journeys.map((j) => (
              <li key={j.id} className="flex items-center justify-between gap-4 py-3">
                <span className="min-w-0 wrap-anywhere">{j.title}<br /><span className="text-sm">{j.verifiedAt ? "Verified" : "Not verified"}</span></span>
                {dev && !done && <ActionForm action={act} hidden={{ do: j.verifiedAt ? "unverify" : "verify", id: j.id }} label={j.verifiedAt ? "Undo" : "Verify"} ariaLabel={`${j.verifiedAt ? "Undo" : "Verify"}: ${j.title}`} />}
              </li>
            ))}
            {p.journeys.length === 0 && <li className="py-3">None yet.</li>}
          </ul>
          {dev && !done && <ActionForm action={act} hidden={{ do: "add-journey" }} label="Add journey" className="mt-4 grid gap-3">
            <label className="font-semibold">What must a user be able to do?<input name="title" required maxLength={200} className="field" /></label>
          </ActionForm>}
        </section>

        <section>
          <h2 className="text-xl font-bold">Defects</h2>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {p.defects.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-4 py-3">
                <span className="min-w-0 wrap-anywhere">{d.title}<br /><span className="text-sm">{d.fixedAt ? "Fixed" : "Open"}, {d.severity} severity{d.reporter && `, reported by ${d.reporter}`}</span></span>
                {dev && !done && <ActionForm action={act} hidden={{ do: d.fixedAt ? "unfix" : "fix", id: d.id }} label={d.fixedAt ? "Undo" : "Mark fixed"} ariaLabel={`${d.fixedAt ? "Undo" : "Mark fixed"}: ${d.title}`} />}
              </li>
            ))}
            {p.defects.length === 0 && <li className="py-3">None reported.</li>}
          </ul>
          {!done && <ActionForm action={act} hidden={{ do: "add-defect" }} label="Report defect" className="mt-4 grid gap-3">
            <label className="font-semibold">What is wrong?<input name="title" required maxLength={200} className="field" /></label>
            <label className="font-semibold">Severity<select name="severity" defaultValue="medium" className="field"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
          </ActionForm>}
        </section>
      </div>

      <section className="mt-12 max-w-xl">
        <h2 className="text-xl font-bold">Client</h2>
        {p.clientName ? <p className="mt-2">{p.clientName} has joined this project.</p> : dev && <>
          <p className="mt-2">{p.invitePending ? "An invite is waiting. Creating a new link cancels the old one." : "Invite the client to follow progress and report defects."}</p>
          <ActionForm action={act} hidden={{ do: "invite" }} label="Create invite link" className="mt-3" />
        </>}
      </section>
    </>
  );
}
