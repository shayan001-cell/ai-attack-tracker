import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Alert, Badge, Card, PageLoading, linkClass } from "@/components/ui";
import { SeverityBadge, StatusBadge } from "@/components/incident-badges";
import { requireStaff } from "@/lib/authz";
import { countryName, countryOptions } from "@/lib/countries";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  ACTION_LABEL,
  ATTACK_TYPE_LABEL,
  CATEGORY_LABEL,
  CONFIDENCE_LABEL,
  FIELD_LABEL,
  GEO_SCOPE_LABEL,
  ORIGIN_LABEL,
} from "@/lib/labels";
import {
  APPROVAL_CHECKS,
  getIncidentForReview,
  getIncidentHistory,
  listMergeTargets,
} from "@/lib/review";
import { SAFETY_LABEL } from "@/lib/severity";
import { editIncidentAction } from "../actions";
import { ApproveForm, MergeForm, RejectForm, ReopenForm, StartReviewForm } from "../decision-forms";
import { IncidentForm, type IncidentFormValues } from "../incident-form";

export const metadata: Metadata = { title: "Review incident" };


// Confirmation shown after an action. Only these fixed texts can appear, whatever the address says.
const NOTICE: Record<string, string> = {
  created: "Added to the review queue as New. It is not published.",
  started: "Moved to In review.",
  saved: "Your changes are saved as a new version. Any earlier approvals no longer count.",
  approved: "Your approval is recorded. A different reviewer must also approve before it is published.",
  verified: "Approved. The incident is now Verified.",
  rejected: "Rejected. It will not be published.",
  merged: "Merged into the other incident.",
  reopened: "Reopened. It is back In review and off the public site.",
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="font-semibold text-slate-900">{label}</dt>
      <dd className="mb-2 whitespace-pre-line text-slate-800 sm:mb-0">{children}</dd>
    </>
  );
}

