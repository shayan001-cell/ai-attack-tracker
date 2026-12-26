import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { createFirstAdmin, isSetupOpen } from "@/lib/setup";
import { UserError } from "@/lib/users";
import { makeActor, resetDatabase } from "./helpers";

const CODE = "a-long-setup-code-for-tests";
const input = { code: CODE, name: "First Admin", email: "First@Example.test", password: "a-long-enough-password" };

beforeEach(async () => {
  await resetDatabase();
  process.env.SETUP_CODE = CODE;
});
afterEach(() => {
  delete process.env.SETUP_CODE;
});

describe("first-time setup", () => {
  it("creates one admin and then closes for good", async () => {
    expect(await isSetupOpen()).toBe(true);
    const user = await createFirstAdmin(input);
    const saved = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(saved).toMatchObject({ email: "first@example.test", role: "ADMIN", active: true });
    expect(await isSetupOpen()).toBe(false);
    await expect(createFirstAdmin({ ...input, email: "second@example.test" })).rejects.toThrow(UserError);
    expect(await prisma.user.count()).toBe(1);
  });

  it("refuses a wrong code", async () => {
    await expect(createFirstAdmin({ ...input, code: "wrong-code-wrong-code" })).rejects.toThrow(/not correct/);
    expect(await prisma.user.count()).toBe(0);
  });

  it("is closed when no code is configured or the code is too short", async () => {
    delete process.env.SETUP_CODE;
    expect(await isSetupOpen()).toBe(false);
    await expect(createFirstAdmin({ ...input, code: "" })).rejects.toThrow();
    process.env.SETUP_CODE = "short";
    expect(await isSetupOpen()).toBe(false);
    await expect(createFirstAdmin({ ...input, code: "short" })).rejects.toThrow(UserError);
  });

  it("is closed as soon as any account exists", async () => {
    await makeActor("REVIEWER");
    expect(await isSetupOpen()).toBe(false);
    await expect(createFirstAdmin(input)).rejects.toThrow(/already complete/);
  });
});
