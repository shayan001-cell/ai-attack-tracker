import type { Metadata } from "next";
import { Suspense } from "react";
import { Alert, Card, PageLoading } from "@/components/ui";
import { PASSWORD_MIN_LENGTH } from "@/lib/env";
import { findOpenInvite } from "@/lib/users";
import { AcceptInviteForm } from "./accept-form";

export const metadata: Metadata = { title: "Accept invitation", robots: { index: false } };

async function InviteContent({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const invite = token ? await findOpenInvite(token) : null;
  if (!token || !invite) {
    return (
      <Alert>
        This invitation link is invalid, already used, or expired. Ask an admin to send a new one.
      </Alert>
    );
  }
  return (
    <>
      <p className="mb-4 text-slate-800">
        You are invited as <strong>{invite.role === "ADMIN" ? "an admin" : "a reviewer"}</strong>{" "}
        with the email <strong>{invite.email}</strong>. After this step you will set up two-factor
        authentication.
      </p>
      <AcceptInviteForm token={token} minLength={PASSWORD_MIN_LENGTH} />
    </>
  );
}

export default function AcceptInvitePage({ searchParams }: PageProps<"/accept-invite">) {
  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-4 text-2xl font-bold">Accept your invitation</h1>
      <Card>
        <Suspense fallback={<PageLoading />}>
          <InviteContent searchParams={searchParams} />
        </Suspense>
      </Card>
    </div>
  );
}
