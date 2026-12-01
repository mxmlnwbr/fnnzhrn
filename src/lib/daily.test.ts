import { describe, expect, it } from "vitest";
import { EMPTY_BUDGET, planMonth } from "./budget";
import { dailyBudget } from "./daily";

const plan = {
  ...EMPTY_BUDGET,
  income: [{ id: "i", name: "Lohn", amount: 4100, interval: "month" as const }],
  fixed: [{ id: "f", name: "Miete", amount: 1000, interval: "month" as const }],
};
// 12:00 in Zurich.
const at = (date: string) => new Date(`${date}T11:00:00Z`);

describe("dailyBudget", () => {
  it("gives out income less fixed costs day by day", () => {
    const d = dailyBudget(plan, at("2026-12-01"));
    expect([d.day, d.days, d.month, d.perDay, d.available]).toEqual([1, 31, 3100, 100, 100]);
    expect(dailyBudget(plan, at("2026-12-03")).available).toBe(300);
  });

  it("takes off what was spent and adds income typed in", () => {
    const budget = {
      ...plan,
      months: [
        {
          ...planMonth(plan, "2026-12"),
          expenses: [
            { id: "bank:a", name: "Migros", amount: 42.5, date: "2026-12-01" },
            { id: "x", name: "Einnahme", amount: -20, date: "2026-12-02" },
          ],
        },
      ],
    };
    const d = dailyBudget(budget, at("2026-12-02"));
    expect(d.spent).toBe(22.5);
    expect(d.available).toBe(177.5);
    expect(d.entries.map((e) => e.id)).toEqual(["x", "bank:a"]);
  });

  it("uses the day in Switzerland and the month's own length", () => {
    // 23:30 UTC on 28 February is already 1 March in Zurich.
    expect(dailyBudget(plan, new Date("2026-02-28T23:30:00Z")).day).toBe(1);
    expect(dailyBudget(plan, at("2026-02-10")).days).toBe(28);
  });
});
