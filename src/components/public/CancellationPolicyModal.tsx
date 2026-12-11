"use client";

import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from "react";
import { LuShieldCheck as ShieldCheck, LuX as X } from "react-icons/lu";
import { displayCancellationWindows, type CancellationRule } from "@/lib/utils/cancellationPolicy";

type Props = {
  tourName: string;
  rules: CancellationRule[];
  source?: "tour" | "global" | "none";
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onClose: () => void;
};

export default function CancellationPolicyModal({ tourName, rules, source, loading, error, onRetry, onClose }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const windows = displayCancellationWindows(rules);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => { document.body.style.overflow = previousOverflow; };
  }, []);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const controls = Array.from(dialogRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
    if (!controls.length) return;
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const handleBackdropMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) onClose();
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6" onMouseDown={handleBackdropMouseDown}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="cancellation-policy-title" aria-describedby="cancellation-policy-description" onKeyDown={handleKeyDown}
        className="flex max-h-[min(85vh,760px)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-7 sm:py-5">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-pub-primary"><ShieldCheck size={21} /></span>
            <div className="min-w-0">
              <h2 id="cancellation-policy-title" className="text-lg font-bold text-slate-950 sm:text-xl">Cancellation Policy</h2>
              <p className="mt-1 break-words text-sm font-semibold text-slate-700">{tourName}</p>
            </div>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close cancellation policy"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            <X size={20} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
          <p id="cancellation-policy-description" className="text-sm leading-6 text-slate-600">
            Your refund depends on when you cancel before the selected tour departure.
          </p>
          {loading ? (
            <p role="status" className="mt-5 text-sm text-slate-600">Loading this tour&apos;s cancellation policy…</p>
          ) : error || windows.length === 0 ? (
            <div role="alert" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <p>{error || "A refund schedule is not available for this tour. Please contact Tourvaa before paying."}</p>
              <button type="button" onClick={onRetry} className="mt-3 rounded-lg bg-pub-primary px-4 py-2 font-semibold text-white hover:bg-pub-primary-dark">Retry</button>
            </div>
          ) : (
            <>
              {source === "global" && (
                <p className="mt-4 rounded-lg bg-blue-50 px-3 py-2 text-xs font-medium text-blue-800">The platform cancellation policy applies to this tour.</p>
              )}
              <h3 className="mt-5 text-sm font-bold uppercase tracking-wide text-slate-800">Refund schedule</h3>
              <div className="mt-3 overflow-hidden rounded-xl border border-blue-100">
                {windows.map((rule, index) => (
                  <div key={`${rule.days_before_min}-${index}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-b border-blue-100 bg-blue-50/40 px-4 py-4 last:border-b-0">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        {rule.effectiveMaximum === null
                          ? `${rule.effectiveMinimum}+ days before departure`
                          : `${rule.effectiveMinimum}–${rule.effectiveMaximum} days before departure`}
                      </p>
                      {rule.description?.trim() && (
                        <p className="mt-2 whitespace-pre-line break-words text-xs leading-5 text-slate-700">{rule.description.trim()}</p>
                      )}
                    </div>
                    <span className="h-fit rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">{rule.refund_percentage}% refund</span>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-xs leading-5 text-slate-500">Any fees or deductions are shown in the rule notes above.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
