/**
 * The one browser journey: the whole account lifecycle in a real browser against the production
 * build, with axe-core checks on the main screen and the open dialog. Everything else is cheaper
 * to check in component and core tests.
 */
import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

async function expectNoSeriousA11yViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (violation) => violation.impact === "serious" || violation.impact === "critical",
  );
  expect(serious.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([]);
}

async function move(page: Page, button: "Deposit" | "Withdraw", cents: string): Promise<void> {
  await page.getByRole("textbox", { name: "Amount in cents" }).fill(cents);
  await page.getByRole("button", { name: button }).click();
}

test("a customer runs the whole account lifecycle", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Status: Not opened")).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await page.getByRole("button", { name: "Open account" }).click();
  await move(page, "Deposit", "100");
  await move(page, "Withdraw", "30");
  await expect(page.getByText("Balance: 70")).toBeVisible();

  await move(page, "Withdraw", "500");
  await expect(page.getByRole("status")).toHaveText("Insufficient funds: the balance is 70.");

  await page.getByRole("button", { name: "Close account" }).click();
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("button", { name: "Keep it open" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await move(page, "Withdraw", "70");
  await page.getByRole("button", { name: "Close account" }).click();
  await page.getByRole("button", { name: "Close for good" }).click();
  await expect(page.getByText("Status: Closed")).toBeVisible();

  // The state is a replay of the saved events, so it survives a reload.
  await page.reload();
  await expect(page.getByText("Status: Closed")).toBeVisible();
  await expect(page.getByRole("region", { name: "History" }).getByRole("listitem")).toHaveText([
    "Opened",
    "Deposited 100",
    "Withdrew 30",
    "Withdrew 70",
    "Closed",
  ]);
  await expectNoSeriousA11yViolations(page);
});
