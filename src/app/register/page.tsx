import { AuthPage } from "../auth-page";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  return <AuthPage mode="register" next={typeof next === "string" ? next : undefined} />;
}
