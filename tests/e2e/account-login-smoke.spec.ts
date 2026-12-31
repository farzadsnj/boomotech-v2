import { expect, test } from "@playwright/test";
import { signInAdministrator } from "./auth-helpers";

test.describe("prepared account login smoke tests", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("boomotech-cookie-notice-seen", "yes"));
  });
  test("signs in the verified sample customer", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email address").fill("sample-customer@example.test");
    await page.locator('input[name="password"]').fill("SyntheticCustomerPassword9");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { name: "Welcome, Sample Customer" })).toBeVisible();
  });

  test("signs in the prepared administrator with MFA", async ({ page }) => {
    await signInAdministrator(page);
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: "Operations dashboard" })).toBeVisible();
  });

  test("updates customer details and password, then securely deactivates the account", async ({ page }) => {
    test.setTimeout(60_000);
    const currentPassword = "SyntheticCustomerPassword9";
    const replacementPassword = "UpdatedSyntheticCustomerPassword9";
    await page.goto("/login");
    await page.getByLabel("Email address").fill("sample-customer@example.test");
    await page.locator('input[name="password"]').fill(currentPassword);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/dashboard/settings");

    await page.getByLabel("Full name").fill("Updated Sample Customer");
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByText("Your account name has been updated.")).toBeVisible();

    await page.locator('#current-password').fill(currentPassword);
    await page.locator('#new-password').fill(replacementPassword);
    await page.locator('#confirm-new-password').fill(replacementPassword);
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByText(/password has been changed/i)).toBeVisible();

    await page.locator('#deactivation-password').fill(replacementPassword);
    await page.getByLabel("Type DEACTIVATE to confirm").fill("DEACTIVATE");
    await page.getByRole("button", { name: "Deactivate my account" }).click();
    await expect(page).toHaveURL(/\/login\?deactivated=true$/);
    await expect(page.getByRole("status")).toContainText("Your account is deactivated");

    await page.getByLabel("Email address").fill("sample-customer@example.test");
    await page.locator('input[name="password"]').fill(replacementPassword);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.locator(".auth-form__error[role='alert']")).toHaveText("The sign-in details could not be verified.");
  });
});
