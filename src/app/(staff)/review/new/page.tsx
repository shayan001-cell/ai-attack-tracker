import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card, PageLoading, linkClass } from "@/components/ui";
import { requireStaff } from "@/lib/authz";
import { countryOptions } from "@/lib/countries";
import { createIncidentAction } from "../actions";
import { EMPTY_INCIDENT, IncidentForm } from "../incident-form";

export const metadata: Metadata = { title: "Add an incident" };

async function NewContent() {
  await requireStaff("REVIEWER");
  return (
    <Card>
      <IncidentForm action={createIncidentAction} initial={EMPTY_INCIDENT} countryOptions={countryOptions()} mode="create" />
    </Card>
  );
}

export default function NewIncidentPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <p className="mb-2 text-sm">
        <Link href="/review" className={linkClass}>
          Back to the review queue
        </Link>
      </p>
      <h1 className="mb-2 text-2xl font-bold">Add an incident</h1>
      <p className="mb-4 text-slate-800">
        The incident joins the queue as New. It is not published until it is approved.
      </p>
      <Suspense fallback={<PageLoading />}>
        <NewContent />
      </Suspense>
    </div>
  );
}
