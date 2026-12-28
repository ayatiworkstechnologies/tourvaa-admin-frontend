export function todayLocalDateStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

// The summary resolves the invoice and reservation schedule. Older responses
// may only carry the booking deadline or the checkout balance date.
export function agentPaymentDueDate(booking: {
  agent_payment_summary?: { payment_due_date?: string | null } | null;
  payment_due_date?: string | null;
  balance_due_date?: string | null;
  amount_pending?: number | string | null;
}) {
  if (booking.amount_pending != null && Number(booking.amount_pending) <= 0) return "-";
  for (const value of [
    booking.agent_payment_summary?.payment_due_date,
    booking.payment_due_date,
    booking.balance_due_date,
  ]) {
    // A payment deadline is a calendar day, even when serialized at midnight.
    const day = value?.trim().split("T")[0];
    if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    const date = new Date(day);
    if (!Number.isFinite(date.getTime()) || !date.toISOString().startsWith(day)) continue;
    return date.toLocaleDateString("en-GB", {
      day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
    });
  }
  return "-";
}