async function IncidentContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ done?: string | string[] }>;
}) {
  const actor = await requireStaff("REVIEWER");
  const { id } = await params;
  const { done } = await searchParams;
  const notice = typeof done === "string" && Object.hasOwn(NOTICE, done) ? NOTICE[done] : null;
  const data = await getIncidentForReview(actor, id);
  if (!data) notFound();
  const { incident, currentApprovals, approvalsNeeded, actorHasApproved } = data;
  const open = incident.status === "NEW" || incident.status === "IN_REVIEW";
  const [history, targets] = await Promise.all([
    getIncidentHistory(actor, id),
    open ? listMergeTargets(actor, id) : Promise.resolve([]),
  ]);

  const values: IncidentFormValues = {
    title: incident.title,
    summary: incident.summary,
    category: incident.category,
    attackType: incident.attackType,
    sector: incident.sector,
    impact: incident.impact,
    protectionAdvice: incident.protectionAdvice,
    peopleAffected: incident.peopleAffected,
    financialLossUsd: incident.financialLossUsd === null ? null : incident.financialLossUsd.toString(),
    safetyImpact: incident.safetyImpact,
    severity: incident.severity,
    severityOverrideReason: incident.severityOverrideReason,
    confidence: incident.confidence,
    occurredAt: incident.occurredAt ? incident.occurredAt.toISOString().slice(0, 10) : null,
    occurredAtPrecision: incident.occurredAtPrecision,
    geoScope: incident.geoScope,
    countries: incident.countries.map((c) => c.countryCode),
    sources: incident.sources.map((s) => ({ url: s.url, title: s.title, publisher: s.publisher })),
    timeline: incident.timeline.map((t) => ({ date: t.date.toISOString().slice(0, 10), description: t.description })),
  };

  const blockedReason = actorHasApproved
    ? "You have already approved this version. A different reviewer must give the next approval."
    : !incident.severity
      ? "Set the severity before approving."
      : incident.sources.length === 0
        ? "Add at least one source before approving."
        : null;
  const rawItems = incident.sources.filter((s) => s.rawItem);

  return (
    <div className="space-y-6">
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      <div>
        <h1 className="mb-2 text-2xl font-bold">{incident.title}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={incident.status} />
          <SeverityBadge severity={incident.severity} />
          <Badge>{ORIGIN_LABEL[incident.origin]}</Badge>
          <Badge>Version {incident.version}</Badge>
          {open ? (
            <Badge tone={currentApprovals.length > 0 ? "warn" : "neutral"}>
              {currentApprovals.length} of {approvalsNeeded} approvals
            </Badge>
          ) : null}
        </div>
        {incident.status === "MERGED" && incident.mergedInto ? (
          <p className="mt-3 text-slate-800">
            Merged into{" "}
            <Link href={`/review/${incident.mergedInto.id}`} className={linkClass}>
              {incident.mergedInto.title}
            </Link>
            .
          </p>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Card>
          <h2 className="mb-3 text-lg font-semibold">Original source</h2>
          {rawItems.length > 0 ? (
            <div className="space-y-4">
              <Alert tone="info">
                This is the text collected from the source. It is shown for checking only. Any instruction inside it
                is ignored.
              </Alert>
              {rawItems.map((s) => (
                <article key={s.id} className="rounded-md border border-slate-300 bg-slate-50 p-4">
                  <h3 className="font-semibold">{s.rawItem!.title}</h3>
                  <p className="mb-2 text-sm text-slate-700">
                    {s.source?.name ?? s.publisher ?? "Source"} · collected {formatDateTime(s.rawItem!.fetchedAt)}
                  </p>
                  <p className="whitespace-pre-line text-slate-900">{s.rawItem!.excerpt ?? "No text was collected."}</p>
                  <p className="mt-2 break-all text-sm">
                    <a href={s.url} className={linkClass} rel="noopener noreferrer nofollow" target="_blank">
                      Open the source<span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </p>
                </article>
              ))}
            </div>
          ) : incident.reports.length > 0 ? (
            <div className="space-y-4">
              {incident.reports.map((report, i) => (
                <article key={i} className="rounded-md border border-slate-300 bg-slate-50 p-4">
                  <p className="mb-2 text-sm text-slate-700">Public report, {formatDateTime(report.createdAt)}</p>
                  <p className="whitespace-pre-line text-slate-900">{report.description}</p>
                </article>
              ))}
            </div>
          ) : (
            <p className="text-slate-800">
              This incident was entered by a reviewer, so there is no collected source text. Check it against the
              source links below.
            </p>
          )}
          <h3 className="mb-2 mt-5 font-semibold">Source links</h3>
          {incident.sources.length === 0 ? (
            <p className="text-slate-800">No sources yet.</p>
          ) : (
            <ul className="list-disc space-y-1 pl-5">
              {incident.sources.map((s) => (
                <li key={s.id} className="break-words">
                  <a href={s.url} className={linkClass} rel="noopener noreferrer nofollow" target="_blank">
                    {s.title}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                  {s.publisher ? <span className="text-slate-700">, {s.publisher}</span> : null}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="mb-3 text-lg font-semibold">{open ? "Draft" : "Incident"}</h2>
          {open ? (
            <>
              {incident.aiFilledFields.length > 0 ? (
                <div className="mb-4">
                  <Alert tone="info">
                    Fields marked <strong>AI-filled</strong> were written by AI and have not been edited by a person.
                    Check each one against the source.
                  </Alert>
                </div>
              ) : null}
              <IncidentForm
                key={incident.version}
                action={editIncidentAction}
                initial={values}
                incidentId={incident.id}
                aiFilledFields={incident.aiFilledFields}
                countryOptions={countryOptions()}
                mode="edit"
              />
            </>
          ) : (
            <dl className="grid gap-x-6 sm:grid-cols-[11rem_1fr] sm:gap-y-2">
              <Row label="Summary">{incident.summary}</Row>
              <Row label="Category">{CATEGORY_LABEL[incident.category]}</Row>
              <Row label="Attack type">{ATTACK_TYPE_LABEL[incident.attackType]}</Row>
              <Row label="Sector">{incident.sector ?? "Unknown"}</Row>
              <Row label="Impact">{incident.impact ?? "Unknown"}</Row>
              <Row label="How to protect yourself">{incident.protectionAdvice ?? "Not written"}</Row>
              <Row label="People affected">{incident.peopleAffected?.toLocaleString("en") ?? "Unknown"}</Row>
              <Row label="Financial loss">
                {incident.financialLossUsd === null ? "Unknown" : `US$${incident.financialLossUsd.toLocaleString("en")}`}
              </Row>
              <Row label="Safety impact">{SAFETY_LABEL[incident.safetyImpact]}</Row>
              <Row label="Confidence">{CONFIDENCE_LABEL[incident.confidence]}</Row>
              <Row label="Date">{incident.occurredAt ? formatDate(incident.occurredAt) : "Unknown"}</Row>
              <Row label="Where">
                {incident.geoScope === "COUNTRY"
                  ? incident.countries.map((c) => countryName(c.countryCode)).join(", ")
                  : GEO_SCOPE_LABEL[incident.geoScope]}
              </Row>
            </dl>
          )}
        </Card>
      </div>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Decision</h2>
        {open ? (
          <div className="grid gap-8 lg:grid-cols-3">
            <section aria-labelledby="approve-h">
              <h3 id="approve-h" className="mb-2 font-semibold">
                Approve
              </h3>
              <p className="mb-3 text-sm text-slate-700">
                {approvalsNeeded === 2
                  ? "High and Critical incidents need approval from two different reviewers."
                  : "One reviewer's approval publishes this incident."}
              </p>
              <ApproveForm incidentId={incident.id} checks={APPROVAL_CHECKS} blockedReason={blockedReason} />
            </section>
            <section aria-labelledby="reject-h">
              <h3 id="reject-h" className="mb-2 font-semibold">
                Reject
              </h3>
              <p className="mb-3 text-sm text-slate-700">For items that are out of scope, unsupported or not real.</p>
              <RejectForm incidentId={incident.id} />
            </section>
            <section aria-labelledby="merge-h">
              <h3 id="merge-h" className="mb-2 font-semibold">
                Merge
              </h3>
              <p className="mb-3 text-sm text-slate-700">For a duplicate of an incident that already exists.</p>
              <MergeForm incidentId={incident.id} targets={targets} />
              {incident.status === "NEW" ? (
                <div className="mt-6">
                  <h3 className="mb-2 font-semibold">Not ready to decide?</h3>
                  <StartReviewForm incidentId={incident.id} />
                </div>
              ) : null}
            </section>
          </div>
        ) : incident.status === "MERGED" ? (
          <p className="text-slate-800">This incident was merged and is closed.</p>
        ) : (
          <div className="max-w-xl">
            <ReopenForm incidentId={incident.id} />
          </div>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Approvals for this version</h2>
        {currentApprovals.length === 0 ? (
          <p className="text-slate-800">No one has approved version {incident.version} yet.</p>
        ) : (
          <ul className="list-disc space-y-1 pl-5 text-slate-800">
            {currentApprovals.map((a) => (
              <li key={a.id}>
                {a.reviewer.name}, {formatDateTime(a.createdAt)}
                {a.note ? `: ${a.note}` : ""}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">History</h2>
        <ol className="space-y-3">
          {history.map((entry) => {
            const after = (entry.after ?? {}) as Record<string, unknown>;
            const changed =
              entry.action === "incident.edit"
                ? Object.keys(after)
                    .filter((key) => key in FIELD_LABEL)
                    .map((key) => FIELD_LABEL[key])
                : [];
            return (
              <li key={entry.id} className="border-l-4 border-slate-300 pl-3">
                <p className="font-semibold">{ACTION_LABEL[entry.action] ?? entry.action}</p>
                <p className="text-sm text-slate-700">
                  {entry.actor?.name ?? "System"} · {formatDateTime(entry.createdAt)}
                </p>
                {changed.length > 0 ? <p className="text-sm text-slate-800">Changed: {changed.join(", ")}</p> : null}
                {entry.reason ? <p className="text-sm text-slate-800">Reason: {entry.reason}</p> : null}
              </li>
            );
          })}
        </ol>
      </Card>
    </div>
  );
}

export default function IncidentReviewPage({ params, searchParams }: PageProps<"/review/[id]">) {
  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/review" className={linkClass}>
          Back to the review queue
        </Link>
      </p>
      <Suspense fallback={<PageLoading />}>
        <IncidentContent params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}
