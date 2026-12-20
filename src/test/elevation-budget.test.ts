import { expect, test } from "bun:test";
import { createElevationBudget } from "../lib/elevation-budget.server";

function blocked(action: () => void) {
  try {
    action();
    return false;
  } catch {
    return true;
  }
}

test("elevation attempts have a cooldown and reset at midnight UTC", () => {
  const reserve = createElevationBudget();
  reserve("2", 0);
  expect(blocked(() => reserve("2", 9999))).toBe(true);
  reserve("2", 10000);
  expect(blocked(() => reserve("2", 20000))).toBe(true);
  reserve("2", 86400000);
});

test("zero or invalid elevation limits disable spending", () => {
  const reserve = createElevationBudget();
  for (const limit of ["0", "", "-1", "NaN", "3.14", "Infinity"]) {
    expect(blocked(() => reserve(limit, 0))).toBe(true);
  }
  reserve(undefined, 0);
});
