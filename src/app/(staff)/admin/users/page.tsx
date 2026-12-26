import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge, Card, PageLoading } from "@/components/ui";
import { requireStaff } from "@/lib/authz";
import { listUsersAndInvites } from "@/lib/users";
import { InviteForm, ManageUserForm, RevokeInviteForm } from "./user-forms";

export const metadata: Metadata = { title: "Users" };

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

async function UsersContent() {
  const actor = await requireStaff("ADMIN");
  const { users, invites } = await listUsersAndInvites(actor);
  return (
    <div className="space-y-6">
      <Card>
        <h2 className="mb-3 text-lg font-semibold">Invite a reviewer or admin</h2>
        <InviteForm />
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Open invitations</h2>
        {invites.length === 0 ? (
          <p className="text-slate-800">No open invitations.</p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {invites.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="break-all font-medium">{invite.email}</p>
                  <p className="text-sm text-slate-700">
                    {invite.role === "ADMIN" ? "Admin" : "Reviewer"}, expires{" "}
                    {dateFormat.format(invite.expiresAt)}
                  </p>
                </div>
                <RevokeInviteForm inviteId={invite.id} email={invite.email} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Staff accounts ({users.length})</h2>
        <ul className="divide-y divide-slate-200">
          {users.map((user) => (
            <li key={user.id} className="py-4">
              <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="font-semibold">
                  {user.name}
                  {user.id === actor.id ? <span className="font-normal text-slate-700"> (you)</span> : null}
                </p>
                <Badge>{user.role === "ADMIN" ? "Admin" : "Reviewer"}</Badge>
                {user.active ? <Badge tone="good">Active</Badge> : <Badge tone="bad">Disabled</Badge>}
                {user.twoFactorEnabled ? (
                  <Badge tone="good">Two-factor on</Badge>
                ) : (
                  <Badge tone="warn">Two-factor not set up</Badge>
                )}
              </div>
              <p className="mb-3 break-all text-sm text-slate-700">
                {user.email} · joined {dateFormat.format(user.createdAt)}
              </p>
              <ManageUserForm
                user={{ id: user.id, name: user.name, role: user.role, active: user.active }}
              />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

export default function UsersPage() {
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Users</h1>
      <Suspense fallback={<PageLoading />}>
        <UsersContent />
      </Suspense>
    </>
  );
}
