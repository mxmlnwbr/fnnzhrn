import { describe, expect, it } from "vitest";
import { type Budget, EMPTY_BUDGET, normalizeBudget, planMonth } from "./budget";
import { cycleOf, dailyBudget } from "./daily";

// Free: 4100 − 1000 fixed − 600 flexible − 500 invested = 2000 a month.
const plan: Budget = {
  ...EMPTY_BUDGET,
  income: [{ id: "i", name: "Lohn", amount: 4100, interval: "month" }],
  fixed: [{ id: "f", name: "Miete", amount: 1000, interval: "month" }],
  variable: [{ id: "v", name: "Lebensmittel", amount: 600, interval: "month" }],
  invest: [{ id: "s", name: "3a", amount: 500, interval: "month" }],
};
// 12:00 in Zurich.
const at = (date: string) => new Date(`${date}T11:00:00Z`);

describe("cycleOf", () => {
  it("runs from the start day to the day before it a month later", () => {
    expect(cycleOf("2026-12-01", 25)).toEqual({ start: "2026-11-25", end: "2026-12-24", days: 30 });
    expect(cycleOf("2026-12-25", 25)).toEqual({ start: "2026-12-25", end: "2027-01-24", days: 31 });
    expect(cycleOf("2026-12-24", 25)).toEqual({ start: "2026-11-25", end: "2026-12-24", days: 30 });
    expect(cycleOf("2026-02-10", 1)).toEqual({ start: "2026-02-01", end: "2026-02-28", days: 28 });
  });

  it("steps back over the new year", () => {
    expect(cycleOf("2027-01-10", 25, -1)).toEqual({ start: "2026-11-25", end: "2026-12-24", days: 30 });
    expect(cycleOf("2027-01-10", 1, -1)).toEqual({ start: "2026-12-01", end: "2026-12-31", days: 31 });
  });
});

describe("dailyBudget", () => {
  it("gives out what's free day by day from the 25th", () => {
    const first = dailyBudget(plan, at("2026-11-25"));
    expect([first.day, first.cycle.days, first.free]).toEqual([1, 30, 2000]);
    expect(first.available).toBeCloseTo(66.67);
    expect(dailyBudget(plan, at("2026-11-27")).available).toBeCloseTo(200);
  });

  it("takes off what was spent in the cycle, across months, and adds income typed in", () => {
    const budget = {
      ...plan,
      months: [
        { ...planMonth(plan, "2026-11"), expenses: [{ id: "old", name: "vor dem Zyklus", amount: 99, date: "2026-11-20" }, { id: "bank:a", name: "Migros", amount: 40, date: "2026-11-26" }] },
        { ...planMonth(plan, "2026-12"), expenses: [{ id: "x", name: "Einnahme", amount: -10, date: "2026-12-01" }, { id: "hand", name: "ohne Datum", amount: 5 }] },
      ],
    };
    const d = dailyBudget({ ...budget, cycleDay: 25 }, at("2026-12-01"));
    expect(d.entries.map((e) => e.id)).toEqual(["x", "hand", "bank:a"]);
    expect(d.spent).toBe(35);
    expect(d.available).toBeCloseTo((2000 / 30) * 7 - 35);
  });

  it("shows a cycle that's over in full, with the plan its first month had", () => {
    const budget = { ...plan, months: [{ ...planMonth(plan, "2026-10"), income: 3100, expenses: [{ id: "a", name: "x", amount: 100, date: "2026-10-30" }] }] };
    const d = dailyBudget(budget, at("2026-12-01"), -1);
    expect(d.past).toBe(true);
    expect(d.cycle).toEqual({ start: "2026-10-25", end: "2026-11-24", days: 31 });
    expect(d.free).toBe(1000);
    expect(d.available).toBeCloseTo(900);
  });

  it("uses the day in Switzerland", () => {
    // 23:30 UTC on 24 November is already the 25th in Zurich: a new cycle.
    expect(dailyBudget(plan, new Date("2026-11-24T23:30:00Z")).day).toBe(1);
  });
});

describe("normalizeBudget with cycleDay", () => {
  it("keeps days 1 to 28", () => {
    expect(normalizeBudget({ cycleDay: 25 }).cycleDay).toBe(25);
    expect(normalizeBudget({ cycleDay: 31 }).cycleDay).toBeUndefined();
    expect(normalizeBudget({ cycleDay: "5" }).cycleDay).toBeUndefined();
  });
});
