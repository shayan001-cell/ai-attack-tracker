import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, PageLoading } from "@/components/ui";
import { requireStaff } from "@/lib/authz";

export const metadata: Metadata = { title: "Review queue" };

async function ReviewContent() {
  await requireStaff("REVIEWER");
  return (
    <Card>
      <h2 className="mb-2 text-lg font-semibold">The queue is empty</h2>
      <p className="text-slate-800">
        Nothing is waiting for review. The review tools (approve, edit, reject and merge) arrive
        in Stage b of the build.
      </p>
    </Card>
  );
}

export default function ReviewPage() {
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Review queue</h1>
      <Suspense fallback={<PageLoading />}>
        <ReviewContent />
      </Suspense>
    </>
  );
}
