"use client";

import { useActionState } from "react";
import { Alert, Field, buttonClass } from "@/components/ui";
import { acceptInviteAction } from "./actions";

export function AcceptInviteForm({ token, minLength }: { token: string; minLength: number }) {
  const [state, action, pending] = useActionState(acceptInviteAction, null);
  return (
    <form action={action} className="space-y-4">
      {state && !state.ok ? <Alert>{state.message}</Alert> : null}
      <input type="hidden" name="token" value={token} />
      <Field id="name" name="name" label="Your name" autoComplete="name" required maxLength={100} />
      <Field
        id="password"
        name="password"
        type="password"
        label="Choose a password"
        hint={`At least ${minLength} characters.`}
        autoComplete="new-password"
        minLength={minLength}
        maxLength={128}
        required
      />
      <Field
        id="confirm"
        name="confirm"
        type="password"
        label="Repeat the password"
        autoComplete="new-password"
        required
      />
      <button type="submit" className={`${buttonClass} w-full`} disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </button>
    </form>
  );
}
