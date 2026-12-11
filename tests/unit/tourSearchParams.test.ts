import { describe, expect, it } from "vitest";
import { departureMonthFromParams, validDepartureMonth, validTravelDate, validTravellerCount } from "@/lib/utils/tourSearchParams";

describe("tour search parameters", () => {
  it("keeps a requested month separate from an exact departure", () => {
    const params = new URLSearchParams("country=New+Zealand&departure_month=2027-03&adults=4&children=0");
    expect(departureMonthFromParams(params)).toBe("2027-03");
    expect(validTravelDate(params.get("travel_date"))).toBe("");
    expect(validTravellerCount(params.get("adults"), 1)).toBe(4);
    expect(validTravellerCount(params.get("children"), 0)).toBe(0);
  });

  it("reads a legacy month URL without treating it as a bookable day", () => {
    const params = new URLSearchParams("travel_date=2027-02");
    expect(departureMonthFromParams(params)).toBe("2027-02");
    expect(validTravelDate(params.get("travel_date"))).toBe("");
  });

  it("accepts only real exact calendar dates", () => {
    expect(validTravelDate("2027-03-04")).toBe("2027-03-04");
    expect(validTravelDate("2027-02-29")).toBe("");
    expect(validTravelDate("2028-02-29")).toBe("2028-02-29");
    expect(validDepartureMonth("2027-13")).toBe("");
  });

  it("rejects invalid traveller counts", () => {
    expect(validTravellerCount("-1", 0)).toBeNull();
    expect(validTravellerCount("2.5", 1)).toBeNull();
    expect(validTravellerCount("100", 1)).toBeNull();
    expect(validTravellerCount("0", 1)).toBeNull();
  });
});
