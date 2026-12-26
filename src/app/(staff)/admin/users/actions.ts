"use server";

import { revalidatePath } from "next/cache";
import { toActionError, type ActionState } from "@/lib/action-result";
import { getActor } from "@/lib/authz";
import { createInvite, revokeInvite, setUserActive, setUserRole } from "@/lib/users";

// Each action reads the signed-in person on the server and passes them to a
// service function, which checks the admin role again before changing anything.

function siteUrl() {
  return (process.env.BETTER_AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export async function inviteAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { token, invite } = await createInvite(await getActor(), {
      email: String(form.get("email") ?? ""),
      role: String(form.get("role") ?? "") as "REVIEWER" | "ADMIN",
    });
    revalidatePath("/admin/users");
    return {
      ok: true,
      message: `Invitation created for ${invite.email}. Send them this link. It works once and expires in 7 days.`,
      link: `${siteUrl()}/accept-invite?token=${token}`,
    };
  } catch (error) {
    return toActionError(error);
  }
}

export async function revokeInviteAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    await revokeInvite(await getActor(), String(form.get("inviteId") ?? ""));
    revalidatePath("/admin/users");
    return { ok: true, message: "Invitation cancelled." };
  } catch (error) {
    return toActionError(error);
  }
}

export async function updateUserAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const actor = await getActor();
    const userId = String(form.get("userId") ?? "");
    const reason = String(form.get("reason") ?? "");
    const role = String(form.get("role") ?? "");
    const active = String(form.get("active") ?? "");
    if (role !== "REVIEWER" && role !== "ADMIN") return { ok: false, message: "Choose a role." };
    if (active !== "true" && active !== "false") return { ok: false, message: "Choose a status." };
    await setUserRole(actor, userId, role, reason);
    await setUserActive(actor, userId, active === "true", reason);
    revalidatePath("/admin/users");
    return { ok: true, message: "Saved." };
  } catch (error) {
    return toActionError(error);
  }
}
