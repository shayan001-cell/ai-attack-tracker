import { ZodError } from "zod";
import { PermissionError } from "./permissions";
import { UserError } from "./users";

export type ActionState = { ok: boolean; message?: string; link?: string } | null;

/** Turn a thrown error into a message that is safe to show. Unknown errors are logged, not shown. */
export function toActionError(error: unknown): ActionState {
  if (error instanceof ZodError)
    return { ok: false, message: error.issues[0]?.message ?? "Check the form and try again." };
  if (error instanceof UserError || error instanceof PermissionError)
    return { ok: false, message: error.message };
  console.error(error);
  return { ok: false, message: "Something went wrong. Nothing was changed." };
}
