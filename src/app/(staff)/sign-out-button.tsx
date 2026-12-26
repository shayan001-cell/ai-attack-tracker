"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className="min-h-11 rounded-md px-3 text-sm font-semibold text-slate-900 underline underline-offset-2 hover:bg-slate-100"
      onClick={async () => {
        setBusy(true);
        await authClient.signOut();
        // Full page load: the sign-in state changed, so nothing cached may be reused.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
      }}
    >
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}
