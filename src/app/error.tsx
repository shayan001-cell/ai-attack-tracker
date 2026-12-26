"use client";

import { secondaryButtonClass } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl py-10 text-center">
      <h1 className="mb-2 text-2xl font-bold">Something went wrong</h1>
      <p className="mb-6 text-slate-800">
        The page could not be loaded. Nothing was changed. Please try again.
      </p>
      <button type="button" onClick={reset} className={secondaryButtonClass}>
        Try again
      </button>
    </div>
  );
}
