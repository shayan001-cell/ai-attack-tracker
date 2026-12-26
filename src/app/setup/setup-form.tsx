"use client";

import { useActionState } from "react";
import { Alert, Field, buttonClass } from "@/components/ui";
import { setupAction } from "./actions";

export function SetupForm({ code, minLength }: { code: string; minLength: number }) {
  const [state, action, pending] = useActionState(setupAction, null);
  return (
    <form action={action} className="space-y-4">
      {state && !state.ok ? <Alert>{state.message}</Alert> : null}
      <Field
        id="code"
        name="code"
        label="Setup code"
        hint="The code you were given with the setup link."
        defaultValue={code}
        autoComplete="off"
        required
      />
      <Field id="name" name="name" label="Your name" autoComplete="name" required maxLength={100} />
      <Field id="email" name="email" type="email" label="Your email" autoComplete="username" required />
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
        {pending ? "Creating account…" : "Create the admin account"}
      </button>
    </form>
  );
}
