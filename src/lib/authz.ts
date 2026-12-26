import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { hasRole, type Actor, type Role } from "./permissions";

/**
 * The signed-in staff member for this request, read from the database on every
 * request so that a role change or a disabled account takes effect immediately.
 */
export const getActor = cache(async (): Promise<Actor | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const u = session.user;
  if (!u.active) return null;
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role === "ADMIN" ? "ADMIN" : "REVIEWER",
    active: true,
    twoFactorEnabled: u.twoFactorEnabled === true,
  };
});

/**
 * Server-side gate for staff pages. Call at the top of every staff page.
 * Signed out: go to /login. No two-factor yet: go to setup. Wrong role: /forbidden.
 */
export async function requireStaff(
  minimum: Role = "REVIEWER",
  options: { allowWithoutTwoFactor?: boolean } = {},
): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect("/login");
  if (!actor.twoFactorEnabled && !options.allowWithoutTwoFactor) redirect("/account/two-factor");
  if (!hasRole(actor, minimum)) redirect("/forbidden");
  return actor;
}
