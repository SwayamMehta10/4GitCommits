import { expect, test } from "@playwright/test";

test("loads the demo workspace and executes an approved action", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Import Demo Workspace" }).first().click();

  await expect(
    page.getByRole("heading", { name: /Intake Agent mapped the launch week/i })
  ).toBeVisible();
  await expect(page.getByText("Pricing exception is still tribal knowledge.")).toBeVisible();

  await page.getByRole("link", { name: "Open action queue" }).click();
  await page.getByRole("button", { name: "Approve" }).first().click();
  await page.getByRole("button", { name: "Execute" }).first().click();

  await expect(
    page.getByText("was executed through the mock adapter after explicit approval.")
  ).toBeVisible();
});
