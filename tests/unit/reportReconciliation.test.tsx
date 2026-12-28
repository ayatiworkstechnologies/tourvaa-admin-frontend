import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import ReportBuilder from "@/app/admin/reports/create/page";

const { get, patch, permission } = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn(), permission: vi.fn() }));
vi.mock("@/lib/api/client", () => ({ default: { get, patch } }));
vi.mock("@/hooks/useToast", () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock("@/providers/AuthProvider", () => ({ useAuthContext: () => ({ hasPermission: permission }) }));
vi.mock("@/components/common/ModuleWrapper", () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/components/ui/SearchableSelect", () => ({ default: () => null }));
vi.mock("@/components/ui/DatePicker", () => ({ default: () => null }));
vi.mock("@/hooks/useCurrency", () => ({ useCurrency: () => ({
  code: "NZD", formatExact: (amount: string, code: string) => code + " " + amount,
}) }));

async function openReport(admin: boolean) {
  const identity = {
    affiliate_id: 7, affiliate_name: "Travel partner", bookings: 1, amount: "250.00",
    approval_status: "approved", status: "active", commission_outstanding: "25.00",
    commission_paid: "0", commission_earned: "25.00", commission_overdue: "0",
    paid: "250.00", overdue: "0",
  };
  const detail = {
    identity, summary: { bookings: 1, travellers: 2, booking_value: "250.00" },
    status_breakdown: [], payment_breakdown: [],
    bookings: [{ booking_id: 23, booking_code: "TV-23", booking_status: "confirmed",
      payment_status: "partially_paid", booking_value: "250.00", travellers: 2 }],
  };
  get.mockImplementation(async (path: string) => ({
    data: { data: path.endsWith("-options") ? [] : path.endsWith("-detail") ? detail : [identity] },
  }));
  permission.mockImplementation((name) => admin && name === "reports.admin");
  render(<ReportBuilder />);
  fireEvent.click(screen.getByRole("button", { name: /Affiliate/ }));
  const run = screen.getByRole("button", { name: "Generate report" });
  await waitFor(() => expect(run).toBeEnabled());
  fireEvent.click(run);
  fireEvent.click(await screen.findByRole("button", { name: "View report" }));
  await screen.findByText("TV-23");
  expect(get).toHaveBeenCalledWith("/reports/audience-detail", {
    params: expect.objectContaining({ audience: "affiliate", entity_id: 7, currency: "NZD" }),
  });
}

it("requires a reference and submits only the selected report record", async () => {
  await openReport(true);
  expect(screen.getByLabelText("Payment status for TV-23")).toBeVisible();
  const save = screen.getByRole("button", { name: "Save record" });
  fireEvent.change(screen.getByLabelText("Payment status for TV-23"), { target: { value: "paid" } });
  expect(save).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Reference for TV-23"), { target: { value: " REF-1 " } });
  patch.mockResolvedValue({ data: { data: { status: "paid", reference: "REF-1" } } });
  fireEvent.click(save);
  await screen.findByText("REF-1");
  expect(patch).toHaveBeenCalledTimes(1);
  expect(patch).toHaveBeenCalledWith("/reports/audience/booking/23/status", {
    party_id: 7, audience: "affiliate", status: "paid", reference: "REF-1",
  });
  expect(save).toBeDisabled();
});

it("keeps the status read-only for staff without report administration", async () => {
  await openReport(false);
  expect(screen.queryByLabelText("Payment status for TV-23")).toBeNull();
  expect(screen.queryByRole("button", { name: "Save record" })).toBeNull();
});
