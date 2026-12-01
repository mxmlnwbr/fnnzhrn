import { describe, expect, it } from "vitest";
import { DEFAULT_CATEGORIES, EMPTY_BUDGET, normalizeBudget, planMonth } from "../budget";
import type { BankTransaction } from "./enable-banking";
import { bankExpenses, guessCategory, mergeBankExpenses, removedBankIds } from "./import";

const tx = (over: Partial<BankTransaction> & { code: string; amount: string; currency?: string }): BankTransaction => ({
  entry_reference: over.entry_reference ?? `ref-${Math.random()}`,
  transaction_amount: { amount: over.amount, currency: over.currency ?? "CHF" },
  credit_debit_indicator: over.credit_debit_indicator ?? "DBIT",
  status: over.status ?? "BOOK",
  booking_date: over.booking_date ?? "2026-11-30",
  creditor: over.creditor ?? { name: "Migros M Mart Shop Ville" },
  debtor: over.debtor ?? { name: "MAX MUSTER" },
  remittance_information: over.remittance_information ?? null,
  bank_transaction_code: { code: over.code },
});

const opts = { currency: "CHF", rates: { EUR: 0.94 }, categories: DEFAULT_CATEGORIES };

describe("bankExpenses", () => {
  it("takes booked card payments and ATM withdrawals, less refunds", () => {
    const { byMonth } = bankExpenses(
      [
        tx({ code: "CARD_PAYMENT", amount: "12.50", entry_reference: "a" }),
        tx({ code: "ATM", amount: "100.00", entry_reference: "b", creditor: { name: "Bancomat ZKB" } }),
        tx({ code: "CARD_REFUND", amount: "5.00", entry_reference: "c", credit_debit_indicator: "CRDT", debtor: { name: "Zalando" } }),
      ],
      opts,
    );
    expect(byMonth.get("2026-11")).toEqual([
      { id: "bank:a", name: "Migros M Mart Shop Ville", amount: 12.5, date: "2026-11-30", category: "cat-essen" },
      { id: "bank:b", name: "Bargeld Bancomat ZKB", amount: 100, date: "2026-11-30" },
      { id: "bank:c", name: "Rückerstattung Zalando", amount: -5, date: "2026-11-30" },
    ]);
  });

  it("leaves out top-ups, exchanges, transfers, pending and zero amounts", () => {
    const { byMonth } = bankExpenses(
      [
        tx({ code: "TOPUP", amount: "200", credit_debit_indicator: "CRDT" }),
        tx({ code: "EXCHANGE", amount: "50" }),
        tx({ code: "TRANSFER", amount: "1500" }),
        tx({ code: "CARD_PAYMENT", amount: "3", status: "PDNG" }),
        tx({ code: "CARD_PAYMENT", amount: "0.00" }),
      ],
      opts,
    );
    expect(byMonth.size).toBe(0);
  });

  it("converts other currencies and reports those without a rate", () => {
    const { byMonth, missingRate } = bankExpenses(
      [
        tx({ code: "CARD_PAYMENT", amount: "10.00", currency: "EUR", entry_reference: "e", creditor: { name: "Amazon Eu" } }),
        tx({ code: "CARD_PAYMENT", amount: "10.00", currency: "USD", entry_reference: "u" }),
      ],
      opts,
    );
    expect(byMonth.get("2026-11")).toEqual([{ id: "bank:e", name: "Amazon Eu", amount: 9.4, date: "2026-11-30", original: "10.00 EUR" }]);
    expect([...missingRate]).toEqual(["USD"]);
  });

  it("puts each payment into its month, oldest first, once", () => {
    const { byMonth } = bankExpenses(
      [
        tx({ code: "CARD_PAYMENT", amount: "2", entry_reference: "y", booking_date: "2026-10-31" }),
        tx({ code: "CARD_PAYMENT", amount: "1", entry_reference: "x", booking_date: "2026-10-02" }),
        tx({ code: "CARD_PAYMENT", amount: "1", entry_reference: "x", booking_date: "2026-10-02" }),
        tx({ code: "CARD_PAYMENT", amount: "3", entry_reference: "z", booking_date: "2026-11-01" }),
      ],
      opts,
    );
    expect(byMonth.get("2026-10")?.map((e) => e.id)).toEqual(["bank:x", "bank:y"]);
    expect(byMonth.get("2026-11")?.map((e) => e.id)).toEqual(["bank:z"]);
  });
});

