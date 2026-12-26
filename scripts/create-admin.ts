// Creates the first admin account. Run: npm run create-admin
// Reads ADMIN_EMAIL, ADMIN_NAME and ADMIN_PASSWORD from the environment.
import "dotenv/config";
import { prisma } from "../src/lib/db";
import { PASSWORD_MIN_LENGTH } from "../src/lib/env";
import { writeAudit } from "../src/lib/audit";
import { createStaffUser } from "../src/lib/users";

async function main() {
  const email = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const name = (process.env.ADMIN_NAME ?? "Admin").trim();
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (!email.includes("@")) throw new Error("Set ADMIN_EMAIL to the admin's email address.");
  if (password.length < PASSWORD_MIN_LENGTH)
    throw new Error(`Set ADMIN_PASSWORD to at least ${PASSWORD_MIN_LENGTH} characters.`);
  if (await prisma.user.findUnique({ where: { email } }))
    throw new Error(`An account for ${email} already exists.`);

  const user = await createStaffUser({ email, name, password, role: "ADMIN" });
  await writeAudit({
    actorId: null,
    action: "user.create_admin_script",
    entityType: "User",
    entityId: user.id,
    after: { email, role: "ADMIN" },
  });
  console.log(`Admin account created for ${email}. Sign in and set up two-factor authentication.`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
