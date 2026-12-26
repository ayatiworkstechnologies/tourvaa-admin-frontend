"use client";

import { RecordedPaymentStatus } from "@/components/bookings/RecordedPaymentStatus";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { LuCircleAlert as AlertCircle, LuArrowLeft as ArrowLeft, LuCalendarCheck as CalendarCheck, LuCircleCheckBig as CheckCircle2, LuClock as Clock, LuCreditCard as CreditCard, LuReceiptText as FileText, LuHistory as History, LuLoaderCircle as Loader2, LuMapPinned as MapPinned, LuReceipt as Receipt, LuStar as Star, LuUsers as Users, LuX as X, LuCircleX as XCircle, LuDownload as Download } from "react-icons/lu";
import axios from "axios";
import api from "@/lib/api/client";
import { CustomerPageShell } from "@/components/customer/CustomerPage";
import BookingMessageThread from "@/components/messaging/BookingMessageThread";
import { useCurrency } from "@/hooks/useCurrency";
import { formatCurrency } from "@/lib/utils/currency";
import { CardNetworkBadges, StripeBadge, PayPalLogo } from "@/components/common/PaymentLogos";
import { publicTourUrl } from "@/lib/utils/tourUrl";
import { bookingStatusLabel, BOOKING_AWAITING_CONFIRMATION_MESSAGE, BOOKING_PAYMENT_AUTHORIZED_MESSAGE, BOOKING_PAYMENT_REQUIRED_MESSAGE } from "@/lib/constants/bookingStatus";
import Loader from "@/components/ui/Loader";
import { downloadBookingConfirmationReceipt } from "@/lib/api/services/invoiceService";

type Traveller = {
  id: number;
  full_name?: string;
  first_name?: string;
  last_name?: string;
  traveller_type: string;
  age?: number;
  is_primary_contact?: boolean;
  special_requirements?: string;
};

type StatusHistory = {
  id: number;
  old_status?: string;
  new_status: string;
  reason?: string;
  created_at?: string;
};

type PaymentReference = {
  id: number;
  payment_code?: string | null;
  transaction_id?: string | null;
  gateway_payment_id?: string | null;
  payment_status?: string | null;
  authorized_amount?: string | number | null;
  captured_amount?: string | number | null;
};

type Booking = {
  report_records?: import("@/lib/api/services/bookingService").RecordedPayments;
  id: number;
  has_review?: boolean;
  booking_code: string;
  tour_name?: string;
  tour_slug?: string | null;
  tour_country_name?: string | null;
  tour_date?: string;
  country?: string;
  supplier_id?: number | null;
  booking_status: string;
  cancellation_source?: string | null;
  payment_status?: string;
  payment_type?: "partial" | "full";
  final_amount?: string | number;
  amount_paid?: string | number;
  amount_pending?: string | number;
  balance_due_date?: string | null;
  deposit_config?: {
    deposit_type: "fixed" | "percentage";
    deposit_percentage?: number | null;
    booking_deposit?: string | null;
    deposit_cutoff_days?: number | null;
    balance_payment_deadline_days?: number | null;
    still_available: boolean;
  } | null;
  currency?: string;
  no_of_adults?: number;
  no_of_children?: number;
  no_of_infants?: number;
  total_travellers?: number;
  notes?: string;
  customer_notes?: string;
  created_at?: string;
  travellers?: Traveller[];
  status_history?: StatusHistory[];
  payments?: PaymentReference[];
  cancellation_eligibility?: {
    is_free_cancellation_eligible: boolean;
    refund_percentage: string;
  };
};

function StatusIcon({ status }: { status: string }) {
  const v = (status || "").toLowerCase();
  if (["confirmed", "completed", "paid"].includes(v)) return <CheckCircle2 size={14} className="text-emerald-600" />;
  if (["cancelled", "declined", "failed"].includes(v)) return <XCircle size={14} className="text-red-500" />;
  return <Clock size={14} className="text-amber-500" />;
}

function customerBookingStatus(status?: string, cancellationSource?: string | null): string {
  return bookingStatusLabel(status, "customer", cancellationSource);
}

function bookingDate(value?: string) {
  if (!value) return "Date to be confirmed";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

function dueDateLabel(value?: string | null) {
  if (!value) return null;
  // API dates are ISO dates. Split them rather than constructing a Date with
  // a date-only value, which can shift the visible day in some time zones.
  const isoDate = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (isoDate) return `${isoDate[2]}/${isoDate[3]}/${isoDate[1]}`;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : `${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}/${date.getFullYear()}`;
}

function Field({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <p className="mt-1 text-xs font-semibold text-slate-800">{value || "-"}</p>
    </div>
  );
}

function Panel({
  title,
  icon: Icon,
  iconColor = "text-[#0B1527]",
  iconBg = "bg-slate-100",
  children,
}: {
  title: string;
  icon?: React.ComponentType<{ size?: number; className?: string }>;
  iconColor?: string;
  iconBg?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_4px_25px_rgba(0,0,0,0.02)] transition hover:-translate-y-0.5 hover:shadow-md sm:p-6">
      <div className="mb-4 flex items-center gap-2.5">
        {Icon && (
          <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
            <Icon size={15} className={iconColor} />
          </div>
        )}
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B1527]">{title}</h3>
      </div>
      {children}
    </div>
  );
}

