import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card, PageLoading, buttonClass, inputClass, linkClass } from "@/components/ui";
import { requireStaff } from "@/lib/authz";
import { formatDateTime } from "@/lib/format";
import { ACTION_LABEL } from "@/lib/labels";
import { listAudit } from "@/lib/review";

export const metadata: Metadata = { title: "Audit log" };

const ENTITY_TYPES = ["Incident", "User", "Invite"];

function show(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = JSON.stringify(value, null, 1);
  return text.length > 600 ? `${text.slice(0, 600)}…` : text;
}

async function AuditContent({ searchParams }: { searchParams: Promise<{ type?: string; page?: string }> }) {
  const actor = await requireStaff("REVIEWER");
  const params = await searchParams;
  const entityType = ENTITY_TYPES.includes(params.type ?? "") ? params.type : undefined;
  const { rows, total, page, pages } = await listAudit(actor, {
    entityType,
    page: Number.parseInt(params.page ?? "1", 10) || 1,
  });
  const query = (p: number) => `/audit?${entityType ? `type=${entityType}&` : ""}page=${p}`;

  return (
    <div className="space-y-4">
      <form method="get" className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="type" className="mb-1 block text-sm font-semibold">
            Show changes to
          </label>
          <select id="type" name="type" className={inputClass} defaultValue={entityType ?? ""}>
            <option value="">Everything</option>
            <option value="Incident">Incidents</option>
            <option value="User">Users</option>
            <option value="Invite">Invitations</option>
          </select>
        </div>
        <button type="submit" className={buttonClass}>
          Filter
        </button>
      </form>

      <p className="text-sm text-slate-700">
        {total.toLocaleString("en")} {total === 1 ? "entry" : "entries"}. Entries are never edited or deleted.
      </p>

      {rows.length === 0 ? (
        <Card>
          <p className="text-slate-800">Nothing has been recorded yet.</p>
        </Card>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.id}>
              <Card>
                <p className="font-semibold">
                  {ACTION_LABEL[row.action] ?? row.action}
                  {row.entityType === "Incident" && row.entityId ? (
                    <>
                      {" "}
                      <Link href={`/review/${row.entityId}`} className={`${linkClass} font-normal`}>
                        Open the incident
                      </Link>
                    </>
                  ) : null}
                </p>
                <p className="text-sm text-slate-700">
                  Who: {row.actor?.name ?? "System"} · When: {formatDateTime(row.createdAt)} · What: {row.entityType}
                </p>
                {row.reason ? <p className="mt-1 text-slate-800">Why: {row.reason}</p> : null}
                {row.before || row.after ? (
                  <details className="mt-2">
                    <summary className="inline-flex min-h-8 cursor-pointer items-center text-sm font-semibold text-indigo-800 underline underline-offset-2">
                      Show what changed
                    </summary>
                    <div className="mt-2 grid gap-3 sm:grid-cols-2">
                      <div>
                        <p className="text-sm font-semibold">Before</p>
                        <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-md bg-slate-100 p-3 text-xs">
                          {show(row.before) || "Nothing"}
                        </pre>
                      </div>
                      <div>
                        <p className="text-sm font-semibold">After</p>
                        <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-md bg-slate-100 p-3 text-xs">
                          {show(row.after) || "Nothing"}
                        </pre>
                      </div>
                    </div>
                  </details>
                ) : null}
              </Card>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 ? (
        <nav aria-label="Pages" className="flex items-center gap-4 text-sm">
          {page > 1 ? (
            <Link href={query(page - 1)} className={linkClass}>
              Previous
            </Link>
          ) : null}
          <span>
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Link href={query(page + 1)} className={linkClass}>
              Next
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}

export default function AuditPage({ searchParams }: PageProps<"/audit">) {
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Audit log</h1>
      <Suspense fallback={<PageLoading />}>
        <AuditContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
