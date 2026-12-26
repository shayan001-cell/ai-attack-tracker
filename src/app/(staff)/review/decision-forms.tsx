"use client";

import { useActionState } from "react";
import type { ActionState } from "@/lib/action-result";
import { STATUS_LABEL } from "@/lib/labels";
import { Alert, Field, buttonClass, dangerButtonClass, inputClass, secondaryButtonClass } from "@/components/ui";
import {
  approveAction,
  loadSampleAction,
  mergeAction,
  rejectAction,
  reopenAction,
  startReviewAction,
} from "./actions";

function Result({ state }: { state: ActionState }) {
  if (!state) return null;
  return <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>;
}

export function StartReviewForm({ incidentId }: { incidentId: string }) {
  const [state, action, pending] = useActionState(startReviewAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="incidentId" value={incidentId} />
      <button type="submit" className={secondaryButtonClass} disabled={pending}>
        {pending ? "Moving…" : "Start review"}
      </button>
      <Result state={state} />
    </form>
  );
}

export function ApproveForm({
  incidentId,
  checks,
  blockedReason,
}: {
  incidentId: string;
  checks: readonly { key: string; label: string }[];
  blockedReason: string | null;
}) {
  const [state, action, pending] = useActionState(approveAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="incidentId" value={incidentId} />
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-semibold">Before approving, confirm each point</legend>
        {checks.map((check) => (
          <label key={check.key} className="flex min-h-8 items-start gap-2 text-sm text-slate-900">
            <input type="checkbox" name="confirmed" value={check.key} className="mt-0.5 h-5 w-5 shrink-0" />
            {check.label}
          </label>
        ))}
      </fieldset>
      <Field id="approve-note" name="note" label="Note (optional)" maxLength={1000} />
      {blockedReason ? <Alert tone="info">{blockedReason}</Alert> : null}
      <button type="submit" className={buttonClass} disabled={pending || blockedReason !== null}>
        {pending ? "Approving…" : "Approve"}
      </button>
      <Result state={state} />
    </form>
  );
}

export function RejectForm({ incidentId }: { incidentId: string }) {
  const [state, action, pending] = useActionState(rejectAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="incidentId" value={incidentId} />
      <Field id="reject-reason" name="reason" label="Reason for rejecting" required minLength={3} maxLength={1000} />
      <button type="submit" className={dangerButtonClass} disabled={pending}>
        {pending ? "Rejecting…" : "Reject"}
      </button>
      <Result state={state} />
    </form>
  );
}

export function MergeForm({
  incidentId,
  targets,
}: {
  incidentId: string;
  targets: { id: string; title: string; status: keyof typeof STATUS_LABEL }[];
}) {
  const [state, action, pending] = useActionState(mergeAction, null);
  if (targets.length === 0) return <p className="text-sm text-slate-700">There is no other incident to merge into.</p>;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="incidentId" value={incidentId} />
      <div>
        <label htmlFor="merge-target" className="mb-1 block text-sm font-semibold">
          This is a duplicate of
        </label>
        <select id="merge-target" name="targetId" className={inputClass} required defaultValue="">
          <option value="" disabled>
            Choose an incident
          </option>
          {targets.map((target) => (
            <option key={target.id} value={target.id}>
              {target.title} ({STATUS_LABEL[target.status]})
            </option>
          ))}
        </select>
      </div>
      <Field id="merge-reason" name="reason" label="Reason for merging" required minLength={3} maxLength={1000} />
      <button type="submit" className={secondaryButtonClass} disabled={pending}>
        {pending ? "Merging…" : "Merge"}
      </button>
      <Result state={state} />
    </form>
  );
}

export function ReopenForm({ incidentId }: { incidentId: string }) {
  const [state, action, pending] = useActionState(reopenAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="incidentId" value={incidentId} />
      <Field
        id="reopen-reason"
        name="reason"
        label="Reason for reopening"
        hint="The incident leaves the public site until it is approved again."
        required
        minLength={3}
        maxLength={1000}
      />
      <button type="submit" className={secondaryButtonClass} disabled={pending}>
        {pending ? "Reopening…" : "Reopen for review"}
      </button>
      <Result state={state} />
    </form>
  );
}

export function LoadSampleForm() {
  const [state, action, pending] = useActionState(loadSampleAction, null);
  return (
    <form action={action} className="space-y-3">
      <button type="submit" className={secondaryButtonClass} disabled={pending}>
        {pending ? "Loading…" : "Load sample incidents"}
      </button>
      <Result state={state} />
    </form>
  );
}
