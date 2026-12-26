import { expect, it } from "vitest";
import config from "../../next.config";

it("keeps CMS previews same-origin and restricts embedded objects and base URLs", async () => {
  const rules = await config.headers!();
  const rule = rules.find(({ source }) => source === "/:path*");
  const headers = Object.fromEntries(rule!.headers.map(({ key, value }) => [key, value]));
  const policy = headers["Content-Security-Policy"].split(";").map((part: string) => part.trim());
  expect(policy).toContain("base-uri 'self'");
  expect(policy).toContain("object-src 'none'");
  expect(policy).toContain("frame-ancestors 'self'");
  expect(headers["X-Content-Type-Options"]).toBe("nosniff");
  expect(config.poweredByHeader).toBe(false);
});
