"use server";

import { redirect } from "next/navigation";
import { toActionError, type ActionState } from "@/lib/action-result";
import { acceptInvite } from "@/lib/users";

export async function acceptInviteAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const password = String(form.get("password") ?? "");
  if (password !== String(form.get("confirm") ?? ""))
    return { ok: false, message: "The two passwords do not match." };
  try {
    await acceptInvite({
      token: String(form.get("token") ?? ""),
      name: String(form.get("name") ?? ""),
      password,
    });
  } catch (error) {
    return toActionError(error);
  }
  redirect("/login?welcome=1");
}
