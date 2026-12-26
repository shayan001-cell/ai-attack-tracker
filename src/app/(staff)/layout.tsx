import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui";
import { getActor } from "@/lib/authz";
import { hasRole } from "@/lib/permissions";
import { SignOutButton } from "./sign-out-button";

export const metadata: Metadata = { robots: { index: false, follow: false } };

const navLink =
  "inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-slate-900 hover:bg-slate-100";

async function StaffNav() {
  const actor = await getActor();
  if (!actor) return null;
  return (
    <nav aria-label="Staff" className="mb-6 rounded-lg border border-slate-300 bg-white px-2 py-1">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <ul className="flex flex-wrap items-center">
          <li>
            <Link href="/review" className={navLink}>
              Review queue
            </Link>
          </li>
          <li>
            <Link href="/audit" className={navLink}>
              Audit log
            </Link>
          </li>
          {hasRole(actor, "ADMIN") ? (
            <li>
              <Link href="/admin/users" className={navLink}>
                Users
              </Link>
            </li>
          ) : null}
          <li>
            <Link href="/account" className={navLink}>
              My account
            </Link>
          </li>
        </ul>
        <div className="flex flex-wrap items-center gap-2 px-3 text-sm text-slate-800">
          <span>{actor.name}</span>
          <Badge>{actor.role === "ADMIN" ? "Admin" : "Reviewer"}</Badge>
          <SignOutButton />
        </div>
      </div>
    </nav>
  );
}

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={<div className="mb-6 h-14 rounded-lg border border-slate-300 bg-white" />}>
        <StaffNav />
      </Suspense>
      {children}
    </>
  );
}
