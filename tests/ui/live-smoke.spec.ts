import { expect, test } from "@playwright/test";

test("connects the live workspace, shows connector status, and executes a live slack action", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Connect Workspace" }).first().click();

  await expect(page.getByText("Live provider state is visible.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Gmail" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Google Calendar" })).toBeVisible();

  await page.getByRole("link", { name: "Open action queue" }).click();
  const slackCard = page.locator("article").filter({ hasText: "slack" }).first();
  await slackCard.getByRole("button", { name: "Approve" }).click();
  await slackCard.getByRole("button", { name: "Execute" }).click();

  await expect(
    page.getByText("executed through the slack adapter after explicit approval.")
  ).toBeVisible();
});
