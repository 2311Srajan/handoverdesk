import Link from "next/link";
import { redirect } from "next/navigation";
import { isDemoEmail } from "@/lib/demo";
import { currentUser } from "@/lib/session";
import { demoAction, loginAction, registerAction } from "./actions";
import { ActionForm } from "./form";

export async function AuthPage({ mode, next }: { mode: "login" | "register"; next?: string }) {
  const user = await currentUser();
  if (user && !isDemoEmail(user.email)) redirect("/");
  const reg = mode === "register", q = next ? `?next=${encodeURIComponent(next)}` : "";
  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-3xl font-bold">{reg ? "Create your account" : "Sign in"}</h1>
      <p className="mt-2">Hand a build back only when every user journey is verified and every defect is fixed.</p>
      {!next && <section className="mt-6 rounded-lg bg-go p-5">
        <p className="font-semibold">Just looking? Open a sample project. No account needed.</p>
        <ActionForm action={demoAction} label="Try the demo" main className="mt-3" />
        <p className="mt-2 text-sm">The sample is deleted after about a day.</p>
      </section>}
      <ActionForm action={reg ? registerAction : loginAction} label={reg ? "Create account" : "Sign in"} main className="mt-6 grid gap-4" hidden={next ? { next } : undefined}>
        {reg && <label className="font-semibold">Name<input name="name" required maxLength={80} autoComplete="name" className="field" /></label>}
        <label className="font-semibold">Email<input name="email" type="email" required autoComplete="email" className="field" /></label>
        <label className="font-semibold">Password{reg && " (at least 10 characters)"}<input name="password" type="password" required minLength={reg ? 10 : undefined} autoComplete={reg ? "new-password" : "current-password"} className="field" /></label>
      </ActionForm>
      <p className="mt-6">{reg ? "Already have an account? " : "New here? "}<Link className="font-semibold text-brand underline" href={(reg ? "/login" : "/register") + q}>{reg ? "Sign in" : "Create an account"}</Link></p>
    </div>
  );
}
