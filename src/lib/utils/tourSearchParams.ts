type SearchParamsReader = { get: (key: string) => string | null };

export function validDepartureMonth(value: string | null): string {
  return value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : "";
}

export function validTravelDate(value: string | null): string {
  if (!value || !/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(value)) return "";
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : "";
}

export function departureMonthFromParams(params: SearchParamsReader): string {
  const month = validDepartureMonth(params.get("departure_month"));
  if (month) return month;
  const legacyDate = params.get("travel_date");
  return validDepartureMonth(legacyDate) || validTravelDate(legacyDate).slice(0, 7);
}

export function validTravellerCount(value: string | null, minimum: number): number | null {
  if (value == null || !/^\d+$/.test(value)) return null;
  const count = Number(value);
  return Number.isSafeInteger(count) && count >= minimum && count <= 99 ? count : null;
}
