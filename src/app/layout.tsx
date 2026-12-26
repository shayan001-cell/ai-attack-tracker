import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { isDemoMode } from "@/lib/env";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "AI Attack Tracker", template: "%s | AI Attack Tracker" },
  description:
    "A public record of AI-related attacks worldwide. AI collects and drafts incidents, and people verify them before publication.",
};

/** Read at request time so the banner always matches the data the server returns. */
async function DemoBanner() {
  await connection();
  if (!isDemoMode()) return null;
  return (
    <div role="note" className="bg-amber-200 px-4 py-2 text-center text-sm font-semibold text-amber-950">
      Demo mode: everything shown here is sample data, not real incidents.
    </div>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-sans">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:font-semibold"
        >
          Skip to main content
        </a>
        <Suspense fallback={null}>
          <DemoBanner />
        </Suspense>
        <header className="border-b border-slate-300 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
            <Link href="/" className="text-lg font-bold text-slate-950">
              AI Attack Tracker
            </Link>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
          {children}
        </main>
        <footer className="border-t border-slate-300 bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-sm text-slate-700">
            <p>Incidents are drafted with AI and verified by people before publication.</p>
            <Link href="/login" className="font-medium text-indigo-800 underline underline-offset-2">
              Staff sign in
            </Link>
          </div>
        </footer>
      </body>
    </html>
  );
}
