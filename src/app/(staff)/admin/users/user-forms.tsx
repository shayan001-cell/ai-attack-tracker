"use client";

import { useActionState, useState } from "react";
import {
  Alert,
  Field,
  buttonClass,
  inputClass,
  secondaryButtonClass,
} from "@/components/ui";
import { inviteAction, revokeInviteAction, updateUserAction } from "./actions";

export function InviteForm() {
  const [state, action, pending] = useActionState(inviteAction, null);
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-4">
      <form action={action} className="grid gap-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
        <Field id="invite-email" name="email" type="email" label="Email" autoComplete="off" required />
        <div>
          <label htmlFor="invite-role" className="mb-1 block text-sm font-semibold">
            Role
          </label>
          <select id="invite-role" name="role" className={inputClass} defaultValue="REVIEWER">
            <option value="REVIEWER">Reviewer</option>
            <option value="ADMIN">Admin</option>
          </select>
        </div>
        <button type="submit" className={buttonClass} disabled={pending}>
          {pending ? "Creating…" : "Create invitation"}
        </button>
      </form>
      {state ? <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert> : null}
      {state?.ok && state.link ? (
        <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <label htmlFor="invite-link" className="mb-1 block text-sm font-semibold">
              Invitation link (shown only once)
            </label>
            <input
              id="invite-link"
              readOnly
              value={state.link}
              className={`${inputClass} font-mono text-sm`}
              onFocus={(event) => event.currentTarget.select()}
            />
          </div>
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={async () => {
              await navigator.clipboard.writeText(state.link!);
              setCopied(true);
            }}
          >
            {copied ? "Copied" : "Copy link"}
          </button>
          <p role="status" className="sr-only">
            {copied ? "Link copied to clipboard" : ""}
          </p>
        </div>
      ) : null}
    </div>
  );
}

export function RevokeInviteForm({ inviteId, email }: { inviteId: string; email: string }) {
  const [state, action, pending] = useActionState(revokeInviteAction, null);
  return (
    <form action={action}>
      <input type="hidden" name="inviteId" value={inviteId} />
      <button type="submit" className={secondaryButtonClass} disabled={pending}>
        {pending ? "Cancelling…" : "Cancel"}
        <span className="sr-only"> invitation for {email}</span>
      </button>
      {state && !state.ok ? <Alert>{state.message}</Alert> : null}
    </form>
  );
}

export function ManageUserForm({
  user,
}: {
  user: { id: string; name: string; role: "REVIEWER" | "ADMIN"; active: boolean };
}) {
  const [state, action, pending] = useActionState(updateUserAction, null);
  const id = `user-${user.id}`;
  return (
    <details className="group">
      <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-slate-400 bg-white px-4 text-sm font-semibold hover:bg-slate-100">
        Manage<span className="sr-only"> {user.name}</span>
      </summary>
      <form action={action} className="mt-3 space-y-3 rounded-md border border-slate-300 bg-slate-50 p-4">
        <input type="hidden" name="userId" value={user.id} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`${id}-role`} className="mb-1 block text-sm font-semibold">
              Role
            </label>
            <select id={`${id}-role`} name="role" className={inputClass} defaultValue={user.role}>
              <option value="REVIEWER">Reviewer</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-active`} className="mb-1 block text-sm font-semibold">
              Status
            </label>
            <select
              id={`${id}-active`}
              name="active"
              className={inputClass}
              defaultValue={String(user.active)}
            >
              <option value="true">Active</option>
              <option value="false">Disabled (signed out, cannot sign in)</option>
            </select>
          </div>
        </div>
        <Field
          id={`${id}-reason`}
          name="reason"
          label="Reason for the change"
          hint="Recorded in the audit log."
          required
          minLength={3}
          maxLength={300}
        />
        <button type="submit" className={buttonClass} disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </button>
        {state ? <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert> : null}
      </form>
    </details>
  );
}
