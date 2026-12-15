import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { userFromToken } from "./auth";

export const COOKIE = "session";

export const currentUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? userFromToken(db(), token) : null;
});

export async function requireUser() {
  return (await currentUser()) ?? redirect("/login");
}

export async function setSession(s: { token: string; expiresAt: Date }) {
  (await cookies()).set(COOKIE, s.token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires: s.expiresAt });
}
