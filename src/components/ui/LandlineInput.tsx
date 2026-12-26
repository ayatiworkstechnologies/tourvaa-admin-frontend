"use client";

import { useId, useState } from "react";
import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/max";
import { PHONE_COUNTRIES, isoForCountryCode } from "@/lib/utils/phoneCountries";
import { LANDLINE_ERROR, normalizeLandline } from "@/lib/utils/landline";

export default function LandlineInput({ value, onChange, country, onCountryChange, error }: {
  value: string;
  onChange: (value: string) => void;
  country?: CountryCode;
  onCountryChange: (country: CountryCode) => void;
  error?: string;
}) {
  const id = useId();
  const [touched, setTouched] = useState(false);
  const international = value.trim().startsWith("+")
    ? parsePhoneNumberFromString(value.trim(), { extract: false }) : undefined;
  const selected = international?.country ?? country;
  const normalized = normalizeLandline(value, selected);
  const problem = error || (touched && normalized === undefined ? LANDLINE_ERROR : "");
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-xs font-semibold">Landline Number (Optional)</label>
      <div className="flex min-w-0 rounded-xl border border-slate-200 bg-white focus-within:ring-2 focus-within:ring-sky-200">
        <select
          aria-label="Landline country and calling code"
          className="w-2/5 min-w-0 truncate rounded-l-xl border-r border-slate-200 bg-slate-50 px-2 text-xs text-slate-800"
          value={selected ?? ""}
          onChange={(event) => {
            const iso = isoForCountryCode(event.target.value);
            if (!iso) return;
            onCountryChange(iso);
            if (international?.country && international.country !== iso) onChange(international.nationalNumber);
          }}
        >
          <option value="" disabled>Country code</option>
          {PHONE_COUNTRIES.map(({ iso, name, dialCode }) => (
            <option key={iso} value={iso}>{name} {dialCode}</option>
          ))}
        </select>
        <input
          id={id} type="tel" autoComplete="off" value={value} maxLength={60}
          placeholder={selected === "NZ" ? "09 222 3434" : "Area code and number"}
          onChange={(event) => {
            const next = event.target.value;
            const iso = next.trim().startsWith("+")
              ? parsePhoneNumberFromString(next.trim(), { extract: false })?.country : selected;
            if (iso) onCountryChange(iso);
            onChange(next);
          }}
          onBlur={() => setTouched(true)}
          aria-invalid={Boolean(problem)}
          aria-describedby={id + "-hint"}
          className="min-w-0 flex-1 rounded-r-xl px-3 py-2.5 text-sm text-slate-900"
        />
      </div>
      <p id={id + "-hint"} className={`mt-1 text-xs ${problem ? "text-rose-700" : "text-slate-500"}`}>
        {problem || (normalized ? "Landline: " + normalized : "Include the area code, or enter a full number starting with +.")}
      </p>
    </div>
  );
}
