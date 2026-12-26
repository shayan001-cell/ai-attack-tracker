import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, PageLoading } from "@/components/ui";
import { requireStaff } from "@/lib/authz";
import { TwoFactorSetup } from "./setup";

export const metadata: Metadata = { title: "Set up two-factor authentication" };

async function SetupContent() {
  const actor = await requireStaff("REVIEWER", { allowWithoutTwoFactor: true });
  // No redirect when it is already on: the page re-renders right after setup
  // succeeds, and the person must still see their backup codes.
  return <TwoFactorSetup alreadyEnabled={actor.twoFactorEnabled} />;
}

export default function TwoFactorPage() {
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-2 text-2xl font-bold">Set up two-factor authentication</h1>
      <p className="mb-4 text-slate-800">
        Every staff account must use two-factor authentication. You cannot review or manage
        anything until this is done.
      </p>
      <Card>
        <Suspense fallback={<PageLoading />}>
          <SetupContent />
        </Suspense>
      </Card>
    </div>
  );
}
