"use client";

import { useState, type FormEvent } from "react";
import QRCode from "qrcode";
import { authClient } from "@/lib/auth-client";
import Link from "next/link";
import { Alert, Field, buttonClass, linkClass } from "@/components/ui";

type Stage =
  | { name: "password" }
  | { name: "scan"; qr: string; secret: string; backupCodes: string[] }
  | { name: "codes"; backupCodes: string[] };

export function TwoFactorSetup({ alreadyEnabled }: { alreadyEnabled: boolean }) {
  const [stage, setStage] = useState<Stage>({ name: "password" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    setBusy(true);
    setError(null);
    const result = await authClient.twoFactor.enable({ password });
    if (result.error || !result.data || !("totpURI" in result.data)) {
      setBusy(false);
      setError("That password is not correct.");
      return;
    }
    const uri = result.data.totpURI;
    const qr = await QRCode.toDataURL(uri, { margin: 1, width: 220 });
    const secret = new URL(uri).searchParams.get("secret") ?? "";
    setBusy(false);
    setStage({ name: "scan", qr, secret, backupCodes: result.data.backupCodes });
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (stage.name !== "scan") return;
    const code = String(new FormData(event.currentTarget).get("code") ?? "").replace(/\s/g, "");
    setBusy(true);
    setError(null);
    const result = await authClient.twoFactor.verifyTotp({ code });
    setBusy(false);
    if (result.error) {
      setError("That code is not correct. Check the time on your phone and try again.");
      return;
    }
    setStage({ name: "codes", backupCodes: stage.backupCodes });
  }

  if (stage.name === "password" && alreadyEnabled) {
    return (
      <div className="space-y-4">
        <Alert tone="success">Two-factor authentication is already on for your account.</Alert>
        <Link href="/account" className={linkClass}>
          Go to my account
        </Link>
      </div>
    );
  }

  if (stage.name === "password") {
    return (
      <form onSubmit={start} className="space-y-4" noValidate>
        {error ? <Alert>{error}</Alert> : null}
        <Field
          id="password"
          name="password"
          type="password"
          label="Confirm your password to begin"
          autoComplete="current-password"
          required
        />
        <button type="submit" className={buttonClass} disabled={busy}>
          {busy ? "Starting…" : "Start setup"}
        </button>
      </form>
    );
  }

  if (stage.name === "scan") {
    return (
      <div className="space-y-4">
        <ol className="list-decimal space-y-2 pl-5 text-slate-800">
          <li>Open an authenticator app such as Google Authenticator, 1Password or Authy.</li>
          <li>Scan the QR code, or type the setup key into the app.</li>
          <li>Enter the six-digit code the app shows.</li>
        </ol>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={stage.qr}
          width={220}
          height={220}
          alt="QR code for your authenticator app. The setup key below holds the same information."
          className="rounded-md border border-slate-300"
        />
        <p className="text-sm text-slate-800">
          Setup key: <code className="break-all font-mono font-semibold">{stage.secret}</code>
        </p>
        <form onSubmit={verify} className="space-y-4" noValidate>
          {error ? <Alert>{error}</Alert> : null}
          <Field
            id="code"
            name="code"
            label="Six-digit code"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
          />
          <button type="submit" className={buttonClass} disabled={busy}>
            {busy ? "Checking…" : "Turn on two-factor"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Alert tone="success">Two-factor authentication is on.</Alert>
      <h2 className="text-lg font-semibold">Save your backup codes</h2>
      <p className="text-slate-800">
        Each code signs you in once if you lose your phone. They are shown only now, so store them
        somewhere safe.
      </p>
      <ul className="grid grid-cols-2 gap-2 rounded-md border border-slate-300 bg-slate-50 p-4 font-mono text-sm">
        {stage.backupCodes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          className="h-5 w-5"
          checked={saved}
          onChange={(event) => setSaved(event.target.checked)}
        />
        I have saved these codes
      </label>
      <button
        type="button"
        className={buttonClass}
        disabled={!saved}
        onClick={() => {
          // Full page load: the sign-in state changed, so nothing cached may be reused.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/review");
        }}
      >
        Continue
      </button>
    </div>
  );
}
