import { redirect } from "next/navigation";
import { db } from "@/db";
import { isRobot, startDemo } from "@/lib/demo";
import { currentUser, setSession } from "@/lib/session";

/** Opens a sample project without a login. The home page sends every signed-out visitor here. */
export async function GET(request: Request) {
  if (await currentUser()) redirect("/");
  if (isRobot(request.headers)) redirect("/login"); // link previews must not create sample accounts
  let id: string;
  try { const d = await startDemo(db()); await setSession(d.session); id = d.projectId; }
  catch (e) { console.error(e); redirect("/login"); }
  redirect(`/projects/${id}`);
}

export const HEAD = () => new Response(null);
