"use client";

import { useEffect, useState } from "react";
import CompanyInfoTab from "@/components/affiliate/profile/CompanyInfoTab";
import api from "@/lib/api/client";
import { useToast } from "@/hooks/useToast";

type Review = { approval_status: string; verification_submitted: boolean; commission_percentage: string };

export default function AffiliateProfilePage() {
  const [review, setReview] = useState<Review>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => {
    let active = true;
    api.get("/affiliates/me").then(({ data }) => {
      if (active) setReview(data.data);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);

  async function submit() {
    if (!review || busy) return;
    setBusy(true);
    try {
      await api.post("/affiliates/submit-verification");
      setReview({ ...review, verification_submitted: true, approval_status: "pending" });
      toast.success("Profile submitted for Tourvaa approval.");
    } catch {
      toast.error("Could not submit your profile. Refresh and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="p-6 md:p-8">
      <h1 className="text-2xl font-black text-dash-text">My Profile</h1>
      <p className="mt-1 text-sm text-dash-muted">Save your profile details before submitting them for review.</p>
      {error && <p role="alert">Unable to load your approval status. Please refresh.</p>}
      {review && <div className="my-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-purple-100 bg-purple-50 p-4 text-sm font-bold text-purple-900">
        <span>Agreed commission {review.commission_percentage != null ? review.commission_percentage + "%" : "unavailable"}</span>
        {review.approval_status === "approved" ? <span>Approved</span> :
          review.verification_submitted ? <span role="status">Pending Tourvaa Approval</span> :
          <button type="button" disabled={busy} onClick={submit} className="rounded-xl bg-purple-600 px-4 py-2 text-white disabled:opacity-50">
            {busy ? "Submitting..." : review.approval_status === "rejected" ? "Resubmit for Verification" : "Submit for Verification"}
          </button>}
      </div>}
      <div className="mt-4 w-full rounded-2xl border border-dash-border bg-white p-5 shadow-sm sm:p-6">
        <CompanyInfoTab />
      </div>
    </div>
  );
}
