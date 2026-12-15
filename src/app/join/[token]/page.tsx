import { redirect } from "next/navigation";
import { joinAction } from "@/app/actions";
import { ActionForm } from "@/app/form";
import { currentUser } from "@/lib/session";

export default async function Join({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!(await currentUser())) redirect(`/login?next=${encodeURIComponent(`/join/${token}`)}`);
  return (
    <div className="max-w-md">
      <h1 className="text-3xl font-bold">Join this project as the client</h1>
      <p className="mt-2">You will see its progress and can report defects.</p>
      <ActionForm action={joinAction.bind(null, token)} label="Join project" main className="mt-6" />
    </div>
  );
}
