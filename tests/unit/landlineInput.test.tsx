import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import type { CountryCode } from "libphonenumber-js/min";
import { expect, it, vi } from "vitest";
import LandlineInput from "@/components/ui/LandlineInput";
import CountryPhoneInput from "@/components/ui/CountryPhoneInput";
import { normalizeLandline } from "@/lib/utils/landline";

function Contact() {
  const [value, setValue] = useState("");
  const [country, setCountry] = useState<CountryCode>();
  return <>
    <LandlineInput value={value} onChange={setValue} country={country} onCountryChange={setCountry} />
    <output>{normalizeLandline(value, country)}</output>
  </>;
}

it("accepts a New Zealand local landline without depending on the mobile country", () => {
  render(<Contact />);
  const picker = screen.getByLabelText("Landline country and calling code");
  const field = screen.getByLabelText(/Landline Number/);
  fireEvent.change(picker, { target: { value: "NZ" } });
  fireEvent.change(field, { target: { value: "92223434" } });
  expect(screen.getByRole("status")).toHaveTextContent("+6492223434");
  fireEvent.change(field, { target: { value: "+44 20 7946 0018" } });
  expect(picker).toHaveValue("GB");
  expect(screen.getByRole("status")).toHaveTextContent("+442079460018");
  fireEvent.change(field, { target: { value: "" } });
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

it("directs a fixed line to the separate field without accepting it as a mobile", () => {
  render(<CountryPhoneInput countryIso="NZ" number="92223434" hasLandlineField
    onCountryChange={vi.fn()} onNumberChange={vi.fn()} />);
  expect(screen.getByText(/This is a landline/)).toBeInTheDocument();
  expect(screen.getByRole("textbox")).toHaveAttribute("aria-invalid", "true");
});
