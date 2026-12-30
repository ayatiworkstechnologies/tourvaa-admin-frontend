"use client";

import { useState } from "react";
import api from "@/lib/api/client";
import type { RecordedPayments } from "@/lib/api/services/bookingService";
import { getApiErrorMessage } from "@/lib/utils/errorHandler";

export function supplierPaymentLabel(records?: RecordedPayments, settlement?: string | null) {
  const actual = (settlement || "pending").replaceAll("_", " ");
  const recorded = records?.supplier?.status;
  return recorded ? `Recorded ${recorded.replaceAll("_", " ")} · Settlement ${actual}` : actual;
}

export function RecordedPaymentStatus({ records }: { records?: RecordedPayments }) {
  if (!records || !Object.keys(records).length) return null;
  return (
    <div className="my-3 grid gap-1 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700">
      {Object.entries(records).map(([party, record]) => (
        <div key={party}>
          Recorded {party} {party === "customer" ? "payment" : "payout"} <strong className="capitalize">{record.status.replaceAll("_", " ")}</strong>
          {record.reference && <span className="ml-2 break-all text-xs">Ref. {record.reference}</span>}
        </div>
      ))}
    </div>
  );
}

export function AgentConfirmationDownload({ booking }: {
  booking: { id: number; booking_source?: string | null; booking_status: string; booking_code: string; agent_payment_method?: string | null };
}) {
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);
  if (booking.booking_source !== "agent" ||
      !["confirmed", "ready_to_travel", "upcoming", "ongoing", "completed"].includes(booking.booking_status)) return null;
  const reservation = ["credit", "pay_later", "bank_transfer"].includes(booking.agent_payment_method ?? "");
  async function download() {
    setErrorMessage("");
    setLoading(true);
    try {
      const { data, headers } = await api.get<Blob>(`/bookings/${booking.id}/agent-confirmation`, { responseType: "blob" });
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      const filename = /filename="?([\w.-]+\.pdf)"?/i.exec(headers?.["content-disposition"] ?? "")?.[1];
      link.download = filename || `booking-confirmation-${booking.booking_code || booking.id}.pdf`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setErrorMessage(getApiErrorMessage(error) || "Could not download the booking confirmation.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <div>
      <button type="button" disabled={loading} onClick={download}
      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-blue-700 disabled:opacity-60">
      {loading ? "Downloading…" : reservation ? "Reservation PDF" : "Booking confirmation PDF"}
      </button>
      {errorMessage && <p role="alert" className="text-xs text-red-700">{errorMessage}</p>}
    </div>
  );
}
