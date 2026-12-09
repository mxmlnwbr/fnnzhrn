import { describe, expect, it } from "vitest";
import { DEFAULT_CATEGORIES, EMPTY_BUDGET, type Budget, type MonthExpense, planMonth } from "../budget";
import { mergeBankExpenses } from "./import";
import { matchTaps, parseTapAmount, withStoredTaps, withTap } from "./tap";

const budget: Budget = { ...EMPTY_BUDGET, categories: DEFAULT_CATEGORIES };
const tap = (id: string, amount: number, date: string, over: Partial<MonthExpense> = {}): MonthExpense => ({
  id: `bank:tap:${id}`,
  name: "MIGROS",
  amount,
  date,
  pending: true,
  ...over,
});
const bank = (id: string, amount: number, date: string, over: Partial<MonthExpense> = {}): MonthExpense => ({ id: `bank:${id}`, name: "Migros", amount, date, ...over });
const ids = (b: Budget) => b.months.flatMap((m) => m.expenses.map((e) => e.id));

describe("parseTapAmount", () => {
  it.each([
    ["CHF 12.50", { amount: 12.5, currency: "CHF" }],
    ["12,50 €", { amount: 12.5, currency: "EUR" }],
    ["CHF 1’234.50", { amount: 1234.5, currency: "CHF" }],
    ["1.234,50 EUR", { amount: 1234.5, currency: "EUR" }],
    ["$1,234.50", { amount: 1234.5, currency: "USD" }],
    ["-4.20", { amount: 4.2 }],
    ["Fr. 7", { amount: 7, currency: "CHF" }],
  ])("reads %s", (text, expected) => expect(parseTapAmount(text)).toEqual(expected));

  it("gives up without a number", () => {
    expect(parseTapAmount("CHF")).toBeNull();
    expect(parseTapAmount("0.00")).toBeNull();
  });
});

describe("matchTaps", () => {
  it("pairs a tap with the bank's entry for about the same amount on that day or a few days later", () => {
    const m = matchTaps([tap("a", 12.5, "2026-12-08")], [bank("old", 12.5, "2026-12-07"), bank("x", 12.5, "2026-12-09"), bank("y", 12.5, "2026-12-08")]);
    expect(m.get("bank:tap:a")).toBe("bank:y");
  });

  it("allows a few percent for other currencies, and uses each bank entry once", () => {
    const m = matchTaps([tap("a", 10, "2026-12-08"), tap("b", 10, "2026-12-08")], [bank("x", 10.2, "2026-12-08")]);
    expect([...m.values()]).toEqual(["bank:x"]);
    expect(matchTaps([tap("a", 10, "2026-12-08")], [bank("x", 11, "2026-12-08")]).size).toBe(0);
    expect(matchTaps([tap("a", 10, "2026-12-08")], [bank("x", 10, "2026-12-12")]).size).toBe(0);
  });
});

describe("mergeBankExpenses with taps", () => {
  it("drops a tap once the bank brings it, and gives the bank's entry its category", () => {
    const start = withTap(budget, tap("a", 12.5, "2026-12-08", { category: "cat-freizeit" }));
    const byMonth = new Map([["2026-12", [bank("x", 12.5, "2026-12-08", { pending: true })]]]);
    const { budget: merged, taps } = mergeBankExpenses(start, byMonth, "2026-11-24", "2026-12-08");
    expect(taps).toBe(1);
    expect(merged.months[0].expenses).toEqual([bank("x", 12.5, "2026-12-08", { pending: true, category: "cat-freizeit" })]);
  });

  it("keeps a tap the bank doesn't have yet, even though the sync replaces pending entries", () => {
    const start = withTap(budget, tap("a", 12.5, "2026-12-08"));
    const { budget: merged } = mergeBankExpenses(start, new Map([["2026-12", [bank("z", 3, "2026-12-08")]]]), "2026-11-24", "2026-12-08");
    expect(ids(merged)).toEqual(["bank:tap:a", "bank:z"]);
  });

  it("drops a tap nothing matched for days once a sync covers its day", () => {
    const start = withTap(budget, tap("a", 12.5, "2026-12-01"));
    expect(ids(mergeBankExpenses(start, new Map(), "2026-11-24", "2026-12-08").budget)).toEqual([]);
    expect(ids(mergeBankExpenses(start, new Map(), "2026-12-02", "2026-12-08").budget)).toEqual(["bank:tap:a"]);
  });
});

describe("withStoredTaps", () => {
  it("keeps taps that came in while the page was open, but not those it removed", () => {
    const stored = withTap(withTap(budget, tap("a", 5, "2026-12-08")), tap("b", 6, "2026-12-08"));
    const page: Budget = { ...budget, months: [planMonth(budget, "2026-12", [{ id: "x", name: "Kaffee", amount: 4 }])], bankSkipped: ["bank:tap:b"] };
    expect(ids(withStoredTaps(page, stored))).toEqual(["x", "bank:tap:a"]);
    expect(withStoredTaps(page, null)).toBe(page);
  });
});
