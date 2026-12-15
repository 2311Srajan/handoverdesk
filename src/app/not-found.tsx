import Link from "next/link";

export default function NotFound() {
  return <><h1 className="text-3xl font-bold">Page not found</h1><p className="mt-3">It may not exist, or you may not have access. <Link className="font-semibold text-brand underline" href="/">Go to your projects</Link></p></>;
}
