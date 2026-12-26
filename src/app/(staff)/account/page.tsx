import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge, Card, PageLoading } from "@/components/ui";
import { requireStaff } from "@/lib/authz";
import { PASSWORD_MIN_LENGTH } from "@/lib/env";
import { BackupCodesForm, ChangePasswordForm } from "./account-forms";

export const metadata: Metadata = { title: "My account" };

async function AccountContent() {
  const actor = await requireStaff("REVIEWER");
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="lg:col-span-2">
        <h2 className="mb-3 text-lg font-semibold">Profile</h2>
        <dl className="grid gap-x-6 gap-y-2 text-slate-800 sm:grid-cols-[8rem_1fr]">
          <dt className="font-semibold">Name</dt>
          <dd>{actor.name}</dd>
          <dt className="font-semibold">Email</dt>
          <dd className="break-all">{actor.email}</dd>
          <dt className="font-semibold">Role</dt>
          <dd>{actor.role === "ADMIN" ? "Admin" : "Reviewer"}</dd>
          <dt className="font-semibold">Two-factor</dt>
          <dd>
            <Badge tone="good">On</Badge>
          </dd>
        </dl>
      </Card>
      <Card>
        <h2 className="mb-3 text-lg font-semibold">Change password</h2>
        <ChangePasswordForm minLength={PASSWORD_MIN_LENGTH} />
      </Card>
      <Card>
        <h2 className="mb-3 text-lg font-semibold">Backup codes</h2>
        <BackupCodesForm />
      </Card>
    </div>
  );
}

export default function AccountPage() {
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">My account</h1>
      <Suspense fallback={<PageLoading />}>
        <AccountContent />
      </Suspense>
    </>
  );
}
