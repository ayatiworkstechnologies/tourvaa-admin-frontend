import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import PopularSearchesEditor from "@/components/admin/cms/PopularSearchesEditor";
import ExploreDirectorySection from "@/components/public/ExploreDirectorySection";

const { get, put, fetchBlock, fetchCountries } = vi.hoisted(() => ({
  get: vi.fn(), put: vi.fn(), fetchBlock: vi.fn(), fetchCountries: vi.fn(),
}));
vi.mock("@/lib/api/client", () => ({ default: { get, put } }));
vi.mock("@/hooks/useToast", () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock("@/lib/api/publicClient", () => ({
  fetchContentBlock: fetchBlock, fetchPublicCountries: fetchCountries,
  fetchPublicCities: async () => [], fetchPublicCategories: async () => [],
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("publishes ordered master IDs after add, replace, reorder and remove", async () => {
  let saved = { countries: [] as number[], cities: [] as number[], categories: [] as number[] };
  let version = 0;
  get.mockImplementation(async (url) => {
    if (url.includes("/content-blocks/")) return { data: { data: { data: saved, version } } };
    const masters: Record<string, unknown[]> = {
      "/countries": [{ id: 1, country_name: "France", status: "active" }, { id: 2, country_name: "Japan", status: "inactive" }, { id: 3, country_name: "India" }],
      "/cities": [{ id: 7, city_name: "São Paulo", country_name: "Brazil", status: "inactive" }],
      "/tour-categories": [{ id: 8, category_name: "Adventure" }],
    };
    return { data: { items: masters[url], total_pages: url === "/cities" ? 695 : 1 } };
  });
  put.mockImplementation(async (_url, body) => {
    saved = body.data;
    return { data: { data: { version: ++version } } };
  });
  const changed = vi.fn();
  render(<PopularSearchesEditor onChanged={changed} />);
  await screen.findByRole("heading", { name: "Top Countries to Visit" });
  function choose(name: string, action = "Add Item") {
    fireEvent.click(screen.getByRole("button", { name: /Select an item for/ }));
    fireEvent.change(screen.getByRole("textbox", { name: "Search options" }), { target: { value: name } });
    fireEvent.click(screen.getByRole("option", { name }));
    fireEvent.click(screen.getByRole("button", { name: action }));
  }
  expect(get.mock.calls.some(([url]) => url === "/cities")).toBe(false);
  choose("France");
  choose("Japan");
  fireEvent.click(screen.getByRole("button", { name: "Select an item for Top Countries to Visit" }));
  expect(screen.queryByRole("option", { name: "France" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("option", { name: "India" }));
  fireEvent.click(screen.getByRole("button", { name: "Edit France" }));
  choose("India", "Replace Item");
  fireEvent.click(screen.getByRole("button", { name: "Move Japan up" }));
  fireEvent.click(screen.getByRole("tab", { name: "Top Cities to Visit" }));
  fireEvent.click(screen.getByRole("button", { name: "Select an item for Top Cities to Visit" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Search options" }), { target: { value: "São Paulo" } });
  fireEvent.click(await screen.findByRole("option", { name: "São Paulo — Brazil" }));
  fireEvent.click(screen.getByRole("button", { name: "Add Item" }));
  expect(get.mock.calls.filter(([url]) => url === "/cities")).toHaveLength(1);
  expect(get).toHaveBeenCalledWith("/cities", expect.objectContaining({ params: { search: "São Paulo", page: 1, limit: 40 } }));
  fireEvent.click(screen.getByRole("tab", { name: "Top Attraction Categories" }));
  choose("Adventure");
  fireEvent.click(screen.getByRole("button", { name: "Remove Adventure" }));
  fireEvent.click(screen.getByRole("button", { name: "Save & Publish" }));
  await screen.findByRole("button", { name: "Save & Publish" });
  expect(put).toHaveBeenCalledWith("/cms/content-blocks/popular_searches", {
    data: { countries: [2, 3], cities: [7], categories: [] }, expected_version: 0,
  });
  expect(changed).toHaveBeenCalled();
  cleanup();
  render(<PopularSearchesEditor onChanged={changed} />);
  const list = await screen.findByRole("list");
  expect(within(list).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
    expect.stringContaining("1. Japan"), expect.stringContaining("2. India"),
  ]);
});

it("only renders curated selections, preserves Unicode and routes, and keeps empty tabs empty", async () => {
  fetchBlock.mockResolvedValue({ data: { entries: {
    countries: [{ id: 2, name: "Japan", status: "inactive" }, { id: 1, name: "France", slug: "france", status: "active" }],
    cities: [{ id: 7, name: "São Paulo", country: "Brazil" }],
    categories: [{ id: 8, name: "Adventure", slug: "adventure" }],
  } } });
  render(<ExploreDirectorySection />);
  await screen.findByRole("link", { name: "Japan" });
  expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/tours?country=Japan", "/destinations/france"]);
  fireEvent.click(screen.getByRole("tab", { name: "Top cities to visit" }));
  expect(screen.getByRole("link", { name: "São Paulo" })).toHaveAttribute("href", "/tours?destination=S%C3%A3o+Paulo&country=Brazil");
  fireEvent.click(screen.getByRole("tab", { name: "Top attraction categories" }));
  expect(screen.getByRole("link", { name: "Adventure" })).toHaveAttribute("href", "/tours?category=adventure");
  expect(fetchCountries).not.toHaveBeenCalled();
});

it("does not repopulate deliberately empty selections", async () => {
  fetchBlock.mockResolvedValue({ data: { entries: { countries: [], cities: [], categories: [] } } });
  render(<ExploreDirectorySection />);
  await screen.findByText("No searches are listed in this tab.");
  expect(screen.getByText("No searches are listed in this tab.")).toBeInTheDocument();
  expect(fetchCountries).not.toHaveBeenCalled();
});

it("keeps the published-tour fallback before the first CMS save", async () => {
  fetchBlock.mockResolvedValue({ data: {} });
  fetchCountries.mockResolvedValue([{ country_name: "New Zealand" }]);
  render(<ExploreDirectorySection />);
  expect(await screen.findByRole("link", { name: "New Zealand" })).toHaveAttribute("href", "/destinations/new-zealand");
  expect(fetchCountries).toHaveBeenCalledWith(true);
});
