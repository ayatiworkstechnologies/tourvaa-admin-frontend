import { describe, expect, it, vi } from "vitest";
import { fetchCmsCountryOptions } from "@/lib/api/cmsCountries";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/api/client", () => ({ default: { get } }));

describe("CMS country options", () => {
  it("includes inactive countries and follows all pages using master IDs", async () => {
    get.mockResolvedValueOnce({ data: { total_pages: 2, items: [
      { id: 1, country_name: "Canada", country_code: "CA", status: "active" },
    ] } }).mockResolvedValueOnce({ data: { total_pages: 2, items: [
      { id: 2, country_name: "Albania", country_code: "AL", status: "inactive" },
    ] } });

    expect(await fetchCmsCountryOptions()).toEqual([
      { id: 2, name: "Albania", code: "AL", slug: "" },
      { id: 1, name: "Canada", code: "CA", slug: "" },
    ]);
    expect(get).toHaveBeenNthCalledWith(1, "/countries", { params: { page: 1, limit: 1000 } });
    expect(get).toHaveBeenNthCalledWith(2, "/countries", { params: { page: 2, limit: 1000 } });
  });
});
