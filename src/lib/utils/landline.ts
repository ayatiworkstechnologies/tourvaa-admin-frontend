import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/max";

export const LANDLINE_ERROR = "Enter a valid landline number for the selected country or include its international calling code.";

export function normalizeLandline(value: string, country?: CountryCode): string | null | undefined {
  if (!value.trim()) return null;
  const number = parsePhoneNumberFromString(value.trim(), { defaultCountry: country, extract: false });
  const type = number?.getType();
  if (!number?.isValid() || number.ext || (type !== "FIXED_LINE" && type !== "FIXED_LINE_OR_MOBILE")) return undefined;
  return number.number;
}
