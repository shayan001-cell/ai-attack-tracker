"use client";

import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { Alert, Field, buttonClass, linkClass } from "@/components/ui";

type Step = "password" | "totp" | "backup";

export function LoginForm() {
  const [step, setStep] = useState<Step>("password");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    const result = await authClient.signIn.email({
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
    });
    setBusy(false);
    if (result.error) {
      setError(
        result.error.status === 429
          ? "Too many attempts. Wait a minute and try again."
          : "The email or password is incorrect, or the account is disabled.",
      );
      return;
    }
    if (result.data && "twoFactorRedirect" in result.data && result.data.twoFactorRedirect) {
      setStep("totp");
      return;
    }
    // No two-factor yet: the staff area sends the person to set it up.
    // Full page load: the sign-in state changed, so nothing cached may be reused.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/review");
  }

  async function onCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get("code") ?? "").trim();
    setBusy(true);
    setError(null);
    const result =
      step === "totp"
        ? await authClient.twoFactor.verifyTotp({ code: code.replace(/\s/g, "") })
        : await authClient.twoFactor.verifyBackupCode({ code });
    setBusy(false);
    if (result.error) {
      setError(
        result.error.status === 429
          ? "Too many attempts. Wait a minute and try again."
          : "That code is not correct. Check it and try again.",
      );
      return;
    }
    // Full page load: the sign-in state changed, so nothing cached may be reused.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/review");
  }

  if (step === "password") {
    return (
      <form onSubmit={onPassword} className="space-y-4" noValidate>
        {error ? <Alert>{error}</Alert> : null}
        <Field id="email" name="email" type="email" label="Email" autoComplete="username" required />
        <Field
          id="password"
          name="password"
          type="password"
          label="Password"
          autoComplete="current-password"
          required
        />
        <button type="submit" className={`${buttonClass} w-full`} disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={onCode} className="space-y-4" noValidate>
      {error ? <Alert>{error}</Alert> : null}
      {step === "totp" ? (
        <Field
          key="totp"
          id="code"
          name="code"
          label="Six-digit code"
          hint="Open your authenticator app and enter the current code."
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          required
        />
      ) : (
        <Field
          key="backup"
          id="code"
          name="code"
          label="Backup code"
          hint="Enter one of the backup codes you saved. Each code works once."
          autoComplete="off"
          autoFocus
          required
        />
      )}
      <button type="submit" className={`${buttonClass} w-full`} disabled={busy}>
        {busy ? "Checking…" : "Verify"}
      </button>
      <p className="text-sm">
        <button
          type="button"
          className={`${linkClass} min-h-6`}
          onClick={() => {
            setError(null);
            setStep(step === "totp" ? "backup" : "totp");
          }}
        >
          {step === "totp" ? "Use a backup code instead" : "Use the authenticator app instead"}
        </button>
      </p>
    </form>
  );
}
