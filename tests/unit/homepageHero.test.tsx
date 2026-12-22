import { act, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import HeroSection from "@/components/public/home/HeroSection";
import { fetchHomepageBanners, type CmsBanner } from "@/lib/api/publicClient";

vi.mock("@/lib/api/publicClient", () => ({
  fetchHomepageBanners: vi.fn(), fetchContentBlock: async () => ({}), fetchPublicCountries: async () => [],
}));
vi.mock("@/components/public/home/useSectionCopy", () => ({ list: () => [], useSectionCopy: () => ({}) }));
vi.mock("@/components/public/home/sectionVisibility", () => ({ useSectionVisibility: () => () => true }));
vi.mock("@/components/public/HeroFilterBar", () => ({ default: () => <button>Search tours</button> }));

const banner: CmsBanner = {
  id: 1, title: "CMS Hero", subtitle: "CMS subtitle", image: "/storage/hero.jpg", video: null,
  cta_text: null, cta_url: null, sort_order: 0, is_active: true,
};

it("keeps search available while loading and shows the active CMS banner without flashing the default", async () => {
  let resolveBanners!: (value: CmsBanner[]) => void;
  vi.mocked(fetchHomepageBanners).mockReturnValueOnce(new Promise((resolve) => { resolveBanners = resolve; }));
  render(<HeroSection />);
  expect(screen.getByRole("button", { name: "Search tours" })).toBeEnabled();
  expect(screen.queryByText("Endless destinations. One easy search.")).not.toBeInTheDocument();
  await act(async () => resolveBanners([{ ...banner, id: 2, is_active: false, title: "Inactive Hero" }, banner]));
  expect(screen.getByRole("heading", { name: "CMS Hero" })).toBeInTheDocument();
  expect(screen.getByText("CMS subtitle")).toBeInTheDocument();
  expect(screen.getByRole("img", { name: "CMS Hero" })).toHaveAttribute("src", expect.stringContaining("hero.jpg"));
});

it("uses the approved default after an empty response", async () => {
  vi.mocked(fetchHomepageBanners).mockResolvedValueOnce([]);
  render(<HeroSection />);
  expect(await screen.findByRole("heading", { name: "Endless destinations. One easy search." })).toBeInTheDocument();
});

it("keeps search available after an API failure", async () => {
  vi.mocked(fetchHomepageBanners).mockRejectedValueOnce(new Error("Unavailable"));
  await act(async () => { render(<HeroSection />); });
  expect(screen.getByRole("button", { name: "Search tours" })).toBeEnabled();
  expect(screen.queryByText("Endless destinations. One easy search.")).not.toBeInTheDocument();
});
