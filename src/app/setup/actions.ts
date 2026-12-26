"use server";

import { redirect } from "next/navigation";
import { toActionError, type ActionState } from "@/lib/action-result";
import { createFirstAdmin } from "@/lib/setup";

export async function setupAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const password = String(form.get("password") ?? "");
  if (password !== String(form.get("confirm") ?? ""))
    return { ok: false, message: "The two passwords do not match." };
  try {
    await createFirstAdmin({
      code: String(form.get("code") ?? ""),
      name: String(form.get("name") ?? ""),
      email: String(form.get("email") ?? ""),
      password,
    });
  } catch (error) {
    return toActionError(error);
  }
  redirect("/login?welcome=1");
}
