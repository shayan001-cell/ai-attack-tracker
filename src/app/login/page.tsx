import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Alert, Card, PageLoading } from "@/components/ui";
import { getActor } from "@/lib/authz";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Staff sign in", robots: { index: false } };

async function LoginContent({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  if (await getActor()) redirect("/review");
  const { welcome } = await searchParams;
  return (
    <>
      {welcome ? (
        <div className="mb-4">
          <Alert tone="success">Your account is ready. Sign in to continue.</Alert>
        </div>
      ) : null}
      <LoginForm />
    </>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-4 text-2xl font-bold">Staff sign in</h1>
      <Card>
        <Suspense fallback={<PageLoading />}>
          <LoginContent searchParams={searchParams} />
        </Suspense>
      </Card>
      <p className="mt-4 text-sm text-slate-700">
        Accounts are by invitation only. Ask an admin if you need access.
      </p>
    </div>
  );
}
