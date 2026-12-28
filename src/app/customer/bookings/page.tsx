"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  LuCalendar as Calendar,
  LuChevronLeft as ChevronLeft,
  LuChevronRight as ChevronRight,
  LuSearch as Search,
  LuUser as User,
} from "react-icons/lu";
import api from "@/lib/api/client";
import { mediaUrl } from "@/lib/utils/mediaUrl";
import { useCurrency } from "@/hooks/useCurrency";
import DatePicker from "@/components/ui/DatePicker";
import { publicTourUrl } from "@/lib/utils/tourUrl";
import { BOOKING_AWAITING_CONFIRMATION_LABEL, bookingStatusLabel } from "@/lib/constants/bookingStatus";

type Booking = {
  id: number | string;
  booking_code: string;
  tour_name: string;
  booking_date: string;
  travel_dates: string;
  guests: string;
  status: "Confirmed" | "Completed" | "Upcoming" | "Cancelled" | string;
  total_amount: string | number;
  image: string;
  tour_href?: string;
  payment_due_date?: string | null;
  amount_paid?: string | number;
  amount_pending?: string | number;
  authorized_amount?: string | number;
  payment_status?: string;
  report_records?: import("@/lib/api/services/bookingService").RecordedPayments;
  currency?: string;
  rawDate?: string;
};

type ApiBooking = {
  id: number | string;
  booking_code?: string;
  tour_name?: string;
  tour_slug?: string | null;
  tour_country_name?: string | null;
  tour_date?: string;
  tour_image?: string;
  created_at?: string;
  no_of_adults?: number;
  no_of_children?: number;
  booking_status?: string;
  cancellation_source?: string | null;
  final_amount?: string | number;
  currency?: string;
  payment_due_date?: string | null;
  amount_paid?: string | number;
  amount_pending?: string | number;
  authorized_amount?: string | number;
  payment_status?: string;
  report_records?: import("@/lib/api/services/bookingService").RecordedPayments;
};

