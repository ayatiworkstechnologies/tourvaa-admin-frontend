import { expect, it } from "vitest";
import { normalizeLandline } from "@/lib/utils/landline";

it.each([
  ["09 123 4567", "NZ", undefined],
  ["92223434", "NZ", "+6492223434"],
  ["09 222 3434", "NZ", "+6492223434"],
  ["+64 9 222 3434", "IN", "+6492223434"],
  ["09 379 2020", "NZ", "+6493792020"],
  ["020 7946 0018", "GB", "+442079460018"],
  ["+61 2 9374 4000", "NZ", "+61293744000"],
  ["021 123 4567", "NZ", undefined],
  ["+44 20 7946 0018 ext. 5", "GB", undefined],
  ["", "NZ", null],
] as const)("normalizes %s for %s", (number, country, expected) => {
  expect(normalizeLandline(number, country)).toBe(expected);
});