type GatewayStatus = { stripe: boolean; paypal: boolean } | null;

function PayNowModal({
  bookingId,
  amount,
  totalAmount,
  amountPaid,
  preferredPaymentType,
  currency,
  depositConfig,
  allowPartialPayment,
  onClose,
}: {
  bookingId: number;
  amount: number;
  totalAmount: number;
  amountPaid: number;
  preferredPaymentType?: "partial" | "full";
  currency: string;
  depositConfig?: Booking["deposit_config"];
  /** A booking created as full-payment must never be re-offered as a deposit. */
  allowPartialPayment: boolean;
  onClose: () => void;
}) {
  // Deposit terms are saved when the booking is created. Do not apply a
  // current tour setting retroactively to an older full-payment booking.
  // Once any payment is made, this modal can only collect the full balance.
  const depositDue = (() => {
    if (!allowPartialPayment || amountPaid > 0 || !depositConfig?.still_available) return 0;
    const raw = depositConfig.deposit_type === "percentage"
      ? depositConfig.deposit_percentage ? totalAmount * (depositConfig.deposit_percentage / 100) : 0
      : Number(depositConfig.booking_deposit || 0);
    return Math.min(amount, Math.max(0, Math.round(raw * 100) / 100));
  })();
  const partialAvailable = depositDue > 0 && depositDue < amount;
  const [loading, setLoading] = useState<"stripe" | "paypal" | null>(null);
  const [err, setErr] = useState("");
  const [gw, setGw] = useState<GatewayStatus>(null);
  const [gwLoading, setGwLoading] = useState(true);
  const retriedAfterPendingRelease = useRef(false);
  const [paymentType, setPaymentType] = useState<"partial" | "full">(
    preferredPaymentType === "partial" && partialAvailable ? "partial" : "full",
  );
  const paymentAmount = paymentType === "partial" ? depositDue : amount;
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    api.get("/payments/gateways/status")
      .then(r => setGw(r.data?.data ?? { stripe: false, paypal: false }))
      .catch(() => setGw({ stripe: false, paypal: false }))
      .finally(() => setGwLoading(false));
  }, []);

  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function releasePreviousCheckoutIfBlocking(error: unknown) {
    const message = axios.isAxiosError(error)
      ? String(error.response?.data?.detail || error.response?.data?.message || "").toLowerCase()
      : "";
    // A gateway payment row is created before the browser leaves Tourvaa. If
    // that redirect was abandoned, its pending amount reserves the balance.
    // A fresh, explicit payment click may safely replace that unfinished
    // gateway attempt; never repeat this recovery automatically.
    if (retriedAfterPendingRelease.current || !message.includes("no outstanding balance") || amount <= 0) return false;
    retriedAfterPendingRelease.current = true;
    setErr("An earlier checkout was not completed. Preparing a new secure checkout…");
    try {
      await api.post("/payments/abandon-pending", { booking_id: bookingId });
      return true;
    } catch {
      retriedAfterPendingRelease.current = false;
      return false;
    }
  }

  async function payWithStripe() {
    setLoading("stripe"); setErr("");
    try {
      const origin = window.location.origin;
      const res = await api.post("/payments/stripe/create-session", {
        booking_id: bookingId, amount: paymentAmount, currency: currency || "USD",
        payment_type: paymentType,
        success_url: `${origin}/customer/payments/success?booking_id=${bookingId}&provider=stripe&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/customer/payments/failed?booking_id=${bookingId}&provider=stripe`,
      });
      const { checkout_url, payment_id } = res.data?.data ?? {};
      if (!checkout_url) throw new Error("No checkout URL returned");
      if (payment_id) sessionStorage.setItem(`stripe_pid_${bookingId}`, String(payment_id));
      window.location.href = checkout_url;
    } catch (e: unknown) {
      if (await releasePreviousCheckoutIfBlocking(e)) {
        await payWithStripe();
        return;
      }
      setErr(axios.isAxiosError(e) ? (e.response?.data?.detail || e.response?.data?.message || "Could not start Stripe payment.") : "Could not start Stripe payment.");
      setLoading(null);
    }
  }

  async function payWithPayPal() {
    setLoading("paypal"); setErr("");
    try {
      const origin = window.location.origin;
      const res = await api.post("/payments/paypal/create-order", {
        booking_id: bookingId, amount: paymentAmount, currency: currency || "USD",
        payment_type: paymentType,
        return_url: `${origin}/customer/payments/success?booking_id=${bookingId}&provider=paypal`,
        cancel_url: `${origin}/customer/payments/failed?booking_id=${bookingId}&provider=paypal`,
      });
      const { approve_url, payment_id } = res.data?.data ?? {};
      if (!approve_url) throw new Error("No PayPal approval URL returned");
      sessionStorage.setItem(`paypal_pid_${bookingId}`, String(payment_id));
      window.location.href = approve_url;
    } catch (e: unknown) {
      if (await releasePreviousCheckoutIfBlocking(e)) {
        await payWithPayPal();
        return;
      }
      setErr(axios.isAxiosError(e) ? (e.response?.data?.detail || e.response?.data?.message || "Could not start PayPal payment.") : "Could not start PayPal payment.");
      setLoading(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Choose your payment">
      <div className="w-full max-w-md rounded-3xl border border-dash-border bg-white p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-black text-dash-text">Choose your payment</h3>
            <p className="text-sm text-dash-muted">
              Booking balance: <strong className="text-dash-text">{formatCurrency(amount, currency)}</strong>
            </p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} disabled={!!loading} aria-label="Close payment modal"
            className="rounded-xl p-1.5 text-dash-muted hover:bg-dash-bg hover:text-dash-text">
            <X size={18} />
          </button>
        </div>

        {err && (
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-600">
            <AlertCircle size={15} className="mt-0.5 shrink-0" />
            {err}
          </div>
        )}

        {partialAvailable && (
          <div className="mb-5 grid grid-cols-2 gap-3" role="radiogroup" aria-label="Payment amount">
            {([
              {
                value: "partial" as const,
                label: depositConfig?.deposit_type === "percentage" && depositConfig.deposit_percentage
                  ? `Pay ${depositConfig.deposit_percentage}% deposit`
                  : "Pay deposit",
                amount: depositDue,
                note: "Balance later",
              },
              { value: "full" as const, label: "Pay in full", amount, note: "No balance" },
            ]).map((option) => {
              const selected = paymentType === option.value;
              return (
                <button key={option.value} type="button" role="radio" aria-checked={selected} onClick={() => setPaymentType(option.value)} disabled={!!loading}
                  className={`rounded-2xl border-2 p-3 text-left transition disabled:opacity-60 ${selected ? "border-emerald-600 bg-emerald-50" : "border-slate-200 bg-white hover:border-emerald-200"}`}>
                  <span className="block text-xs font-black text-dash-text">{option.label}</span>
                  <span className="mt-1 block text-lg font-black text-emerald-700">{formatCurrency(option.amount, currency)}</span>
                  <span className="mt-0.5 block text-[11px] text-dash-subtle">{option.note}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="mb-4 flex items-center justify-between rounded-2xl bg-slate-950 px-4 py-3 text-white">
          <span className="text-xs font-bold">Pay securely now</span>
          <span className="text-lg font-black">{formatCurrency(paymentAmount, currency)}</span>
        </div>

        {gwLoading ? (
          <Loader label="Loading secure payment options..." compact />
        ) : (
        <div className="space-y-3">
          {/* Stripe */}
          <button type="button" onClick={payWithStripe} disabled={!!loading || !gw?.stripe}
            title={!gw?.stripe ? "Stripe is not configured" : undefined}
            className="flex w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-[#635BFF] bg-[#635BFF] px-5 py-3.5 text-sm font-bold text-white hover:bg-[#4f49cc] disabled:cursor-not-allowed disabled:opacity-40 transition-colors shadow-sm">
            {loading === "stripe" ? <Loader2 size={18} className="animate-spin" /> : <CreditCard size={18} />}
            <span>Pay {formatCurrency(paymentAmount, currency)} with</span>
            <StripeBadge className="bg-white/15 ring-1 ring-white/30" />
            <CardNetworkBadges className="hidden sm:inline-flex" />
            {!gw?.stripe && <span className="ml-auto text-[10px] font-bold opacity-70">Not configured</span>}
          </button>

          {/* PayPal */}
          <button type="button" onClick={payWithPayPal} disabled={!!loading || !gw?.paypal}
            title={!gw?.paypal ? "PayPal is not configured" : undefined}
            className="flex w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-[#003087] bg-[#0070BA] px-5 py-3.5 text-sm font-bold text-white hover:bg-[#003087] disabled:cursor-not-allowed disabled:opacity-40 transition-colors shadow-sm">
            {loading === "paypal" ? <Loader2 size={18} className="animate-spin" /> : null}
            <span>Pay {formatCurrency(paymentAmount, currency)} with</span>
            <span className="inline-flex items-center rounded-md bg-white px-2 py-0.5 shadow-2xs">
              <PayPalLogo className="h-3.5 w-auto" />
            </span>
            {!gw?.paypal && <span className="ml-auto text-[10px] font-bold opacity-70">Not configured</span>}
          </button>

        </div>
        )}

        <p className="mt-4 text-center text-xs text-dash-subtle">
          Payment is secured and your booking request will be reviewed for confirmation.
        </p>
      </div>
    </div>
  );
}

// Main Page
export default function CustomerBookingDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { format } = useCurrency();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [showCancel, setShowCancel] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [cancelSuccess, setCancelSuccess] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [paymentBanner, setPaymentBanner] = useState<{ type: "success" | "error" | "info"; msg: string } | null>(null);
  const [capturingPayPal, setCapturingPayPal] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [reviewError, setReviewError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get(`/customer/bookings/${params.id}`);
      setBooking(res.data?.data ?? res.data);
    } catch {
      setError("Could not load booking details. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      setPaymentBanner({
        type: "info",
        msg: BOOKING_PAYMENT_REQUIRED_MESSAGE,
      });
    }
    if (searchParams.get("pay") === "1") setShowPayModal(true);
  }, [searchParams]);

  // Handle Stripe / PayPal return from redirect
  useEffect(() => {
    const payment = searchParams.get("payment");
    const token = searchParams.get("token"); // PayPal order ID on return

    if (payment === "success") {
      const sessionId = searchParams.get("session_id");
      setPaymentBanner({ type: "info", msg: "Authorizing payment hold..." });
      api.post("/payments/stripe/confirm-return", {
        booking_id: Number(params.id),
        session_id: sessionId || undefined,
      })
        .then(() => {
          setPaymentBanner({ type: "success", msg: BOOKING_PAYMENT_AUTHORIZED_MESSAGE });
          void load();
        })
        .catch(() => {
          setPaymentBanner({ type: "error", msg: "Payment succeeded, but booking update is still pending. Please refresh or contact support." });
          void load();
        });
    } else if (payment === "cancelled") {
      setPaymentBanner({ type: "info", msg: `Payment Required: ${BOOKING_PAYMENT_REQUIRED_MESSAGE}` });
      const stripeKey = `stripe_pid_${params.id}`;
      const paypalKey = `paypal_pid_${params.id}`;
      const paymentId = sessionStorage.getItem(stripeKey) || sessionStorage.getItem(paypalKey);
      void api.post("/payments/abandon-pending", {
        booking_id: Number(params.id),
        payment_id: paymentId ? Number(paymentId) : undefined,
      }).finally(() => {
        sessionStorage.removeItem(stripeKey);
        sessionStorage.removeItem(paypalKey);
      });
    } else if (payment === "paypal_approved" && token) {
      // Authorize the PayPal order; supplier acceptance captures the hold.
      const pidKey = `paypal_pid_${params.id}`;
      const savedPid = sessionStorage.getItem(pidKey);
      if (savedPid) {
        setCapturingPayPal(true);
        api.post("/payments/paypal/capture", { order_id: token, payment_id: parseInt(savedPid) })
          .then(() => {
            sessionStorage.removeItem(pidKey);
            setPaymentBanner({ type: "success", msg: BOOKING_PAYMENT_AUTHORIZED_MESSAGE });
            void load();
          })
          .catch(() => {
            setPaymentBanner({ type: "error", msg: "PayPal authorization failed. Please contact support." });
          })
          .finally(() => setCapturingPayPal(false));
      } else {
        setPaymentBanner({ type: "info", msg: "PayPal approved - processing payment..." });
      }
    }
    // Only run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCancel(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelReason.trim()) return;
    setCancelling(true);
    try {
      await api.post(`/customer/bookings/${params.id}/cancel`, { reason: cancelReason });
      setCancelSuccess(true);
      setShowCancel(false);
      await load();
    } catch {
      setError("Your cancellation request could not be submitted. Please try again or contact Tourvaa Support.");
    } finally {
      setCancelling(false);
    }
  }

  async function handleRemoveUnpaidBooking() {
    if (!window.confirm("Remove this unpaid booking from My Bookings?")) return;
    setRemoving(true);
    setError("");
    try {
      await api.post(`/customer/bookings/${params.id}/remove-unpaid`);
      router.replace("/customer/bookings?removed=1");
    } catch (exception) {
      setError(
        axios.isAxiosError(exception)
          ? exception.response?.data?.detail || "Could not remove this unpaid booking."
          : "Could not remove this unpaid booking.",
      );
      setRemoving(false);
    }
  }

  const amountPaid = Number(booking?.amount_paid ?? 0);
  const authorizedAmount = (booking?.payments ?? []).reduce((total, payment) => (
    (payment.payment_status || "").toLowerCase() === "authorized"
      ? total + Math.max(0, Number(payment.authorized_amount ?? 0) - Number(payment.captured_amount ?? 0))
      : total
  ), 0);
  const isUnpaidBooking = Boolean(
    booking &&
      booking.booking_status === "pending_payment" &&
      ["unpaid", "pending"].includes((booking.payment_status || "").toLowerCase()) &&
      amountPaid <= 0,
  );
  const isBookingRequestReceived = Boolean(
    booking &&
      !isUnpaidBooking &&
      ["pending_supplier_assignment", "payment_authorized", "pending_supplier_acceptance", "supplier_accepted", "supplier_reassignment_required"].includes(booking.booking_status),
  );
  const canCancel = booking && amountPaid > 0 && !["cancelled", "completed", "refunded", "declined", "cancellation_requested"].includes(booking.booking_status);
  const freeCancellationEligible = booking?.cancellation_eligibility?.is_free_cancellation_eligible === true;
  const pendingAmount = Number(booking?.amount_pending ?? 0);
  // Gateway-authorized money is not captured/paid yet, but it already covers
  // the corresponding balance. Never invite a customer to authorize the same
  // amount twice while Tourvaa awaits supplier/admin confirmation.
  const payableAmount = Math.max(0, pendingAmount - authorizedAmount);
  const paymentCoveredByAuthorization = pendingAmount > 0 && payableAmount <= 0 && authorizedAmount > 0;
  const canPay = booking && payableAmount > 0 && !["cancelled", "declined", "completed", "cancellation_requested", "postponed"].includes(booking.booking_status);
  const canReview = booking && booking.booking_status === "completed" && !booking.has_review && !reviewSubmitted;
  const canDownloadConfirmationReceipt = Boolean(
    booking && ["confirmed", "ready_to_travel", "upcoming", "ongoing", "completed"].includes(booking.booking_status),
  );
  const balanceDueDate = dueDateLabel(booking?.balance_due_date);
  const balanceDeadlineDays = booking?.deposit_config?.balance_payment_deadline_days;
  const nextStep = canPay
    ? balanceDueDate
      ? `Please remember to pay by the due date of ${balanceDueDate}${balanceDeadlineDays ? ` (the due date being ${balanceDeadlineDays} days prior to the tour date)` : ""}.`
      : `Please remember to pay the outstanding balance of ${format(payableAmount, booking?.currency)} by its due date.`
    : paymentCoveredByAuthorization
      ? BOOKING_PAYMENT_AUTHORIZED_MESSAGE
    : isBookingRequestReceived
      ? "Your payment is recorded. Tourvaa will send the next booking update here and by email."
      : booking?.booking_status === "confirmed"
        ? "Your trip is confirmed. Keep your booking code handy when you contact Tourvaa."
        : "Review your trip details and check this page for the latest update.";
  const tourHref = booking?.tour_slug
    ? publicTourUrl({
        country_name: booking.tour_country_name || booking.country,
        title: booking.tour_name || "Tour",
        slug: booking.tour_slug,
      })
    : null;

  useEffect(() => {
    if (searchParams.get("action") === "pay" && canPay) setShowPayModal(true);
  }, [canPay, searchParams]);

  async function handleReviewSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!booking) return;
    setReviewSubmitting(true);
    setReviewError("");
    try {
      await api.post("/customer/reviews", { booking_id: booking.id, rating: reviewRating, review_text: reviewText.trim() || undefined });
      setReviewSubmitted(true);
      setShowReview(false);
    } catch (exception) {
      setReviewError(axios.isAxiosError(exception) ? exception.response?.data?.detail || "Could not submit your review." : "Could not submit your review.");
    } finally {
      setReviewSubmitting(false);
    }
  }

  return (
    <CustomerPageShell>
      <button type="button" onClick={() => router.push("/customer/bookings")}
        className="mb-4 flex items-center gap-1.5 rounded-xl border border-[#D5E1EF] bg-white px-3 py-2 text-sm font-bold text-[#315174] hover:border-blue-300 hover:text-[#0865D9] transition-all">
        <ArrowLeft size={16} /> Back to bookings
      </button>

      {/* Payment status banner */}
      {paymentBanner && (
        <div className={`mb-4 flex items-start gap-2 rounded-xl border px-4 py-3 text-sm font-semibold ${
          paymentBanner.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-700" :
          paymentBanner.type === "error" ? "border-red-200 bg-red-50 text-red-600" :
          "border-blue-200 bg-blue-50 text-blue-700"
        }`}>
          {paymentBanner.type === "success" ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> :
           paymentBanner.type === "error" ? <AlertCircle size={16} className="mt-0.5 shrink-0" /> :
           <Clock size={16} className="mt-0.5 shrink-0" />}
          {paymentBanner.msg}
          <button type="button" onClick={() => setPaymentBanner(null)} className="ml-auto shrink-0" aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}

      {capturingPayPal && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
          <Loader2 size={16} className="animate-spin" /> Capturing PayPal payment...
        </div>
      )}

      {loading && (
        <div className="animate-pulse space-y-4" aria-label="Loading your booking">
          <div className="h-44 rounded-2xl border border-slate-100 bg-slate-100" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="h-52 rounded-2xl bg-slate-100" />
            <div className="h-52 rounded-2xl bg-slate-100" />
            <div className="h-52 rounded-2xl bg-slate-100" />
          </div>
        </div>
      )}

      {!loading && error && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle size={16} /> {error}
          <button type="button" onClick={() => void load()} className="ml-auto rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-bold text-red-700 transition hover:bg-red-100">
            Try again
          </button>
        </div>
      )}

      {cancelSuccess && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
          <CheckCircle2 size={16} />
          Your cancellation request has been submitted successfully. Tourvaa will review the request and notify you of the outcome.
        </div>
      )}

      {!loading && booking && (
        <>
          <RecordedPaymentStatus records={booking.report_records} />
          {/* Booking header */}
          <div className="relative mb-5 overflow-hidden rounded-2xl border border-blue-100 bg-[linear-gradient(135deg,#ffffff_0%,#f4f8ff_58%,#eaf3ff_100%)] p-5 shadow-[0_12px_32px_rgba(28,78,143,0.08)] sm:p-6 md:mb-6 md:p-7">
            <div className="absolute -right-16 -top-20 h-52 w-52 rounded-full bg-blue-200/30 blur-3xl" aria-hidden="true" />
            <div className="relative z-10 grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-end">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  BOOKING CODE: <span className="font-mono text-[#1B64F2]">#{booking.booking_code.replace(/^#/, "")}</span>
                </p>
                <h2 className="mt-1 text-2xl font-black leading-tight tracking-tight text-[#0B1527] md:text-3xl">
                  {tourHref ? (
                    <Link href={tourHref} className="transition hover:text-blue-600 hover:underline">
                      {booking.tour_name || "Tour Booking"}
                    </Link>
                  ) : booking.tour_name || "Tour Booking"}
                </h2>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-700">
                    <StatusIcon status={booking.booking_status} />
                    {isUnpaidBooking
                      ? "Payment Required"
                      : customerBookingStatus(booking.booking_status, booking.cancellation_source)}
                  </span>
                </div>
                <div className="mt-5 grid max-w-2xl gap-3 border-t border-blue-100 pt-4 sm:grid-cols-2">
                  <div className="flex items-center gap-2 text-sm text-slate-700">
                    <CalendarCheck size={16} className="shrink-0 text-[#1B64F2]" />
                    <span><span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Travel date</span>{bookingDate(booking.tour_date)}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-slate-700">
                    <Users size={16} className="shrink-0 text-[#1B64F2]" />
                    <span><span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Travellers</span>{booking.total_travellers ?? 0} traveller{booking.total_travellers === 1 ? "" : "s"}</span>
                  </div>
                </div>
              </div>
              <div className="rounded-xl border border-blue-100 bg-white/90 p-4 shadow-sm backdrop-blur-sm">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">What happens next</p>
                <p className="mt-2 text-sm leading-6 text-slate-700">{nextStep}</p>
                <div className="mt-4 grid w-full gap-2 sm:flex sm:flex-wrap sm:items-center">
                {canPay && (
                  <button
                    type="button"
                    onClick={() => setShowPayModal(true)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B1527] px-4 py-3 text-xs font-bold text-white shadow-xs transition hover:bg-[#15233C] sm:w-auto sm:py-2.5"
                  >
                    <CreditCard size={15} />
                    Pay Now ({format(payableAmount, booking.currency)})
                  </button>
                )}
                {isUnpaidBooking && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveUnpaidBooking()}
                    disabled={removing}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-3 text-xs font-bold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:py-2.5"
                  >
                    {removing ? <Loader2 size={15} className="animate-spin" /> : <XCircle size={15} />}
                    Remove from Bookings
                  </button>
                )}
                {canCancel && !showCancel && (
                  <button
                    type="button"
                    onClick={() => freeCancellationEligible && setShowCancelConfirm(true)}
                    disabled={!freeCancellationEligible}
                    title={!freeCancellationEligible ? "The free cancellation period has ended. Contact Tourvaa for assistance." : undefined}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-3 text-xs font-bold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 sm:w-auto sm:py-2.5"
                  >
                    <XCircle size={15} /> Request Cancellation
                  </button>
                )}
                {canReview && !showReview && (
                  <button
                    type="button"
                    onClick={() => setShowReview(true)}
                    className="flex items-center gap-2 rounded-xl border border-amber-200 bg-white px-4 py-2.5 text-xs font-bold text-amber-700 hover:bg-amber-50 transition"
                  >
                    <Star size={15} /> Submit Review
                  </button>
                )}
                </div>
              </div>
            </div>
          </div>

          {reviewSubmitted && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
              <CheckCircle2 size={16} />
              Thanks for your review - it will appear on the tour page once approved.
            </div>
          )}

          {/* Review form */}
          {showReview && (
            <form onSubmit={handleReviewSubmit} className="mb-6 rounded-2xl border border-amber-100 bg-amber-50 p-5">
              <p className="mb-3 font-bold text-amber-800">Rate your trip</p>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button key={value} type="button" onClick={() => setReviewRating(value)} aria-label={`${value} star${value === 1 ? "" : "s"}`}>
                    <Star size={26} className={value <= reviewRating ? "fill-amber-400 text-amber-400" : "text-slate-300"} />
                  </button>
                ))}
              </div>
              <textarea value={reviewText} onChange={(e) => setReviewText(e.target.value)}
                placeholder="Tell other travellers about your experience (optional)..."
                rows={3} className="mt-3 w-full resize-none rounded-xl border border-amber-200 bg-white px-3 py-2 text-sm outline-none focus:border-amber-400" />
              {reviewError && <p className="mt-2 text-xs font-semibold text-red-600">{reviewError}</p>}
              <div className="mt-3 flex gap-3">
                <button type="submit" disabled={reviewSubmitting}
                  className="flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-60">
                  {reviewSubmitting ? <Loader2 className="animate-spin" size={14} /> : null}
                  Submit Review
                </button>
                <button type="button" onClick={() => setShowReview(false)}
                  className="rounded-xl border border-dash-border bg-white px-4 py-2 text-sm font-bold text-dash-body hover:bg-[#F3F8FC]">
                  Cancel
                </button>
              </div>
            </form>
          )}

          {isBookingRequestReceived && (
            <div className="mb-5 flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-4 text-blue-900 sm:px-5 md:mb-6">
              <Clock size={18} className="mt-0.5 shrink-0" />
              <div>
                <p className="font-bold">
                  {paymentCoveredByAuthorization
                    // This is payment progress, not a booking status. The
                    // booking-status badge above remains "Booking Request
                    // Received" until a valid lifecycle transition occurs.
                    ? "Payment Authorized - Awaiting Tourvaa Confirmation"
                    : "Booking Request Received"}
                </p>
                <p className="mt-1 text-sm leading-6">
                  {paymentCoveredByAuthorization
                    ? BOOKING_PAYMENT_AUTHORIZED_MESSAGE
                    : BOOKING_AWAITING_CONFIRMATION_MESSAGE}
                </p>
              </div>
            </div>
          )}

          {canCancel && !freeCancellationEligible && (
            <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              The free cancellation period has finished. Please contact Tourvaa Support for cancellation assistance or a travel-date change.
            </div>
          )}

          {showCancelConfirm && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-labelledby="cancel-confirm-title">
              <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
                <h3 id="cancel-confirm-title" className="text-lg font-black text-slate-900">Confirm cancellation request</h3>
                <p className="mt-3 text-sm leading-6 text-slate-600">In accordance with the cancellation policy for this tour, you are eligible for a full refund, less any applicable transaction fees. Do you want to continue with the cancellation?</p>
                <p className="mt-3 text-xs font-medium text-slate-500">For a travel-date change, please contact Tourvaa Support.</p>
                <div className="mt-6 flex justify-end gap-3">
                  <button type="button" onClick={() => setShowCancelConfirm(false)} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">No</button>
                  <button type="button" onClick={() => { setShowCancelConfirm(false); setShowCancel(true); }} className="rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700">Yes, continue</button>
                </div>
              </div>
            </div>
          )}

          {/* Cancel form */}
          {showCancel && (
            <form onSubmit={handleCancel} className="mb-6 rounded-2xl border border-red-100 bg-red-50 p-5">
              <p className="mb-3 font-bold text-red-700">Request Cancellation</p>
              <textarea required value={cancelReason} onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Please explain why you want to cancel this booking..."
                rows={3} className="w-full resize-none rounded-xl border border-red-200 bg-white px-3 py-2 text-sm outline-none focus:border-red-400" />
              <div className="mt-3 flex gap-3">
                <button type="submit" disabled={cancelling}
                  className="flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60">
                  {cancelling ? <Loader2 className="animate-spin" size={14} /> : null}
                  Submit Request
                </button>
                <button type="button" onClick={() => { setShowCancel(false); setCancelReason(""); }}
                  className="rounded-xl border border-dash-border bg-white px-4 py-2 text-sm font-bold text-dash-body hover:bg-[#F3F8FC]">
                  Cancel
                </button>
              </div>
            </form>
          )}

          {/* Detail panels */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
            <Panel title="Tour Info" icon={MapPinned}>
              <div className="space-y-3">
                <Field label="Tour" value={tourHref ? (
                  <Link href={tourHref} className="flex items-center gap-1 text-blue-700 transition hover:underline">
                    <MapPinned size={14} className="text-dash-brand" />{booking.tour_name}
                  </Link>
                ) : <span className="flex items-center gap-1"><MapPinned size={14} className="text-dash-brand" />{booking.tour_name}</span>} />
                <Field label="Travel Date" value={<span className="flex items-center gap-1"><CalendarCheck size={14} className="text-dash-brand" />{booking.tour_date || "-"}</span>} />
                <Field label="Country" value={booking.country} />
                <a href={`/api/customer/bookings/${booking.id}/itinerary`} className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-dash-brand px-3 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-dash-brand-hover active:scale-[0.98]">
                  <FileText size={13} /> Download Itinerary
                </a>
                {canDownloadConfirmationReceipt && (
                  <button type="button" onClick={() => void downloadBookingConfirmationReceipt(booking.id).catch(() => setError("The booking confirmation receipt could not be downloaded."))} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-dash-border px-3 py-2 text-xs font-bold text-dash-body hover:bg-[#F3F8FC]">
                    <Download size={13} /> Download Confirmation Receipt
                  </button>
                )}
              </div>
            </Panel>

            <Panel title="Travellers" icon={Users}>
              <div className="space-y-3">
                <Field label="Adults" value={booking.no_of_adults ?? "-"} />
                <Field label="Children" value={booking.no_of_children ?? 0} />
                <Field label="Infants" value={booking.no_of_infants ?? 0} />
                <Field label="Total" value={<span className="flex items-center gap-1"><Users size={14} className="text-dash-brand" />{booking.total_travellers ?? "-"}</span>} />
              </div>
            </Panel>

            <Panel title="Payment" icon={Receipt} iconColor="text-emerald-600" iconBg="bg-emerald-50">
              <div className="space-y-3">
                <Field label="Total Amount" value={format(booking.final_amount, booking.currency)} />
                <Field label="Amount Paid" value={<span className="text-emerald-700">{format(booking.amount_paid, booking.currency)}</span>} />
                <Field label="Amount Pending" value={
                  <span className={pendingAmount > 0 ? "text-red-600 font-bold" : "text-emerald-700"}>
                    {format(booking.amount_pending, booking.currency)}
                  </span>
                } />
                {authorizedAmount > 0 && (
                  <Field label="Payment Authorized" value={<span className="font-bold text-blue-700">{format(authorizedAmount, booking.currency)} held securely</span>} />
                )}
                {pendingAmount > 0 && booking.balance_due_date && (
                  <Field label="Balance Due By" value={
                    <span className="text-amber-600">{new Date(booking.balance_due_date).toLocaleDateString()}</span>
                  } />
                )}
                <Field label="Payment Status" value={booking.payment_status?.replaceAll("_", " ")} />
                {(booking.payments?.length ?? 0) > 0 && (
                  <div className="space-y-3 border-t border-slate-100 pt-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Payment references</p>
                    {booking.payments!.map((payment) => (
                      <div key={payment.id} className="rounded-lg bg-slate-50 p-3">
                        <Field label="Payment ID" value={payment.payment_code || String(payment.id)} />
                        <div className="mt-2">
                          <Field label="Transaction ID" value={payment.transaction_id || payment.gateway_payment_id || "-"} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {canPay && (
                  <button type="button" onClick={() => setShowPayModal(true)}
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition-colors">
                    <CreditCard size={13} /> Pay Now
                  </button>
                )}
              </div>
            </Panel>
          </div>

          {/* Message Tourvaa support about this booking (the thread is
              still delivered to the assigned supplier operationally, but is
              never presented to the customer as coming from/going to the
              supplier by name) */}
          {booking.supplier_id && (
            <div id="booking-messages" className="mt-4 scroll-mt-28">
              <BookingMessageThread bookingId={booking.id} />
            </div>
          )}

          {/* Traveller list */}
          {booking.travellers && booking.travellers.length > 0 && (
            <div className="mt-4">
              <Panel title="Traveller Details" icon={Users}>
                <div className="space-y-3">
                  {booking.travellers.map((t) => (
                    <div key={t.id} className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-dash-border px-4 py-3">
                      <div>
                        <p className="font-semibold text-dash-text">
                          {t.full_name || `${t.first_name ?? ""} ${t.last_name ?? ""}`.trim() || "-"}
                          {t.is_primary_contact && <span className="ml-2 rounded-full bg-[var(--portal-soft)] px-2 py-0.5 text-[10px] font-bold text-dash-brand">Primary</span>}
                        </p>
                        <p className="mt-0.5 text-xs text-dash-muted">{t.traveller_type}{t.age ? ` - Age ${t.age}` : ""}</p>
                      </div>
                      {t.special_requirements && <p className="text-xs text-amber-600">Note: {t.special_requirements}</p>}
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
          )}

          {/* Status history */}
          {booking.status_history && booking.status_history.length > 0 && (
            <div className="mt-4">
              <Panel title="Status History" icon={History} iconColor="text-amber-600" iconBg="bg-amber-50">
                <div className="space-y-3">
                  {booking.status_history.map((h) => (
                    <div key={h.id} className="border-l-2 border-dash-brand/30 pl-3">
                      <p className="text-sm font-bold text-dash-text">
                        {h.old_status && customerBookingStatus(h.old_status) !== customerBookingStatus(h.new_status)
                          ? `${customerBookingStatus(h.old_status)} → `
                          : ""}
                        {customerBookingStatus(h.new_status)}
                      </p>
                      {h.reason && !h.reason.toLowerCase().includes("supplier") && <p className="mt-0.5 text-xs text-dash-muted">{h.reason}</p>}
                      {h.created_at && <p className="mt-0.5 text-[10px] text-dash-subtle">{new Date(h.created_at).toLocaleString()}</p>}
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
          )}

          {(booking.customer_notes || booking.notes) && (
            <div className="mt-4">
              <Panel title="Notes" icon={FileText} iconColor="text-slate-600" iconBg="bg-slate-100">
                <p className="text-sm text-dash-muted">{booking.customer_notes || booking.notes}</p>
              </Panel>
            </div>
          )}

          <div className="mt-4 text-center">
            <Link href="/customer/bookings" className="inline-flex items-center justify-center gap-1.5 text-sm font-bold text-dash-brand hover:underline">
              <ArrowLeft size={14} /> Back to all bookings
            </Link>
          </div>
        </>
      )}

      {showPayModal && booking && (
        <PayNowModal
          bookingId={booking.id}
          amount={payableAmount}
          totalAmount={Number(booking.final_amount ?? pendingAmount)}
          amountPaid={Number(booking.amount_paid ?? 0)}
          preferredPaymentType={booking.payment_type}
          currency={booking.currency || "USD"}
          depositConfig={booking.deposit_config}
          allowPartialPayment={booking.payment_type === "partial"}
          onClose={() => setShowPayModal(false)}
        />
      )}
    </CustomerPageShell>
  );
}
