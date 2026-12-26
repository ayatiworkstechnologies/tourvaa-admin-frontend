import { expect, test } from "@playwright/test";

for (const width of [1440, 390]) {
  test(`guest navigation opens the public affiliate landing page at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const consent = page.getByRole("button", { name: /essential only/i });
    if (await consent.isVisible()) await consent.click();
    const menu = width < 1024 ? "Toggle navigation" : "Profile";
    await page.getByRole("button", { name: menu, exact: true }).click();
    const link = page.locator("header").getByRole("link", { name: "Affiliate Portal", exact: true });
    await expect(link).toHaveAttribute("href", "/affiliate-portal");
    await link.click();
    await expect(page.getByRole("link", { name: "Affiliate sign in" }).first()).toBeVisible();
    await expect(page).toHaveURL("/affiliate-portal");
  });
}
