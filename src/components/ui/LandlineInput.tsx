"use client";

import { useId } from "react";

export default function LandlineInput({ value, onChange, error }: {
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-semibold">Landline Number (Optional)</label>
      <input
        id={id}
        type="tel"
        autoComplete="off"
        value={value}
        maxLength={60}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : `${id}-hint`}
        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
      />
      <p id={`${id}-hint`} className="mt-1 text-xs text-slate-500">Use the mobile country selection for a local number, or enter an international number starting with +.</p>
      {error && <p id={`${id}-error`} className="mt-1 text-xs text-rose-700">{error}</p>}
    </div>
  );
}
