import { expect, test } from "@playwright/test";

for (const admin of [false, true]) {
  test(`affiliate feedback on the ${admin ? "admin" : "affiliate"} profile`, async ({ page, baseURL }) => {
    test.skip(!baseURL || !["localhost", "127.0.0.1"].includes(new URL(baseURL).hostname), "Local fixtures only");
    test.setTimeout(90000);
    const role = admin ? "admin" : "affiliate";
    await page.context().addCookies(["access", "csrf"].map(key => ({
      name: "tourvaa_" + (admin ? "admin_" : "") + key, value: "local-fixture", url: baseURL!,
    })));
    const profile = {
      id: 42, name: "Fixture Affiliate", email: "fixture@example.test", country_name: "Singapore",
      business_type: "Agency", website_url: "https://fixture.example.test", status: "active",
      commission_percentage: "7.25", consent_rate: "7.25", commission_accepted_at: "2026-12-01",
      approval_status: "pending", verification_submitted: false,
    };
    const user = { id: 12, name: "Fixture", role: { slug: role, name: role }, user_type: role.toUpperCase(),
      approval_status: "approved", profile_status: "active", account_status: "ACTIVE" };
    let read = false;
    await page.route("**/api/**", async route => {
      const path = new URL(route.request().url()).pathname.slice(4).replace(/\/$/, "");
      if (path === "/affiliates/submit-verification") profile.verification_submitted = true;
      if (path === "/notifications/55/read") read = true;
      const payload: Record<string, unknown> = {
        "/dashboard/me": { user, dashboard_type: role, permissions: [{ slug: "affiliates.view" }, { slug: "notifications.view" }],
          menus: [], sidebar_menu: [], allowed_modules: ["affiliates"], stats: {}, pending_approvals: [] },
        "/affiliates/me": profile, "/affiliates/42": profile,
        "/notifications": [{ id: 55, title: "New referral link", message: "View it in My Links.",
          created_at: new Date().toISOString(), is_read: read, entity_type: "affiliate_link", entity_id: 9,
          metadata: { action_url: "/affiliate/referral-links" } }],
      };
      await route.fulfill({ json: { status: "success", data: payload[path] ?? [], items: [], total: 0 } });
    });
    await page.goto(admin ? "/admin/affiliates/42" : "/affiliate/profile", { waitUntil: "domcontentloaded" });
    if (admin) {
      await expect(page.getByText("Profile Details", { exact: true }).first()).toBeVisible({ timeout: 20000 });
      await expect(page.getByText(profile.website_url).first()).toBeVisible();
      await expect(page.getByText("Documents", { exact: true })).toHaveCount(0);
      return;
    }
    await expect(page.getByText(/Agreed commission 7.25%/)).toBeVisible({ timeout: 20000 });
    await expect(page.locator("option[value=bank_transfer]")).toHaveCount(1);
    await expect(page.getByText(/PayPal|Verification Documents/i)).toHaveCount(0);
    await page.getByRole("button", { name: "Submit for Verification" }).click();
    await expect(page.getByText("Pending Tourvaa Approval")).toBeVisible();
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByText("Pending Tourvaa Approval")).toBeVisible();
    await page.getByRole("button", { name: "Notifications", exact: true }).click();
    await page.getByText("New referral link", { exact: true }).click();
    await expect(page).toHaveURL(/\/affiliate\/referral-links/);
    expect(read).toBe(true);
  });
}
