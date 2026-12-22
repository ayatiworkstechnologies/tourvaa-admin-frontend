import type { ReactNode } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import UsersPage from "@/app/admin/users/page";

const { api, toast } = vi.hoisted(() => ({
  api: { get: vi.fn(), delete: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("@/lib/api/client", () => ({ default: api }));
vi.mock("@/hooks/useToast", () => ({ useToast: () => toast }));
vi.mock("@/hooks/useDashboard", () => ({ useDashboard: () => ({ dashboard: {}, loading: false }) }));
vi.mock("@/hooks/useRoles", () => ({ useRoles: () => ({ roles: [] }) }));
vi.mock("@/hooks/useGeo", () => ({
  useGeoCountries: () => ({ countries: [] }),
  useGeoStates: () => ({ states: [] }),
  useGeoCities: () => ({ cities: [] }),
}));
vi.mock("@/components/common/ModuleWrapper", () => ({ default: ({ children }: { children: ReactNode }) => children }));

const user = { id: 7, name: "Fixture Agent", email: "fixture@example.invalid", user_type: "AGENT",
  role: { slug: "agent-reseller", name: "Travel Agent" }, is_active: true, approval_status: "approved" };

async function confirmDeletion() {
  render(<UsersPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Delete Fixture Agent" }));
  const dialog = screen.getByRole("dialog", { name: "Delete user" });
  expect(api.delete).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
}

describe("Admin user deletion", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    api.get.mockResolvedValue({ data: { items: [user], total: 1, total_pages: 1 } });
  });

  it.each([
    [409, { message: "This Agent account has linked financial records. Block the account instead." },
      "This Agent account has linked financial records. Block the account instead."],
    [409, { detail: "This user has linked conversations. Block the account instead." },
      "This user has linked conversations. Block the account instead."],
    [500, { message: "Unexpected server error" },
      "The server could not complete the request. Please try again later."],
  ])("handles HTTP %i without removing the row", async (status, data, expected) => {
    api.delete.mockRejectedValueOnce(Object.assign(new Error("Request failed"), {
      isAxiosError: true, response: { status, data },
    }));
    await confirmDeletion();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expected));
    expect(screen.getByText("Fixture Agent")).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("disables repeat deletion and refreshes only after success", async () => {
    let resolveDelete!: () => void;
    api.delete.mockReturnValueOnce(new Promise<void>((resolve) => { resolveDelete = resolve; }));
    await confirmDeletion();
    const button = screen.getByRole("button", { name: "Delete Fixture Agent" });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(api.delete).toHaveBeenCalledExactlyOnceWith("/users/7");
    expect(toast.success).not.toHaveBeenCalled();
    api.get.mockResolvedValueOnce({ data: { items: [], total: 0, total_pages: 1 } });
    await act(async () => resolveDelete());
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("User deleted successfully."));
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Fixture Agent")).toBeNull();
  });
});
