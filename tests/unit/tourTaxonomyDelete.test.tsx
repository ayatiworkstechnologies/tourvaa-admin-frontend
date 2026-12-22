import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import CategoriesPage from "@/app/admin/tours/categories/page";
import SubcategoriesPage from "@/app/admin/tours/subcategories/page";

const fixture = vi.hoisted(() => ({
  role: "super-admin", list: vi.fn(), remove: vi.fn(), toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("@/providers/AuthProvider", () => ({
  useAuthContext: () => ({ hasPermission: () => true, user: { role: { slug: fixture.role } } }),
}));
vi.mock("@/hooks/useToast", () => ({ useToast: () => fixture.toast }));
vi.mock("@/components/common/ModuleWrapper", () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/components/cms/TourCategoryTabs", () => ({ default: () => null }));
vi.mock("@/lib/api/services/cmsService", () => ({
  listCms: fixture.list, deleteCms: fixture.remove,
  createCms: vi.fn(), updateCms: vi.fn(), updateCmsStatus: vi.fn(),
}));

afterEach(() => {
  cleanup();
  fixture.role = "super-admin";
  vi.resetAllMocks();
});

it.each([
  { Page: CategoriesPage, endpoint: "/tour-categories", name: "Walking", field: "category_name" },
  { Page: SubcategoriesPage, endpoint: "/tour-subcategories", name: "Day hikes", field: "subcategory_name" },
])("confirms and deletes $name only after approval, then refreshes", async ({ Page, endpoint, name, field }) => {
  let removed = false;
  fixture.list.mockImplementation(async () => ({ items: removed ? [] : [{ id: 4, [field]: name, status: "active" }], total: Number(!removed), total_pages: 1 }));
  fixture.remove.mockImplementation(async () => { removed = true; });
  render(<Page />);
  const trigger = await screen.findByRole("button", { name: `Delete ${name}` });
  fireEvent.click(trigger);
  const dialog = screen.getByRole("dialog");
  expect(dialog).toHaveTextContent(name);
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(fixture.remove).not.toHaveBeenCalled();
  await waitFor(() => expect(trigger).toBeEnabled());

  fireEvent.click(trigger);
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(trigger).not.toBeInTheDocument());
  expect(fixture.remove).toHaveBeenCalledExactlyOnceWith(endpoint, 4);
  expect(fixture.toast.success).toHaveBeenCalled();
});

it("surfaces a dependency conflict and leaves the row visible", async () => {
  fixture.list.mockResolvedValue({ items: [{ id: 4, category_name: "Walking", status: "active" }], total: 1 });
  const detail = "This category is assigned to tours. Please deactivate it instead.";
  fixture.remove.mockRejectedValue({ isAxiosError: true, response: { status: 409, data: { detail } } });
  render(<CategoriesPage />);
  const trigger = await screen.findByRole("button", { name: "Delete Walking" });
  fireEvent.click(trigger);
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(fixture.toast.error).toHaveBeenCalledWith(detail));
  expect(trigger).toBeEnabled();
});

it("hides the delete button for other administrators", async () => {
  fixture.role = "admin";
  fixture.list.mockResolvedValue({ items: [{ id: 4, category_name: "Walking", status: "active" }], total: 1 });
  render(<CategoriesPage />);
  await screen.findByText("Walking");
  expect(screen.queryByRole("button", { name: "Delete Walking" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Toggle status" })).toBeInTheDocument();
});
