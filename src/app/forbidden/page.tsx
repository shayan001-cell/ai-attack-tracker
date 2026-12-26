import type { Metadata } from "next";
import Link from "next/link";
import { linkClass } from "@/components/ui";

export const metadata: Metadata = { title: "Not allowed", robots: { index: false } };

export default function ForbiddenPage() {
  return (
    <div className="mx-auto max-w-xl py-10 text-center">
      <h1 className="mb-2 text-2xl font-bold">You are not allowed to view this page</h1>
      <p className="mb-6 text-slate-800">
        Your account does not have the role this page needs. Ask an admin if you think this is a
        mistake.
      </p>
      <Link href="/review" className={linkClass}>
        Go to the review queue
      </Link>
    </div>
  );
}
