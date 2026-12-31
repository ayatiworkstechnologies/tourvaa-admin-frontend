import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import Report from "@/app/admin/reports/create/page";

const supplier = {
  supplier_id: 1, supplier_name: "Sample Tours", code: "SUP-1", status: "active",
  approval_status: "approved", email: "office@example.test", bookings: 2, completed_bookings: 1,
  amount: "300.00", completed_value: "200.00", partner_earnings: "240.00", supplier_deposit: "20.00", supplier_payable: "220.00",
};
vi.mock("@/components/common/ModuleWrapper", () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/components/ui/DatePicker", () => ({ default: () => null }));
vi.mock("@/components/ui/SearchableSelect", () => ({ default: () => null }));
vi.mock("@/providers/AuthProvider", () => ({ useAuthContext: () => ({ hasPermission: () => true }) }));
vi.mock("@/hooks/useToast", () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
const display = {
  code: "NZD", formatExact: (value: number | string, code: string) =>
    (code === "NZD" ? "NZ$" : "US$") + Number(value).toFixed(2),
};
vi.mock("@/hooks/useCurrency", () => ({ useCurrency: () => display }));
const download = vi.fn();
const save = vi.fn(async (_id, _audience, _party, record) => record);
vi.mock("@/lib/api/services/reportService", () => ({
  saveReportStatus: (...args: Parameters<typeof save>) => save(...args),
  exportAudienceReport: (...args: unknown[]) => download(...args),
  getAudienceOptions: async () => [],
  getAudienceReport: async (audience: string, _id: number, _start: string, _end: string, code: string) => audience === "customer" ? [{
    customer_id: 4, customer_name: "Sample Customer", status: "active", approval_status: "verified",
    bookings: 1, amount: "100.00", paid: "100.00", pending: "0", overdue: "0",
  }] : audience === "affiliate" ? [{
    affiliate_id: 9, affiliate_name: "Sample Affiliate", status: "active", approval_status: "approved",
    bookings: 1, amount: "100.00", paid: "100.00", overdue: "0", commission_earned: "3", commission_overdue: "0",
  }] : audience === "agent" ? [{
    agent_id: 7, agent_name: "Sample Agent", status: "active", approval_status: "approved",
    bookings: 3, amount: code === "USD" ? "300.00" : "600.00", paid: "150.00", overdue: "120.00",
    commission_earned: "15.00", commission_overdue: "7.00", commission_outstanding: "12.00",
  }] : [supplier],
  getAudienceReportDetail: async (audience: string, _id: number, _start: string, _end: string, code: string) => ({
    identity: audience === "customer" ? { customer_id: 4, customer_name: "Sample Customer", overdue: "0" } : audience === "affiliate" ? { affiliate_id: 9, affiliate_name: "Sample Affiliate", overdue: "0", commission_overdue: "0" } : audience === "agent" ? { agent_id: 7, agent_name: "Sample Agent", overdue: "0", commission_overdue: "0" } : supplier,
    summary: { bookings: 2, travellers: 2, booking_value: code === "USD" ? "300.00" : "600.00",
      partner_earnings: "240.00", pending: "100.00", paid: "200.00", tourvaa_revenue: "60.00" },
    bookings: [{
      booking_id: 3, booking_code: "TVAA-1102-26", booking_status: "confirmed",
      payment_status: "paid", booking_value: code === "USD" ? "50.00" : "100.00", paid: "100.00", pending: "0.00",
      partner_earnings: "80.00", supplier_payable: "80.00", deposit_currency: "NZD", tourvaa_revenue: "20.00",
    }], status_breakdown: [], payment_breakdown: [],
  }),
}));

it("separates agent debt from commission due on completed tours", async () => {
  render(<Report />);
  fireEvent.click(screen.getByRole("button", { name: /^Agent / }));
  const generate = screen.getByRole("button", { name: "Generate report" });
  await waitFor(() => expect(generate).toBeEnabled());
  fireEvent.click(generate);
  const table = within(await screen.findByRole("table"));
  expect(table.getAllByRole("columnheader").map(cell => cell.textContent)).toEqual([
    "ID", "Name & contact", "Status", "Bookings", "Booking value", "Paid by agent",
    "Overdue", "Commission earned", "Outstanding payment", "Action",
  ]);
  expect(table.getAllByRole("cell").slice(3, 9).map(cell => cell.textContent)).toEqual([
    "3", "NZ$600.00", "NZ$150.00", "NZ$120.00", "NZ$15.00", "NZ$7.00",
  ]);
  expect(screen.getAllByText("NZ$7.00")).toHaveLength(2);
  expect(screen.queryByText("NZ$12.00")).toBeNull();
});

it("refreshes an open Agent report, its booking lines and export currency on header change", async () => {
  const { rerender } = render(<Report />);
  fireEvent.click(screen.getByRole("button", { name: /^Agent / }));
  const generate = screen.getByRole("button", { name: "Generate report" });
  await waitFor(() => expect(generate).toBeEnabled());
  fireEvent.click(generate);
  fireEvent.click(await screen.findByRole("button", { name: "View report" }));
  await screen.findByText("TVAA-1102-26");
  try {
    display.code = "USD";
    rerender(<Report />);
    await screen.findByText("US$50.00");
    expect(screen.getAllByText("US$300.00")).toHaveLength(3);
    expect(screen.queryByText(/NZ\$/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Excel" }));
    await waitFor(() => expect(download).toHaveBeenCalledWith("agent", undefined,
      expect.any(String), expect.any(String), "xlsx", "USD"));
  } finally {
    display.code = "NZD";
  }
});

it("shows supplier earnings less deposits in the overview, supplier row and detail", async () => {
  render(<Report />);
  const generate = screen.getByRole("button", { name: "Generate report" });
  await waitFor(() => expect(generate).toBeEnabled());
  fireEvent.click(generate);
  const table = within(await screen.findByRole("table"));
  expect(table.getAllByRole("columnheader").map(cell => cell.textContent)).toEqual([
    "ID / Code", "Name & contact", "Status", "Bookings", "Completed bookings", "Total booking value",
    "Completed booking value", "Supplier net earnings", "Deposit", "Supplier net payable", "Action",
  ]);
  expect(table.getAllByRole("cell").slice(3, 10).map(cell => cell.textContent)).toEqual([
    "2", "1", "NZ$300.00", "NZ$200.00", "NZ$240.00", "NZ$20.00", "NZ$220.00",
  ]);
  expect(screen.getAllByText("NZ$220.00")).toHaveLength(2);
  fireEvent.click(table.getByRole("button", { name: "View report" }));
  await screen.findByText("Customer balance");
  expect(screen.getAllByText("NZ$220.00")).toHaveLength(3);
});

it.each(["supplier", "agent", "affiliate", "customer"])("shows the manual %s payment column, requires a reference and refreshes recorded counts", async (party) => {
  save.mockClear();
  render(<Report />);
  if (party === "customer") fireEvent.click(screen.getByRole("button", { name: /^Customer / }));
  if (party === "affiliate") fireEvent.click(screen.getByRole("button", { name: /^Affiliate / }));
  if (party === "agent") fireEvent.click(screen.getByRole("button", { name: /^Agent / }));
  const generate = screen.getByRole("button", { name: "Generate report" });
  await waitFor(() => expect(generate).toBeEnabled());
  fireEvent.click(generate);
  fireEvent.click(await screen.findByRole("button", { name: "View report" }));
  if (party === "customer") {
    const overview = within(screen.getAllByRole("table")[0]);
    expect(overview.getAllByRole("columnheader").map(el => el.textContent)).toEqual([
      "ID", "Name & contact", "Status", "Bookings", "Booking value", "Paid", "Pending", "Overdue", "Action",
    ]);
  }
  if (party === "affiliate") {
    const overview = within(screen.getAllByRole("table")[0]);
    expect(overview.getAllByRole("columnheader").map(el => el.textContent)).toEqual([
      "ID", "Name & contact", "Status", "Bookings", "Booking value", "Paid by customer",
      "Overdue", "Commission earned", "Outstanding payment", "Action",
    ]);
  }
  const select = await screen.findByLabelText("Payment status for TVAA-1102-26");
  expect(select).toBeVisible();
  expect(select).toHaveValue("pending");
  expect(within(select).getAllByRole("option").map(el => el.textContent)).toEqual(party === "agent" ? ["Pending", "Paid", "Paid Partially", "Overdue"] : party === "supplier" ? ["Pending", "Paid", "Partially Paid", "Overdue"] : ["Pending", "Paid", "Overdue"]);
  const table = within(screen.getAllByRole("table")[1]);
  expect(table.getAllByRole("columnheader").map(el => el.textContent)).toEqual(party === "agent" ? [
    "Booking", "Tour", "Travel", "Status", "Payment", "Value", "Deposit amount", "Pending amount",
    "Outstanding payment", "Tourvaa revenue", "Action",
  ] : party !== "supplier" ? [
    "Booking", "Tour & customer", "Travel", "Status", "Payment", "Value", "Paid / pending",
    ...(party === "customer" ? ["Overdue"] : ["Affiliate commission earned", "Outstanding payment"]), "Tourvaa revenue", "Action",
  ] : [
    "Booking", "Tour & customer", "Travel", "Status", "Value", "Paid / pending",
    "Supplier net earnings", "Deposit", "Supplier net payable", "Payment", "Tourvaa revenue", "Action",
  ]);
  fireEvent.change(select, { target: { value: "paid" } });
  const button = screen.getByRole("button", { name: "Save record" });
  expect(button).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Reference for TVAA-1102-26"), { target: { value: " REF-17 " } });
  fireEvent.click(button);
  await screen.findByText("REF-17");
  expect(save).toHaveBeenCalledWith(3, party, party === "agent" ? 7 : party === "affiliate" ? 9 : party === "customer" ? 4 : 1, { status: "paid", reference: "REF-17" });
  const breakdown = within(screen.getByText(`Recorded ${party} payment status`).parentElement!);
  expect(breakdown.getByText(/^paid$/i).parentElement).toHaveTextContent(/paid1/i);
});

it("filters by recorded supplier payment and sends the cumulative deposit in the settlement currency", async () => {
  render(<Report />);
  const generate = screen.getByRole("button", { name: "Generate report" });
  await waitFor(() => expect(generate).toBeEnabled());
  fireEvent.click(generate);
  fireEvent.click(await screen.findByRole("button", { name: "View report" }));
  const filter = await screen.findByDisplayValue("All payment statuses");
  fireEvent.change(filter, { target: { value: "paid" } });
  expect(screen.queryByText("TVAA-1102-26")).toBeNull();
  fireEvent.change(filter, { target: { value: "pending" } });
  fireEvent.change(await screen.findByLabelText("Deposit for TVAA-1102-26 (NZD)"), { target: { value: "10.50" } });
  fireEvent.change(screen.getByLabelText("Payment status for TVAA-1102-26"), { target: { value: "partially_paid" } });
  fireEvent.change(screen.getByLabelText("Reference for TVAA-1102-26"), { target: { value: "DEP-1" } });
  fireEvent.click(screen.getByRole("button", { name: "Save record" }));
  await waitFor(() => expect(save).toHaveBeenCalledWith(3, "supplier", 1, {
    status: "partially_paid", reference: "DEP-1", deposit: "10.50", deposit_currency: "NZD",
  }));
});

it("keeps agent booking and deposit references separate", async () => {
  render(<Report />);
  fireEvent.click(screen.getByRole("button", { name: /^Agent / }));
  const generate = screen.getByRole("button", { name: "Generate report" });
  await waitFor(() => expect(generate).toBeEnabled());
  fireEvent.click(generate);
  fireEvent.click(await screen.findByRole("button", { name: "View report" }));
  fireEvent.change(await screen.findByLabelText("Deposit for TVAA-1102-26 (NZD)"), { target: { value: "10.50" } });
  fireEvent.change(screen.getByLabelText("Payment status for TVAA-1102-26"), { target: { value: "partially_paid" } });
  fireEvent.change(screen.getByLabelText("Reference for TVAA-1102-26"), { target: { value: "DEP-1" } });
  fireEvent.change(screen.getByLabelText("Deposit reference for TVAA-1102-26"), { target: { value: "TX-02" } });
  fireEvent.click(screen.getByRole("button", { name: "Save record" }));
  await waitFor(() => expect(save).toHaveBeenCalledWith(3, "agent", 7, {
    status: "partially_paid", reference: "DEP-1", deposit_reference: "TX-02", deposit: "10.50", deposit_currency: "NZD",
  }));
});
