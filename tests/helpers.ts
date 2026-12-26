import { prisma } from "@/lib/db";
import type { Actor } from "@/lib/permissions";
import { createStaffUser } from "@/lib/users";

export async function resetDatabase() {
  await prisma.$executeRawUnsafe(
    `TRUNCATE "AuditLog","Approval","IncidentRevision","PublicReport","TimelineEvent","IncidentSource","IncidentCountry","Incident","AiExtraction","RawItem","IngestRun","Source","Invite","twoFactor","session","account","verification","rateLimit","Setting","user" RESTART IDENTITY CASCADE`,
  );
}

let counter = 0;

/** Create a staff user and return it as an Actor, as the request layer would. */
export async function makeActor(
  role: "REVIEWER" | "ADMIN",
  overrides: Partial<Pick<Actor, "active" | "twoFactorEnabled">> = {},
): Promise<Actor> {
  counter += 1;
  const user = await createStaffUser({
    email: `${role.toLowerCase()}${counter}@example.test`,
    name: `${role} ${counter}`,
    password: "correct-horse-battery-staple",
    role,
  });
  const active = overrides.active ?? true;
  const twoFactorEnabled = overrides.twoFactorEnabled ?? true;
  await prisma.user.update({ where: { id: user.id }, data: { active, twoFactorEnabled } });
  return { id: user.id, email: user.email, name: user.name, role, active, twoFactorEnabled };
}
