import { expect, test } from "@playwright/test";
import {
  createAdmin,
  expectAccessible,
  resetDatabase,
  setUpTwoFactor,
  signIn,
  signOut,
} from "./helpers";

const ADMIN = { email: "admin@example.test", password: "admin-password-for-e2e" };
const REVIEWER = { email: "reviewer@example.test", password: "reviewer-password-e2e" };

test.beforeAll(async () => {
  await resetDatabase();
  createAdmin(ADMIN.email, ADMIN.password);
});

test("logged-out visitors cannot open staff pages", async ({ page }) => {
  for (const path of ["/review", "/account", "/admin/users", "/account/two-factor"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
  }
});

test("there is no public sign-up", async ({ request }) => {
  const response = await request.post("/api/auth/sign-up/email", {
    data: { email: "intruder@example.test", password: "a-long-enough-password", name: "Intruder" },
  });
  expect(response.ok()).toBe(false);
});

test("a wrong password is refused", async ({ page }) => {
  await signIn(page, ADMIN.email, "not-the-password");
  await expect(page.locator("main [role=alert]")).toContainText("incorrect");
  await expect(page).toHaveURL(/\/login/);
});

test("admin and reviewer journey with roles enforced on the server", async ({ page, browser }) => {
  // Admin signs in and is forced through two-factor setup before anything else.
  await signIn(page, ADMIN.email, ADMIN.password);
  await expect(page).toHaveURL(/\/account\/two-factor/);
  await page.goto("/admin/users");
  await expect(page).toHaveURL(/\/account\/two-factor/);
  await expectAccessible(page);
  const adminSecret = await setUpTwoFactor(page, ADMIN.password);

  // Admin invites a reviewer.
  await page.goto("/admin/users");
  await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();
  await expectAccessible(page);
  await page.getByLabel("Email").fill(REVIEWER.email);
  await page.getByRole("button", { name: "Create invitation" }).click();
  const link = await page.getByLabel("Invitation link (shown only once)").inputValue();
  expect(link).toContain("/accept-invite?token=");
  await signOut(page);

  // The reviewer accepts in a fresh browser, sets up two-factor, and is kept out of admin pages.
  const reviewerContext = await browser.newContext();
  const reviewerPage = await reviewerContext.newPage();
  await reviewerPage.goto(link);
  await expectAccessible(reviewerPage);
  await reviewerPage.getByLabel("Your name").fill("Rita Reviewer");
  await reviewerPage.getByLabel("Choose a password").fill(REVIEWER.password);
  await reviewerPage.getByLabel("Repeat the password").fill(REVIEWER.password);
  await reviewerPage.getByRole("button", { name: "Create account" }).click();
  await expect(reviewerPage).toHaveURL(/\/login\?welcome=1/);
  await expectAccessible(reviewerPage);

  await reviewerPage.goto(link);
  await expect(reviewerPage.locator("main [role=alert]")).toContainText("invalid, already used, or expired");

  await signIn(reviewerPage, REVIEWER.email, REVIEWER.password);
  await setUpTwoFactor(reviewerPage, REVIEWER.password);
  await expect(reviewerPage.getByRole("link", { name: "Users" })).toHaveCount(0);
  await expectAccessible(reviewerPage);
  await reviewerPage.goto("/admin/users");
  await expect(reviewerPage).toHaveURL(/\/forbidden/);
  await reviewerPage.goto("/account");
  await expect(reviewerPage.getByText("Rita Reviewer").first()).toBeVisible();
  await expectAccessible(reviewerPage);

  // Admin signs in again (password, then code) and disables the reviewer.
  await signIn(page, ADMIN.email, ADMIN.password, adminSecret);
  await expect(page).toHaveURL(/\/review/);
  await page.goto("/admin/users");
  await page.getByText("Manage Rita Reviewer").click();
  const form = page.locator("li", { hasText: "Rita Reviewer" });
  await form.getByLabel("Status").selectOption("false");
  await form.getByLabel("Reason for the change").fill("End-to-end test");
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(form.getByText("Disabled").first()).toBeVisible();

  // The reviewer's open session stops working at once, and they cannot sign in again.
  await reviewerPage.goto("/review");
  await expect(reviewerPage).toHaveURL(/\/login/);
  await signIn(reviewerPage, REVIEWER.email, REVIEWER.password);
  await expect(reviewerPage.locator("main [role=alert]")).toBeVisible();
  await expect(reviewerPage).toHaveURL(/\/login/);
  await reviewerContext.close();
});

test("public pages pass accessibility checks", async ({ page }) => {
  for (const path of ["/", "/login", "/forbidden", "/accept-invite"]) {
    await page.goto(path);
    await expectAccessible(page);
  }
});
