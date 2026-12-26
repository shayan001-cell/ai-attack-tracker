import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { writeAudit } from "./audit";
import { prisma } from "./db";
import { PASSWORD_MIN_LENGTH } from "./env";
import { createStaffUser, UserError } from "./users";

// First-time setup: creates the very first admin account from the website.
// It works only while there are no accounts at all AND the visitor knows the
// SETUP_CODE environment variable. After the first account exists it is closed for good.

export const setupInput = z.object({
  code: z.string().min(1).max(200),
  name: z.string().trim().min(2, "Enter your name.").max(100),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.").max(254)),
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`)
    .max(128),
});

function codeMatches(given: string): boolean {
  const expected = process.env.SETUP_CODE ?? "";
  if (expected.length < 16) return false; // not configured, or too weak to trust
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** True while setup can still be used: a code is configured and no account exists. */
export async function isSetupOpen(): Promise<boolean> {
  if ((process.env.SETUP_CODE ?? "").length < 16) return false;
  return (await prisma.user.count()) === 0;
}

export async function createFirstAdmin(input: z.input<typeof setupInput>) {
  const { code, name, email, password } = setupInput.parse(input);
  if (!codeMatches(code)) throw new UserError("The setup code is not correct.");

  // The lock makes two simultaneous attempts run one after the other.
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(4172001)`;
    if ((await tx.user.count()) > 0) throw new UserError("Setup is already complete. Sign in instead.");
    const user = await createStaffUser({ email, name, password, role: "ADMIN" });
    await writeAudit({
      actorId: user.id,
      action: "user.first_admin_setup",
      entityType: "User",
      entityId: user.id,
      after: { email, role: "ADMIN" },
    });
    return user;
  });
}
