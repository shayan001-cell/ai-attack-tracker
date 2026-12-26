import { expect, test, type Page } from "@playwright/test";
import { createAdmin, expectAccessible, resetDatabase, setUpTwoFactor, signIn, signOut } from "./helpers";

const ADMIN = { email: "admin@example.test", password: "admin-password-for-e2e" };
const REVIEWER = { email: "reviewer@example.test", password: "reviewer-password-e2e" };

test.beforeAll(async () => {
  await resetDatabase();
  createAdmin(ADMIN.email, ADMIN.password);
});

async function approve(page: Page) {
  const region = page.getByRole("region", { name: "Approve" });
  const boxes = region.getByRole("checkbox");
  await expect(boxes).toHaveCount(4);
  for (const box of await boxes.all()) await box.check();
  await region.getByRole("button", { name: "Approve" }).click();
}

test("a High incident goes from New to Verified only after two different reviewers approve", async ({ page, browser }) => {
  // Two staff accounts.
  await signIn(page, ADMIN.email, ADMIN.password);
  await setUpTwoFactor(page, ADMIN.password);
  await page.goto("/admin/users");
  await page.getByLabel("Email").fill(REVIEWER.email);
  await page.getByRole("button", { name: "Create invitation" }).click();
  const link = await page.getByLabel("Invitation link (shown only once)").inputValue();

  const context = await browser.newContext();
  const reviewer = await context.newPage();
  await reviewer.goto(link);
  await reviewer.getByLabel("Your name").fill("Rita Reviewer");
  await reviewer.getByLabel("Choose a password").fill(REVIEWER.password);
  await reviewer.getByLabel("Repeat the password").fill(REVIEWER.password);
  await reviewer.getByRole("button", { name: "Create account" }).click();
  await reviewer.getByRole("button", { name: "Sign in" }).waitFor();
  await signIn(reviewer, REVIEWER.email, REVIEWER.password);
  await setUpTwoFactor(reviewer, REVIEWER.password);

  // The admin adds an incident by hand.
  await page.goto("/review");
  await expect(page.getByText("Nothing new is waiting for review.")).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("link", { name: "Add an incident" }).click();
  await expect(page.getByRole("heading", { name: "Add an incident" })).toBeVisible();
  await expectAccessible(page);
  await page.locator("#title:visible").fill("Deepfake video promotes a fake investment");
  await page.getByLabel("Plain-language summary").fill("A fabricated video of a presenter was used in adverts for a fraudulent investment scheme.");
  await page.getByLabel("People affected").fill("25000");
  await expect(page.getByText("Severity from the rules: High")).toBeVisible();
  await page.getByLabel("Source 1 web address").fill("https://example.org/warning");
  await page.locator("#sourceTitle-0").fill("Regulator warning");
  await page.getByRole("button", { name: "Add to the review queue" }).click();

  await expect(page.getByRole("heading", { name: "Deepfake video promotes a fake investment" })).toBeVisible();
  await expect(page.getByText("0 of 2 approvals").first()).toBeVisible();
  await expectAccessible(page);
  const url = page.url();

  // An approval without the confirmations is refused.
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.locator("main [role=alert]")).toContainText("Tick every confirmation");

  // First approval: recorded, but not published.
  await approve(page);
  await expect(page.getByText("A different reviewer must also approve")).toBeVisible();
  await expect(page.getByText("1 of 2 approvals").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve" })).toBeDisabled();

  // The reviewer finds it under In review and gives the second approval.
  await reviewer.goto("/review?status=IN_REVIEW");
  await reviewer.getByRole("link", { name: "Deepfake video promotes a fake investment" }).click();
  await approve(reviewer);
  await expect(reviewer.getByText("The incident is now Verified.")).toBeVisible();
  await reviewer.goto(url);
  await expect(reviewer.getByText("Verified", { exact: true }).first()).toBeVisible();
  await expectAccessible(reviewer);

  // The audit log shows the whole story.
  await reviewer.goto("/audit?type=Incident");
  for (const action of ["Incident created", "Approved", "Verified and published"])
    await expect(reviewer.getByRole("listitem").filter({ hasText: action }).first()).toBeVisible();
  await expect(reviewer.getByText("Who: Ada Admin").first()).toBeVisible();
  await expect(reviewer.getByText("Who: Rita Reviewer").first()).toBeVisible();
  await expectAccessible(reviewer);
  await context.close();
  await signOut(page);
});

test("edit, reject and reopen work from the incident page", async ({ page }) => {
  // Starts from an empty database so the test does not depend on the one above.
  await resetDatabase();
  createAdmin(ADMIN.email, ADMIN.password);
  await signIn(page, ADMIN.email, ADMIN.password);
  await setUpTwoFactor(page, ADMIN.password);

  await page.goto("/review/new");
  await page.locator("#title:visible").fill("Chatbot follows hidden text");
  await page.getByLabel("Plain-language summary").fill("A support chatbot followed hidden text on a page and showed a wrong link.");
  await page.getByLabel("People affected").fill("40");
  await page.getByRole("button", { name: "Add to the review queue" }).click();
  await expect(page.getByRole("heading", { name: "Chatbot follows hidden text" })).toBeVisible();

  // Edit: needs a reason, raises the version.
  await page.locator("#title:visible").fill("Chatbot follows hidden text on a web page");
  await page.getByLabel("Reason for the change").fill("Clearer title");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("saved as a new version")).toBeVisible();
  await expect(page.getByText("Version 2", { exact: true })).toBeVisible();

  // Approval is blocked without a source.
  await expect(page.getByText("Add at least one source before approving.")).toBeVisible();

  // Reject, then reopen.
  await page.getByLabel("Reason for rejecting").fill("Out of scope");
  await page.getByRole("button", { name: "Reject" }).click();
  await expect(page.getByText("Rejected", { exact: true }).first()).toBeVisible();
  await page.getByLabel("Reason for reopening").fill("New evidence");
  await page.getByRole("button", { name: "Reopen for review" }).click();
  await expect(page.getByText("In review", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Reason: New evidence")).toBeVisible();
});
