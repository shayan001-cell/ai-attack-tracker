import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Alert, Card, PageLoading, linkClass } from "@/components/ui";
import { PASSWORD_MIN_LENGTH } from "@/lib/env";
import { isSetupOpen } from "@/lib/setup";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "First-time setup", robots: { index: false } };

async function SetupContent({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  if (!(await isSetupOpen())) {
    return (
      <div className="space-y-4">
        <Alert tone="info">Setup is already complete, or it has not been switched on.</Alert>
        <Link href="/login" className={linkClass}>
          Go to staff sign in
        </Link>
      </div>
    );
  }
  return (
    <>
      <p className="mb-4 text-slate-800">
        This creates the first admin account. It can be done only once. After this you will set
        up two-factor authentication, and then you can invite reviewers.
      </p>
      <SetupForm code={code ?? ""} minLength={PASSWORD_MIN_LENGTH} />
    </>
  );
}

export default function SetupPage({ searchParams }: PageProps<"/setup">) {
  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-4 text-2xl font-bold">First-time setup</h1>
      <Card>
        <Suspense fallback={<PageLoading />}>
          <SetupContent searchParams={searchParams} />
        </Suspense>
      </Card>
    </div>
  );
}
