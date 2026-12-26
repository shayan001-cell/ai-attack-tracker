import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";
import { prisma } from "./db";
import { PASSWORD_MIN_LENGTH } from "./env";
import { extraTrustedOrigins, siteUrl } from "./site-url";

export const auth = betterAuth({
  appName: "AI Attack Tracker",
  baseURL: siteUrl(),
  trustedOrigins: extraTrustedOrigins(),
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    // Staff accounts are created only by accepting an admin's invitation.
    disableSignUp: true,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: 128,
  },
  user: {
    additionalFields: {
      // input: false means a client can never set these fields.
      role: { type: "string", input: false, defaultValue: "REVIEWER" },
      active: { type: "boolean", input: false, defaultValue: true },
    },
  },
  session: {
    expiresIn: 60 * 60 * 12, // 12 hours
    updateAge: 60 * 60,
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/two-factor/*": { window: 60, max: 5 },
      "/change-password": { window: 60, max: 5 },
    },
  },
  databaseHooks: {
    session: {
      create: {
        // A disabled account cannot start a session.
        before: async (session) => {
          const user = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { active: true },
          });
          if (!user?.active) return false;
        },
      },
    },
  },
  plugins: [twoFactor({ issuer: "AI Attack Tracker" }), nextCookies()],
});
