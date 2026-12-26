import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge, Card, PageLoading, buttonClass, linkClass } from "@/components/ui";
import { SeverityBadge } from "@/components/incident-badges";
import { requireStaff } from "@/lib/authz";
import { isDemoMode } from "@/lib/env";
import { formatDate } from "@/lib/format";
import { ATTACK_TYPE_LABEL, ORIGIN_LABEL, STATUS_LABEL } from "@/lib/labels";
import { hasRole } from "@/lib/permissions";
import { QUEUE_PAGE_SIZE, QUEUE_STATUSES, getQueueCounts, listQueue } from "@/lib/review";
import { LoadSampleForm } from "./decision-forms";

export const metadata: Metadata = { title: "Review queue" };

type Status = (typeof QUEUE_STATUSES)[number];

const EMPTY_TEXT: Record<Status, string> = {
  NEW: "Nothing new is waiting for review.",
  IN_REVIEW: "Nothing is in review.",
  VERIFIED: "No incident has been verified yet.",
  REJECTED: "Nothing has been rejected.",
  MERGED: "Nothing has been merged.",
};

async function QueueContent({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const actor = await requireStaff("REVIEWER");
  const params = await searchParams;
  const status = (QUEUE_STATUSES as string[]).includes(params.status ?? "") ? (params.status as Status) : "NEW";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const [counts, incidents] = await Promise.all([getQueueCounts(actor), listQueue(actor, status, page)]);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const pages = Math.max(1, Math.ceil(counts[status] / QUEUE_PAGE_SIZE));

  return (
    <div className="space-y-4">
      <nav aria-label="Filter by status">
        <ul className="flex flex-wrap gap-2">
          {QUEUE_STATUSES.map((s) => (
            <li key={s}>
              <Link
                href={`/review?status=${s}`}
                aria-current={s === status ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-md border px-3 text-sm font-semibold ${
                  s === status
                    ? "border-indigo-700 bg-indigo-700 text-white"
                    : "border-slate-400 bg-white text-slate-900 hover:bg-slate-100"
                }`}
              >
                {STATUS_LABEL[s]} ({counts[s]})
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {incidents.length === 0 ? (
        <Card>
          <h2 className="mb-2 text-lg font-semibold">{EMPTY_TEXT[status]}</h2>
          <p className="text-slate-800">
            Incidents arrive here from the data sources, from public reports, or when a reviewer adds one by hand.
          </p>
          {total === 0 && isDemoMode() && hasRole(actor, "ADMIN") ? (
            <div className="mt-4">
              <p className="mb-2 text-slate-800">
                This site is in demo mode. You can load a few invented sample incidents to try the review tools.
              </p>
              <LoadSampleForm />
            </div>
          ) : null}
        </Card>
      ) : (
        <ul className="space-y-3">
          {incidents.map((incident) => (
            <li key={incident.id}>
              <Card>
                <h2 className="text-lg font-semibold">
                  <Link href={`/review/${incident.id}`} className={linkClass}>
                    {incident.title}
                  </Link>
                </h2>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <SeverityBadge severity={incident.severity} />
                  <Badge>{ATTACK_TYPE_LABEL[incident.attackType]}</Badge>
                  <Badge>{ORIGIN_LABEL[incident.origin]}</Badge>
                  {status === "NEW" || status === "IN_REVIEW" ? (
                    <Badge tone={incident.approvalCount > 0 ? "warn" : "neutral"}>
                      {incident.approvalCount} of {incident.approvalsNeeded} approvals
                    </Badge>
                  ) : null}
                </div>
                <p className="mt-2 text-sm text-slate-700">Added {formatDate(incident.createdAt)}</p>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 ? (
        <nav aria-label="Pages" className="flex items-center gap-4 text-sm">
          {page > 1 ? (
            <Link href={`/review?status=${status}&page=${page - 1}`} className={linkClass}>
              Previous
            </Link>
          ) : null}
          <span>
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Link href={`/review?status=${status}&page=${page + 1}`} className={linkClass}>
              Next
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}

export default function ReviewPage({ searchParams }: PageProps<"/review">) {
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Review queue</h1>
        <Link href="/review/new" className={buttonClass}>
          Add an incident
        </Link>
      </div>
      <Suspense fallback={<PageLoading />}>
        <QueueContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
