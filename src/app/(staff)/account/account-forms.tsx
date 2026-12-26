"use client";

import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { Alert, Field, buttonClass, secondaryButtonClass } from "@/components/ui";

export function ChangePasswordForm({ minLength }: { minLength: number }) {
  const [state, setState] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const newPassword = String(form.get("new") ?? "");
    if (newPassword.length < minLength) {
      setState({ ok: false, message: `Use at least ${minLength} characters.` });
      return;
    }
    if (newPassword !== String(form.get("confirm") ?? "")) {
      setState({ ok: false, message: "The two new passwords do not match." });
      return;
    }
    setBusy(true);
    const result = await authClient.changePassword({
      currentPassword: String(form.get("current") ?? ""),
      newPassword,
      revokeOtherSessions: true,
    });
    setBusy(false);
    if (result.error) {
      setState({ ok: false, message: "Your current password is not correct." });
      return;
    }
    formEl.reset();
    setState({ ok: true, message: "Password changed. Other devices were signed out." });
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {state ? <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert> : null}
      <Field id="current" name="current" type="password" label="Current password" autoComplete="current-password" required />
      <Field
        id="new"
        name="new"
        type="password"
        label="New password"
        hint={`At least ${minLength} characters.`}
        autoComplete="new-password"
        required
      />
      <Field id="confirm" name="confirm" type="password" label="Repeat the new password" autoComplete="new-password" required />
      <button type="submit" className={buttonClass} disabled={busy}>
        {busy ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}

export function BackupCodesForm() {
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    setBusy(true);
    setError(null);
    const result = await authClient.twoFactor.generateBackupCodes({
      password: String(new FormData(formEl).get("password") ?? ""),
    });
    setBusy(false);
    if (result.error || !result.data) {
      setError("That password is not correct.");
      return;
    }
    formEl.reset();
    setCodes(result.data.backupCodes);
  }

  return (
    <div className="space-y-4">
      {codes ? (
        <>
          <Alert tone="success">New backup codes created. The old codes no longer work.</Alert>
          <ul className="grid grid-cols-2 gap-2 rounded-md border border-slate-300 bg-slate-50 p-4 font-mono text-sm">
            {codes.map((code) => (
              <li key={code}>{code}</li>
            ))}
          </ul>
        </>
      ) : null}
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error ? <Alert>{error}</Alert> : null}
        <Field
          id="backup-password"
          name="password"
          type="password"
          label="Password"
          hint="Creating new codes cancels the old ones."
          autoComplete="current-password"
          required
        />
        <button type="submit" className={secondaryButtonClass} disabled={busy}>
          {busy ? "Creating…" : "Create new backup codes"}
        </button>
      </form>
    </div>
  );
}
