import { describe, expect, it } from "vitest";
import { displayCancellationWindows } from "@/lib/utils/cancellationPolicy";

describe("displayCancellationWindows", () => {
  it("shows the effective windows of the reference tour without changing its refund values or note", () => {
    const windows = displayCancellationWindows([
      { days_before_min: 15, days_before_max: null, refund_percentage: 100, description: "Online transaction fee applies" },
      { days_before_min: 0, days_before_max: null, refund_percentage: 0, description: "" },
    ]);
    expect(windows.map(({ effectiveMinimum, effectiveMaximum, refund_percentage }) =>
      [effectiveMinimum, effectiveMaximum, refund_percentage])).toEqual([[15, null, 100], [0, 14, 0]]);
    expect(windows[0].description).toBe("Online transaction fee applies");
  });

  it("handles finite and overlapping tour rules without assigning a refund to uncovered days", () => {
    const windows = displayCancellationWindows([
      { days_before_min: 0, days_before_max: 30, refund_percentage: 0, description: "Late" },
      { days_before_min: 10, days_before_max: 20, refund_percentage: 50, description: "Middle" },
    ]);
    expect(windows.map(({ effectiveMinimum, effectiveMaximum, refund_percentage }) =>
      [effectiveMinimum, effectiveMaximum, refund_percentage])).toEqual([
      [21, 30, 0], [10, 20, 50], [0, 9, 0],
    ]);
  });

  it("returns no promised refund when the API has no configured rules", () => {
    expect(displayCancellationWindows([])).toEqual([]);
  });
});
