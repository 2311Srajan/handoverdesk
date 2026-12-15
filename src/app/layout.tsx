import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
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
            <Link href="/" className="text-xl font-bold">HandoverDesk</Link>
            {user && <form action={logoutAction} className="flex items-center gap-4"><span>{user.name}</span><button className="min-h-11 cursor-pointer underline">Sign out</button></form>}
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-5 py-10">{children}</main>
      </body>
    </html>
  );
}
