// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import Destination from "@/app/(public)/destinations/[slug]/page";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("404"); } }));
vi.mock("@/components/public/country/CountryDestinationPageContent", () => ({
  default: ({ info }: { info: { country_name: string } }) => <h1>{info.country_name}</h1>,
}));

afterEach(() => vi.unstubAllGlobals());

async function visit(slug: string, responses: Record<string, unknown>) {
  vi.stubGlobal("fetch", vi.fn(async (url: string | URL) => {
    const body = responses[new URL(url).pathname];
    return { ok: Boolean(body), json: async () => body };
  }));
  return renderToStaticMarkup(await Destination({ params: Promise.resolve({ slug }) }));
}

it("opens the existing India guide if there is no CMS guide", async () => {
  const html = await visit("india", {});
  expect(html).toContain("India");
});

it("prefers the published guide over bundled content", async () => {
  const html = await visit("india", { "/api/public/destination-guides/india": { data: { data: { country_name: "India updated" } } } });
  expect(html).toContain("India updated");
});

it("uses the active country introduction without redirecting back to tours", async () => {
  const html = await visit("sg", { "/api/public/country-pages/sg": { data: { country_name: "Singapore", hero_description: "City walks" } } });
  expect(html).toContain("City walks");
  expect(html).toContain('href="/tours/sg"');
});

it("keeps unknown destination URLs as 404s", async () => {
  await expect(visit("constructor", {})).rejects.toThrow("404");
});
