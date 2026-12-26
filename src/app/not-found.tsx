import Link from "next/link";
import { linkClass } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl py-10 text-center">
      <h1 className="mb-2 text-2xl font-bold">Page not found</h1>
      <p className="mb-6 text-slate-800">There is nothing at this address.</p>
      <Link href="/" className={linkClass}>
        Go to the home page
      </Link>
    </div>
  );
}
