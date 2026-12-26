import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { Client } from "pg";

const env = { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL! };

/** Empty every table in the TEST database (never the real one). */
export async function resetDatabase() {
  const client = new Client({ connectionString: process.env.TEST_DATABASE_URL });
  await client.connect();
  try {
    const { rows } = await client.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`,
    );
    if (rows.length > 0)
      await client.query(
        `TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`,
      );
  } finally {
    await client.end();
  }
}

export function createAdmin(email: string, password: string) {
  execFileSync("npx", ["tsx", "scripts/create-admin.ts"], {
    env: { ...env, ADMIN_EMAIL: email, ADMIN_PASSWORD: password, ADMIN_NAME: "Ada Admin" },
    stdio: "ignore",
  });
}

/** Standard TOTP (RFC 6238): SHA-1, 30-second step, six digits. */
export function totp(base32Secret: string, at = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of base32Secret.replace(/=+$/, "").toUpperCase())
    bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const mac = createHmac("sha1", key).update(counter).digest();
  const offset = mac[mac.length - 1] & 0xf;
  const code = (mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return code.toString().padStart(6, "0");
}

export async function signIn(page: Page, email: string, password: string, secret?: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  if (secret) {
    await page.getByLabel("Six-digit code").fill(totp(secret));
    await page.getByRole("button", { name: "Verify" }).click();
  }
}

/** Complete two-factor setup and return the secret so the test can sign in again. */
export async function setUpTwoFactor(page: Page, password: string): Promise<string> {
  await expect(page).toHaveURL(/\/account\/two-factor/);
  await page.getByLabel("Confirm your password to begin").fill(password);
  await page.getByRole("button", { name: "Start setup" }).click();
  const secret = (await page.locator("code").innerText()).trim();
  await page.getByLabel("Six-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Turn on two-factor" }).click();
  await page.getByLabel("I have saved these codes").check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/review/);
  return secret;
}

export async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
}

/** Fail on any WCAG 2.2 A or AA rule that axe can detect on the current page. */
export async function expectAccessible(page: Page) {
  // The title of a signed-in page arrives with the streamed content, so wait for it.
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}
