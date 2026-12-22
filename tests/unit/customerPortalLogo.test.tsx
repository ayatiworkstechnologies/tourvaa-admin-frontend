import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CustomerPortalHeader from "@/components/customer/CustomerPortalHeader";
import { fetchPublicSettings } from "@/lib/api/publicClient";
import { PublicSettingsProvider } from "@/providers/PublicSettingsProvider";

const route = vi.hoisted(() => ({ pathname: "/customer/dashboard" }));
vi.mock("next/navigation", () => ({ usePathname: () => route.pathname }));
vi.mock("@/lib/api/publicClient", () => ({ fetchPublicSettings: vi.fn() }));
vi.mock("@/providers/AuthProvider", () => ({ useAuthContext: () => ({ user: null }) }));
vi.mock("@/providers/TravelStoreProvider", () => ({ useTravelStore: () => ({ wishlistCount: 0, compareCount: 0 }) }));
vi.mock("@/components/public/LanguageCurrencySelector", () => ({ default: () => null }));
vi.mock("@/components/ui/NotificationInbox", () => ({ default: () => null }));

function renderHeader() {
  return render(<PublicSettingsProvider><CustomerPortalHeader /></PublicSettingsProvider>);
}

function brandingUpdate(logo: string) {
  act(() => {
    window.dispatchEvent(new CustomEvent("tourvaa:branding-updated", { detail: { logo } }));
  });
}

beforeEach(() => {
  route.pathname = "/customer/dashboard";
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.resetAllMocks();
});

describe("Customer portal platform logo", () => {
  it.each(["dashboard", "bookings", "payments", "wishlist", "reviews", "support"])("loads and resolves the configured logo on %s", async (page) => {
    route.pathname = `/customer/${page}`;
    vi.mocked(fetchPublicSettings).mockResolvedValue({ logo: " http://localhost:8000/storage/platform-logo.png " });
    renderHeader();

    const link = screen.getByRole("link", { name: "Tourvaa" });
    expect(link).toHaveAttribute("href", "/");
    expect(link).toHaveTextContent("Tourvaa");
    const logo = await within(link).findByRole("img", { name: "Tourvaa" });
    expect(logo).toHaveAttribute("src", "/storage/platform-logo.png");
    expect(logo).toHaveClass("object-contain");
  });

  it("refreshes a cached logo, falls back on image failure and accepts later branding updates", async () => {
    window.localStorage.setItem("tourvaa:public-settings", JSON.stringify({ logo: "/storage/cached.png" }));
    vi.mocked(fetchPublicSettings).mockResolvedValue({ logo: "https://example.com/saved.png" });
    renderHeader();

    const link = screen.getByRole("link", { name: "Tourvaa" });
    expect(within(link).getByRole("img")).toHaveAttribute("src", "/storage/cached.png");
    await act(async () => {});
    const logo = within(link).getByRole("img");
    expect(logo).toHaveAttribute("src", "https://example.com/saved.png");

    fireEvent.error(logo);
    expect(link).toHaveTextContent("Tourvaa");
    expect(within(link).queryByRole("img")).not.toBeInTheDocument();

    brandingUpdate("/storage/replacement.png");
    expect(within(link).getByRole("img")).toHaveAttribute("src", "/storage/replacement.png");

    brandingUpdate("");
    expect(link).toHaveTextContent("Tourvaa");
    expect(within(link).queryByRole("img")).not.toBeInTheDocument();
  });

  it("retains the text header on other customer pages", async () => {
    route.pathname = "/customer/profile";
    vi.mocked(fetchPublicSettings).mockResolvedValue({ logo: "/storage/platform-logo.png" });
    renderHeader();
    await act(async () => {});

    const link = screen.getByRole("link", { name: "Tourvaa" });
    expect(link).toHaveTextContent("Tourvaa");
    expect(within(link).queryByRole("img")).not.toBeInTheDocument();
  });
});