describe("guessCategory", () => {
  it("only uses categories the budget still has", () => {
    expect(guessCategory("SBB CFF FFS", DEFAULT_CATEGORIES)).toBe("cat-mobilitaet");
    expect(guessCategory("Netflix.com", DEFAULT_CATEGORIES)).toBe("cat-abos");
    expect(guessCategory("SBB CFF FFS", [{ id: "mine", name: "Alles" }])).toBeUndefined();
    expect(guessCategory("Bäckerei Hug", DEFAULT_CATEGORIES)).toBeUndefined();
  });
});

describe("mergeBankExpenses", () => {
  const budget = {
    ...EMPTY_BUDGET,
    fixed: [{ id: "f", name: "Miete", amount: 1500, interval: "month" as const }],
    months: [{ ...planMonth(EMPTY_BUDGET, "2026-11"), expenses: [{ id: "hand", name: "Coop", amount: 20 }, { id: "bank:a", name: "Umbenannt", amount: 12.5, category: "cat-freizeit" }] }],
    bankSkipped: ["bank:gone"],
  };

  it("adds new payments, keeps edited and typed-in ones, and leaves out removed ones", () => {
    const { budget: merged, added } = mergeBankExpenses(
      budget,
      new Map([
        [
          "2026-11",
          [
            { id: "bank:a", name: "Migros", amount: 12.5, category: "cat-essen" },
            { id: "bank:b", name: "SBB", amount: 4.4 },
            { id: "bank:gone", name: "Twint", amount: 30 },
          ],
        ],
      ]),
    );
    expect(added).toBe(1);
    expect(merged.months[0].expenses.map((e) => [e.id, e.name])).toEqual([
      ["hand", "Coop"],
      ["bank:a", "Umbenannt"],
      ["bank:b", "SBB"],
    ]);
  });

  it("creates missing months from the plan, in order", () => {
    const { budget: merged } = mergeBankExpenses(budget, new Map([["2026-09", [{ id: "bank:s", name: "Denner", amount: 8 }]]]));
    expect(merged.months.map((m) => m.month)).toEqual(["2026-09", "2026-11"]);
    expect(merged.months[0].fixed).toEqual([{ name: "Miete", amount: 1500 }]);
    expect(merged.months[0].expenses).toEqual([{ id: "bank:s", name: "Denner", amount: 8 }]);
  });
});

describe("removedBankIds", () => {
  it("lists only bank expenses that were removed", () => {
    const before = [
      { id: "hand", name: "", amount: 1 },
      { id: "bank:a", name: "", amount: 1 },
      { id: "bank:b", name: "", amount: 1 },
    ];
    expect(removedBankIds(before, [before[2]])).toEqual(["bank:a"]);
  });
});

describe("normalizeBudget with bank fields", () => {
  it("keeps dates, original amounts and skipped ids", () => {
    const budget = normalizeBudget({
      months: [{ month: "2026-11", expenses: [{ id: "bank:a", name: "X", amount: 9.4, date: "2026-11-30", original: "10.00 EUR" }, { id: "y", amount: 1, date: "nope" }] }],
      bankSkipped: ["bank:gone", 5],
    });
    expect(budget.months[0].expenses).toEqual([
      { id: "bank:a", name: "X", amount: 9.4, date: "2026-11-30", original: "10.00 EUR" },
      { id: "y", name: "", amount: 1 },
    ]);
    expect(budget.bankSkipped).toEqual(["bank:gone"]);
  });

  it("holds a month with more than 200 payments", () => {
    const expenses = Array.from({ length: 450 }, (_, i) => ({ id: `bank:${i}`, name: "x", amount: 1 }));
    expect(normalizeBudget({ months: [{ month: "2026-11", expenses }] }).months[0].expenses).toHaveLength(450);
  });
});
