// Pure role rules. No database or request access here, so they are easy to test.

export type Role = "REVIEWER" | "ADMIN";

export type Actor = {
  id: string;
  email: string;
  name: string;
  role: Role;
  active: boolean;
  twoFactorEnabled: boolean;
};

const RANK: Record<Role, number> = { REVIEWER: 1, ADMIN: 2 };

/** Admins have every reviewer right. */
export function hasRole(actor: Pick<Actor, "role">, minimum: Role): boolean {
  return RANK[actor.role] >= RANK[minimum];
}

export class PermissionError extends Error {
  constructor(message = "You do not have permission to do this.") {
    super(message);
    this.name = "PermissionError";
  }
}

/**
 * Every service function that changes data calls this first.
 * Staff must be active, have two-factor switched on, and hold the role.
 */
export function assertCan(actor: Actor | null | undefined, minimum: Role): asserts actor is Actor {
  if (!actor) throw new PermissionError("You must be signed in.");
  if (!actor.active) throw new PermissionError("This account is disabled.");
  if (!actor.twoFactorEnabled)
    throw new PermissionError("Set up two-factor authentication before continuing.");
  if (!hasRole(actor, minimum)) throw new PermissionError();
}
