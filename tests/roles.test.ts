import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { assertCan, hasRole, PermissionError } from "@/lib/permissions";
import {
  acceptInvite,
  createInvite,
  findOpenInvite,
  listUsersAndInvites,
  revokeInvite,
  setUserActive,
  setUserRole,
  UserError,
} from "@/lib/users";
import { makeActor, resetDatabase } from "./helpers";

beforeEach(resetDatabase);

describe("role rules", () => {
  it("lets admins do reviewer work but not the other way round", () => {
    expect(hasRole({ role: "ADMIN" }, "REVIEWER")).toBe(true);
    expect(hasRole({ role: "REVIEWER" }, "ADMIN")).toBe(false);
  });

  it("refuses signed-out, disabled and no-two-factor actors", async () => {
    expect(() => assertCan(null, "REVIEWER")).toThrow(PermissionError);
    const disabled = await makeActor("ADMIN", { active: false });
    expect(() => assertCan(disabled, "REVIEWER")).toThrow(/disabled/);
    const noTwoFactor = await makeActor("ADMIN", { twoFactorEnabled: false });
    expect(() => assertCan(noTwoFactor, "REVIEWER")).toThrow(/two-factor/);
  });
});

describe("user management is admin only", () => {
  it("blocks a reviewer from every admin function", async () => {
    const reviewer = await makeActor("REVIEWER");
    const other = await makeActor("REVIEWER");
    await expect(createInvite(reviewer, { email: "x@example.test", role: "ADMIN" })).rejects.toThrow(PermissionError);
    await expect(setUserRole(reviewer, reviewer.id, "ADMIN", "promote myself")).rejects.toThrow(PermissionError);
    await expect(setUserActive(reviewer, other.id, false, "because")).rejects.toThrow(PermissionError);
    await expect(listUsersAndInvites(reviewer)).rejects.toThrow(PermissionError);
    await expect(revokeInvite(reviewer, "any")).rejects.toThrow(PermissionError);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: reviewer.id } })).role).toBe("REVIEWER");
    expect(await prisma.invite.count()).toBe(0);
  });

  it("blocks a signed-out caller", async () => {
    await expect(createInvite(null, { email: "x@example.test", role: "REVIEWER" })).rejects.toThrow(PermissionError);
  });

  it("blocks an admin who has not set up two-factor", async () => {
    const admin = await makeActor("ADMIN", { twoFactorEnabled: false });
    await expect(createInvite(admin, { email: "x@example.test", role: "REVIEWER" })).rejects.toThrow(PermissionError);
  });
});

describe("invitations", () => {
  it("creates an account with the invited role, once", async () => {
    const admin = await makeActor("ADMIN");
    const { token } = await createInvite(admin, { email: "New.Person@Example.test", role: "REVIEWER" });
    expect(await findOpenInvite(token)).not.toBeNull();

    const user = await acceptInvite({ token, name: "New Person", password: "a-long-enough-password" });
    const saved = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(saved.email).toBe("new.person@example.test");
    expect(saved.role).toBe("REVIEWER");
    expect(saved.twoFactorEnabled).toBe(false);

    expect(await findOpenInvite(token)).toBeNull();
    await expect(
      acceptInvite({ token, name: "Second Use", password: "a-long-enough-password" }),
    ).rejects.toThrow(UserError);
  });

  it("stores only a hash of the token", async () => {
    const admin = await makeActor("ADMIN");
    const { token, invite } = await createInvite(admin, { email: "a@example.test", role: "REVIEWER" });
    expect(invite.tokenHash).not.toContain(token);
    expect(JSON.stringify(await prisma.auditLog.findMany())).not.toContain(token);
  });

  it("rejects expired, revoked and made-up tokens, and short passwords", async () => {
    const admin = await makeActor("ADMIN");
    const expired = await createInvite(admin, { email: "e@example.test", role: "REVIEWER" });
    await prisma.invite.update({ where: { id: expired.invite.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await expect(acceptInvite({ token: expired.token, name: "Late", password: "a-long-enough-password" })).rejects.toThrow(UserError);

    const revoked = await createInvite(admin, { email: "r@example.test", role: "REVIEWER" });
    await revokeInvite(admin, revoked.invite.id);
    await expect(acceptInvite({ token: revoked.token, name: "Gone", password: "a-long-enough-password" })).rejects.toThrow(UserError);

    await expect(acceptInvite({ token: "x".repeat(43), name: "Nobody", password: "a-long-enough-password" })).rejects.toThrow(UserError);

    const ok = await createInvite(admin, { email: "s@example.test", role: "REVIEWER" });
    await expect(acceptInvite({ token: ok.token, name: "Short", password: "short" })).rejects.toThrow();
    expect(await findOpenInvite(ok.token)).not.toBeNull();
  });

  it("refuses to invite an existing account", async () => {
    const admin = await makeActor("ADMIN");
    await expect(createInvite(admin, { email: admin.email, role: "REVIEWER" })).rejects.toThrow(UserError);
  });
});

describe("changing accounts", () => {
  it("records role and status changes in the audit log with the reason", async () => {
    const admin = await makeActor("ADMIN");
    const reviewer = await makeActor("REVIEWER");
    await setUserRole(admin, reviewer.id, "ADMIN", "Joining the admin team");
    await setUserActive(admin, reviewer.id, false, "Left the project");

    const logs = await prisma.auditLog.findMany({ where: { entityId: reviewer.id }, orderBy: { createdAt: "asc" } });
    expect(logs.map((l) => l.action)).toEqual(["user.role_change", "user.disable"]);
    expect(logs[0]).toMatchObject({ actorId: admin.id, reason: "Joining the admin team", before: { role: "REVIEWER" }, after: { role: "ADMIN" } });
  });

  it("requires a reason", async () => {
    const admin = await makeActor("ADMIN");
    const reviewer = await makeActor("REVIEWER");
    await expect(setUserRole(admin, reviewer.id, "ADMIN", " ")).rejects.toThrow(UserError);
  });

  it("signs a disabled user out everywhere", async () => {
    const admin = await makeActor("ADMIN");
    const reviewer = await makeActor("REVIEWER");
    await prisma.session.create({
      data: { id: "s1", token: "t1", userId: reviewer.id, expiresAt: new Date(Date.now() + 3600_000) },
    });
    await setUserActive(admin, reviewer.id, false, "Left the project");
    expect(await prisma.session.count({ where: { userId: reviewer.id } })).toBe(0);
  });

  it("never leaves the site without an active admin", async () => {
    const admin = await makeActor("ADMIN");
    await expect(setUserRole(admin, admin.id, "REVIEWER", "step down")).rejects.toThrow(/last active admin/);
    await expect(setUserActive(admin, admin.id, false, "leave")).rejects.toThrow(UserError);

    const second = await makeActor("ADMIN");
    await setUserActive(admin, second.id, false, "Left the project");
    await expect(setUserRole(admin, admin.id, "REVIEWER", "step down")).rejects.toThrow(/last active admin/);
  });
});
