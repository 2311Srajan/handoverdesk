import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { isDemoEmail } from "@/lib/demo";
import { currentUser } from "@/lib/session";
import { logoutAction } from "./actions";
import "./globals.css";

export const metadata: Metadata = { title: "HandoverDesk", description: "Hand a build back to a client only when every user journey is verified and every defect is fixed." };
export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="en">
      <body>
        <header className="bg-ink text-paper">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-4">
            {user ? <Link href="/" className="text-xl font-bold">HandoverDesk</Link> : <a href="/" className="text-xl font-bold">HandoverDesk</a>}
            {user && <form action={logoutAction} className="flex items-center gap-4"><span>{user.name}</span><button className="min-h-11 cursor-pointer underline">Sign out</button></form>}
          </div>
        </header>
        {user && isDemoEmail(user.email) && <p className="bg-go px-5 py-3 text-center">This is a sample project. Change anything you like; it is deleted after about a day. <Link href="/register" className="font-semibold underline">Create your own account</Link></p>}
        <main className="mx-auto max-w-5xl px-5 py-10">{children}</main>
      </body>
    </html>
  );
}