function statusBadge(status: string) {
  const s = status.toLowerCase();
  if (s.includes("awaiting tourvaa confirmation")) {
    return (
      <span className="inline-flex rounded-full bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-700">
        {BOOKING_AWAITING_CONFIRMATION_LABEL}
      </span>
    );
  }
  if (s.includes("confirm")) {
    return (
      <span className="inline-flex rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-600">
        Booking Confirmed
      </span>
    );
  }
  if (s.includes("complet")) {
    return (
      <span className="inline-flex rounded-full bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-600">
        Completed
      </span>
    );
  }
  if (s.includes("ongoing")) {
    return (
      <span className="inline-flex rounded-full bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-600">
        Ongoing
      </span>
    );
  }
  if (s.includes("cancellation requested")) {
    return (
      <span className="inline-flex rounded-full bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-700">
        Cancellation Requested
      </span>
    );
  }
  if (s.includes("cancel") || s.includes("declin")) {
    return (
      <span className="inline-flex rounded-full bg-red-50 px-3 py-1 text-[11px] font-bold text-red-500">
        {status}
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-600">
      {status}
    </span>
  );
}

function customerBookingStatus(status?: string, cancellationSource?: string | null): string {
  return bookingStatusLabel(status, "customer", cancellationSource);
}

export default function CustomerBookingsPage() {
  const { format: displayMoney, formatExact: recordedMoney } = useCurrency();
  // Booking cards are browsing surfaces, so follow the currency selected in
  // the header. The original settlement amount remains available on hover;
  // it must not be silently replaced for reconciliation purposes.
  const money = (value: string | number | undefined, currency = "USD") => {
    if (value === undefined || value === null) return "-";
    const displayed = displayMoney(value, currency);
    const recorded = recordedMoney(value, currency);
    return displayed === recorded
      ? displayed
      : <span title={`Recorded settlement amount: ${recorded}`}>{displayed}</span>;
  };
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [dateFilter, setDateFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [bookings, setBookings] = useState<Booking[]>([]);

  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);

  // Dashboard "My Bookings" quick-view links can deep-link into a specific
  // tab, e.g. /customer/bookings?tab=Upcoming - applied once on mount.
  useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (tab && ["All", "Confirmed", "Completed", "Upcoming", "Cancelled"].includes(tab)) {
      setStatusFilter(tab);
    }
  }, []);

  useEffect(() => {
    async function load() {
      try {
        const res = await api.get("/customer/bookings", { params: { limit: 50, page: 1 } });
        const items = res.data?.items ?? res.data?.data ?? [];
        {
          const mapped: Booking[] = items.map((b: ApiBooking) => {
            const dateStr = b.tour_date
              ? new Date(b.tour_date).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" })
              : "Not scheduled";
            const adults = b.no_of_adults ?? 0;
            const children = b.no_of_children || 0;
            const guestsStr = `${adults} Adult${adults > 1 ? "s" : ""}${children > 0 ? `, ${children} Child${children > 1 ? "ren" : ""}` : ""}`;

            return {
              id: b.id,
              booking_code: b.booking_code ? b.booking_code.replace(/^#/, "") : String(b.id),
              tour_name: b.tour_name || "Tour details unavailable",
              booking_date: b.created_at
                ? new Date(b.created_at).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" })
                : "Unavailable",
              travel_dates: dateStr,
              guests: guestsStr,
              status: customerBookingStatus(b.booking_status, b.cancellation_source),
              total_amount: b.final_amount ?? 0,
              image: b.tour_image ? mediaUrl(b.tour_image) : "/images/compare-nz.jpg",
              tour_href: b.tour_slug
                ? publicTourUrl({ country_name: b.tour_country_name || undefined, title: b.tour_name || "Tour", slug: b.tour_slug })
                : undefined,
              payment_due_date: b.payment_due_date ?? null,
              amount_paid: b.amount_paid,
              amount_pending: b.amount_pending,
              authorized_amount: b.authorized_amount,
              payment_status: b.payment_status,
              report_records: b.report_records,
              currency: b.currency || "USD",
              rawDate: b.tour_date || b.created_at || "",
            };
          });
          setBookings(mapped);
        }
      } catch {
        setLoadError("Could not load your bookings. Please refresh to try again.");
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      const matchesSearch =
        searchQuery.trim() === "" ||
        b.tour_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        b.booking_code.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus =
        statusFilter === "All" || b.status.toLowerCase().includes(statusFilter.toLowerCase());

      const matchesDate =
        !dateFilter ||
        Boolean(
          (b.rawDate && b.rawDate.startsWith(dateFilter)) ||
          (b.travel_dates && b.travel_dates.toLowerCase().includes(dateFilter.toLowerCase())) ||
          (b.booking_date && b.booking_date.toLowerCase().includes(dateFilter.toLowerCase()))
        );

      return matchesSearch && matchesStatus && matchesDate;
    });
  }, [bookings, searchQuery, statusFilter, dateFilter]);

  const PAGE_SIZE = 6;
  const totalPages = Math.max(1, Math.ceil(filteredBookings.length / PAGE_SIZE));

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, dateFilter]);

  const paginatedBookings = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredBookings.slice(start, start + PAGE_SIZE);
  }, [filteredBookings, currentPage, PAGE_SIZE]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-[1100px]">
        {loading && <p role="status">Loading your bookings...</p>}
        {loadError && <p role="alert" className="text-red-600">{loadError}</p>}
        {/* Page Title & Subtitle */}
        <div>
          <h1 className="text-2xl sm:text-[28px] font-black tracking-tight text-[#0B1527]">
            My Bookings
          </h1>
          <p className="mt-1 text-xs text-slate-400 font-medium">
            View and manage all your tour bookings
          </p>
        </div>

        {/* ── Search & Filter Controls Bar ── */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by tour name or booking ID..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none shadow-2xs focus:border-blue-500 focus:ring-1 focus:ring-blue-100"
            />
          </div>

          {/* Status & Date Filters */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Status Dropdown */}
            <div className="flex items-center gap-1.5">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 outline-none shadow-2xs focus:border-blue-500 focus:ring-1 focus:ring-blue-100"
              >
                <option value="All">Status: All</option>
                <option value={BOOKING_AWAITING_CONFIRMATION_LABEL}>{BOOKING_AWAITING_CONFIRMATION_LABEL}</option>
                <option value="Booking Confirmed">Booking Confirmed</option>
                <option value="Ongoing">Ongoing</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled by Customer">Cancelled by Customer</option>
                <option value="Cancelled by Tourvaa">Cancelled by Tourvaa</option>
              </select>
            </div>

            {/* Choose Dates */}
            <DatePicker
              value={dateFilter}
              onChange={setDateFilter}
              placeholder="Choose dates"
              className="w-44"
              buttonClassName="py-2 text-xs"
            />
          </div>
        </div>

        {/* ── Booking Cards Stack ── */}
        <div className="mt-6 space-y-4">
          {paginatedBookings.map((b) => (
            <div
              key={b.id}
              className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-[0_4px_25px_rgba(0,0,0,0.02)] transition hover:-translate-y-0.5 hover:shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              {/* Left: Thumbnail & Details */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                {b.tour_href ? <Link href={b.tour_href} className="h-20 w-32 sm:h-24 sm:w-36 rounded-xl overflow-hidden shrink-0 bg-slate-100" aria-label={`View ${b.tour_name}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={b.image}
                    alt={b.tour_name}
                    className="h-full w-full object-cover transition duration-300 hover:scale-105"
                  />
                </Link> : <div className="h-20 w-32 sm:h-24 sm:w-36 rounded-xl overflow-hidden shrink-0 bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={b.image} alt={b.tour_name} className="h-full w-full object-cover" />
                </div>}

                <div>
                  <h3 className="text-sm font-bold text-[#0B1527] leading-snug">
                    {b.tour_href ? <Link href={b.tour_href} className="transition hover:text-blue-600 hover:underline">{b.tour_name}</Link> : b.tour_name}
                  </h3>
                  <p className="mt-1 text-[11px] text-slate-400 font-medium">
                    Booking ID: <span className="font-bold text-slate-600">#{b.booking_code}</span>
                    <span className="mx-1.5 text-slate-300">•</span>
                    Booked on {b.booking_date}
                  </p>
                  {b.report_records?.customer && (
                    <p className="mt-1 text-xs text-slate-600">
                      Recorded payment <strong className="capitalize">{b.report_records.customer.status}</strong>
                    </p>
                  )}
                  <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                    <Calendar size={13} className="text-slate-400" />
                    {b.travel_dates}
                  </p>
                  {(b.payment_status || "").toLowerCase() === "authorized"
                    && Number(b.authorized_amount || 0) >= Number(b.amount_pending || 0)
                    && Number(b.amount_pending || 0) > 0 ? (
                    <p className="mt-1 text-[11px] font-semibold text-blue-600">
                      Payment authorized - {money(b.authorized_amount, b.currency)} held securely
                    </p>
                  ) : Number(b.amount_pending || 0) > 0 ? (
                    <p className="mt-1 text-[11px] font-semibold text-amber-600">
                      Paid {money(b.amount_paid || 0, b.currency)} • Due {money(b.amount_pending || 0, b.currency)}
                      {b.payment_due_date && ` by ${new Date(b.payment_due_date).toLocaleDateString("en-US", { day: "2-digit", month: "short", year: "numeric" })}`}
                    </p>
                  ) : Number(b.amount_paid || 0) > 0 ? (
                    <p className="mt-1 text-[11px] font-semibold text-emerald-600">Paid in full</p>
                  ) : ["refunded", "partially_refunded", "refund_pending"].includes((b.payment_status || "").toLowerCase()) ? (
                    <p className="mt-1 text-[11px] font-semibold text-slate-500">{(b.payment_status || "").replaceAll("_", " ")}</p>
                  ) : (
                    <p className="mt-1 text-[11px] font-semibold text-slate-500">No payment captured</p>
                  )}
                </div>
              </div>

              {/* Middle: Guests & Status */}
              <div className="flex sm:flex-col items-start sm:items-center justify-between sm:justify-center gap-2 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <User size={13} className="text-slate-400" />
                  <span>{b.guests}</span>
                </div>
                <div>{statusBadge(b.status)}</div>
              </div>

              {/* Right: Total & View Details */}
              <div className="flex items-center justify-between sm:flex-col sm:items-end sm:justify-center gap-2 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100 shrink-0">
                <div className="text-left sm:text-right">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                    {(b.payment_status || "").toLowerCase() === "authorized"
                      && Number(b.authorized_amount || 0) >= Number(b.amount_pending || 0)
                      && Number(b.amount_pending || 0) > 0
                      ? "PAYMENT AUTHORIZED"
                      : Number(b.amount_paid || 0) > 0
                        ? "TOTAL PAID"
                        : "BOOKING TOTAL"}
                  </p>
                  <p className="text-lg font-black text-[#0B1527] leading-tight">
                    {(b.payment_status || "").toLowerCase() === "authorized"
                      && Number(b.authorized_amount || 0) >= Number(b.amount_pending || 0)
                      && Number(b.amount_pending || 0) > 0
                      ? money(b.authorized_amount, b.currency || "USD")
                      : Number(b.amount_paid || 0) > 0
                        ? money(b.amount_paid, b.currency || "USD")
                        : money(b.total_amount, b.currency || "USD")}
                  </p>
                </div>
                <Link
                  href={`/customer/bookings/${b.id}`}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:border-slate-300"
                >
                  View Details
                </Link>
              </div>
            </div>
          ))}

          {filteredBookings.length === 0 && (
            <div className="rounded-2xl border border-slate-200/90 bg-white p-12 text-center">
              <p className="text-sm font-bold text-slate-700">No bookings match your filters</p>
              <p className="mt-1 text-xs text-slate-400">Try adjusting your search query or status filter.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("All");
                  setDateFilter("");
                }}
                className="mt-4 rounded-xl bg-[#0B1527] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#15233C]"
              >
                Reset Filters
              </button>
            </div>
          )}
        </div>

        {/* ── Pagination ── */}
        {totalPages > 1 && (
          <div className="mt-10 flex items-center justify-between">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 shadow-2xs transition hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft size={13} />
              Previous
            </button>

            <div className="flex items-center gap-1.5">
              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((page) => (
                <button
                  key={page}
                  type="button"
                  onClick={() => setCurrentPage(page)}
                  className={`flex h-8 w-8 items-center justify-center rounded-xl text-xs font-bold transition ${
                    currentPage === page
                      ? "bg-[#0B1527] text-white shadow-xs"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {page}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 shadow-2xs transition hover:bg-slate-50 disabled:opacity-40"
            >
              Next
              <ChevronRight size={13} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
