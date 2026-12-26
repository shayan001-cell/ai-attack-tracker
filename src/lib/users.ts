import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { auth } from "./auth";
import { writeAudit } from "./audit";
import { prisma } from "./db";
import { INVITE_TTL_DAYS, PASSWORD_MIN_LENGTH } from "./env";
import { assertCan, type Actor } from "./permissions";

// Staff account management. Every function checks the actor's role itself,
// so the rules hold no matter which page or action calls it.

export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}

const roleSchema = z.enum(["REVIEWER", "ADMIN"]);
const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const inviteInput = z.object({ email: emailSchema, role: roleSchema });

export const acceptInviteInput = z.object({
  token: z.string().min(20).max(200),
  name: z.string().trim().min(2, "Enter your name.").max(100),
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`)
    .max(128),
});

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** Create an invitation. Returns the one-time token, which is never stored in plain form. */
export async function createInvite(actor: Actor | null, input: z.input<typeof inviteInput>) {
  assertCan(actor, "ADMIN");
  const { email, role } = inviteInput.parse(input);

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new UserError("An account with this email already exists.");

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);

  const invite = await prisma.$transaction(async (tx) => {
    // A new invitation replaces any earlier open one for the same address.
    await tx.invite.updateMany({
      where: { email, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    const created = await tx.invite.create({
      data: { email, role, tokenHash: hashToken(token), expiresAt, invitedById: actor.id },
    });
    await writeAudit(
      {
        actorId: actor.id,
        action: "invite.create",
        entityType: "Invite",
        entityId: created.id,
        after: { email, role, expiresAt: expiresAt.toISOString() },
      },
      tx,
    );
    return created;
  });

  return { invite, token };
}

export async function revokeInvite(actor: Actor | null, inviteId: string) {
  assertCan(actor, "ADMIN");
  const invite = await prisma.invite.findUnique({ where: { id: inviteId } });
  if (!invite || invite.acceptedAt || invite.revokedAt)
    throw new UserError("This invitation is no longer open.");
  await prisma.$transaction(async (tx) => {
    await tx.invite.update({ where: { id: inviteId }, data: { revokedAt: new Date() } });
    await writeAudit(
      {
        actorId: actor.id,
        action: "invite.revoke",
        entityType: "Invite",
        entityId: inviteId,
        before: { email: invite.email, role: invite.role },
      },
      tx,
    );
  });
}

/** Look up an open invitation by its token. Returns null if it is used, revoked or expired. */
export async function findOpenInvite(token: string) {
  if (!token) return null;
  return prisma.invite.findFirst({
    where: {
      tokenHash: hashToken(token),
      acceptedAt: null,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
  });
}

/** Create a staff account directly. Used by invitation acceptance and the first-admin script. */
export async function createStaffUser(data: {
  email: string;
  name: string;
  password: string;
  role: "REVIEWER" | "ADMIN";
}) {
  const ctx = await auth.$context;
  const passwordHash = await ctx.password.hash(data.password);
  const user = await ctx.internalAdapter.createUser(
    {
      email: data.email,
      name: data.name,
      emailVerified: true,
      role: data.role,
      active: true,
    },
    { method: "admin" },
  );
  await ctx.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "credential",
    accountId: user.id,
    password: passwordHash,
  });
  return user;
}

/** Accept an invitation: the only way a staff account is created through the site. */
export async function acceptInvite(input: z.input<typeof acceptInviteInput>) {
  const { token, name, password } = acceptInviteInput.parse(input);
  const tokenHash = hashToken(token);

  // Claim the invitation atomically so a token can never be used twice.
  const claimed = await prisma.invite.updateMany({
    where: { tokenHash, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
    data: { acceptedAt: new Date() },
  });
  if (claimed.count !== 1) throw new UserError("This invitation is invalid or has expired.");
  const invite = await prisma.invite.findUniqueOrThrow({ where: { tokenHash } });

  try {
    if (await prisma.user.findUnique({ where: { email: invite.email } }))
      throw new UserError("An account with this email already exists.");
    const user = await createStaffUser({ email: invite.email, name, password, role: invite.role });
    await writeAudit({
      actorId: user.id,
      action: "invite.accept",
      entityType: "User",
      entityId: user.id,
      after: { email: invite.email, role: invite.role, inviteId: invite.id },
    });
    return user;
  } catch (error) {
    await prisma.invite.update({ where: { id: invite.id }, data: { acceptedAt: null } });
    throw error;
  }
}

async function countOtherActiveAdmins(userId: string) {
  return prisma.user.count({ where: { role: "ADMIN", active: true, id: { not: userId } } });
}

export async function setUserRole(
  actor: Actor | null,
  userId: string,
  role: "REVIEWER" | "ADMIN",
  reason: string,
) {
  assertCan(actor, "ADMIN");
  roleSchema.parse(role);
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) throw new UserError("Give a reason for this change.");
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) throw new UserError("User not found.");
  if (target.role === role) return target;
  if (target.role === "ADMIN" && role !== "ADMIN" && (await countOtherActiveAdmins(userId)) === 0)
    throw new UserError("You cannot remove the last active admin.");

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({ where: { id: userId }, data: { role } });
    await writeAudit(
      {
        actorId: actor.id,
        action: "user.role_change",
        entityType: "User",
        entityId: userId,
        before: { role: target.role },
        after: { role },
        reason: cleanReason,
      },
      tx,
    );
    return updated;
  });
}

export async function setUserActive(
  actor: Actor | null,
  userId: string,
  active: boolean,
  reason: string,
) {
  assertCan(actor, "ADMIN");
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) throw new UserError("Give a reason for this change.");
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) throw new UserError("User not found.");
  if (target.active === active) return target;
  if (!active && target.id === actor.id) throw new UserError("You cannot disable your own account.");
  if (!active && target.role === "ADMIN" && (await countOtherActiveAdmins(userId)) === 0)
    throw new UserError("You cannot disable the last active admin.");

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({ where: { id: userId }, data: { active } });
    // Disabling signs the person out everywhere at once.
    if (!active) await tx.session.deleteMany({ where: { userId } });
    await writeAudit(
      {
        actorId: actor.id,
        action: active ? "user.enable" : "user.disable",
        entityType: "User",
        entityId: userId,
        before: { active: target.active },
        after: { active },
        reason: cleanReason,
      },
      tx,
    );
    return updated;
  });
}

export async function listUsersAndInvites(actor: Actor | null) {
  assertCan(actor, "ADMIN");
  const [users, invites] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
        twoFactorEnabled: true,
        createdAt: true,
      },
    }),
    prisma.invite.findMany({
      where: { acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
    }),
  ]);
  return { users, invites };
}
