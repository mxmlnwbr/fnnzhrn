import { type Budget, type Category, type MonthExpense, planMonth } from "../budget";
import type { BankTransaction } from "./enable-banking";

/** Ids of expenses that came from the bank start with this, so a sync can tell them from those typed in. */
export const BANK_PREFIX = "bank:";

export const isBankExpense = (e: Pick<MonthExpense, "id">) => e.id.startsWith(BANK_PREFIX);

/**
 * What counts as spending: card payments and cash from the ATM, less card refunds. Top-ups, currency
 * exchanges and transfers move money between accounts (or to people), and are left out, so rent paid by
 * transfer isn't counted on top of the fixed costs.
 */
function sign(t: BankTransaction): 1 | -1 | 0 {
  const code = t.bank_transaction_code?.code ?? "";
  if (t.credit_debit_indicator === "DBIT" && (code === "CARD_PAYMENT" || code === "ATM")) return 1;
  if (t.credit_debit_indicator === "CRDT" && code === "CARD_REFUND") return -1;
  return 0;
}

/** Keywords in a merchant's name, per default category; only used for categories the budget still has. */
const CATEGORY_HINTS: [string, RegExp][] = [
  ["cat-essen", /\b(migros|coop|denner|lidl|aldi|spar|volg|manor food|globus|farmy|alnatura|k kiosk|avec|rewe|edeka|carrefour)\b/i],
  ["cat-mobilitaet", /\b(sbb|zvv|bls|uber|bolt|mobility|shell|bp|avia|agrola|socar|tamoil|eni|parking|parkhaus|easyjet|swiss\.com|lime|tier|publibike)\b/i],
  ["cat-gesundheit", /\b(apotheke|pharmacie|pharmacy|amavita|sun ?store|drogerie|dropa|coiffeur|dentist|zahnarzt)\b/i],
  ["cat-abos", /\b(netflix|spotify|apple\.com|itunes|google|youtube|disney|swisscom|salt|sunrise|wingo|yallo|cloudflare|openai|anthropic|claude|github|adobe|microsoft|icloud|dropbox)\b/i],
  ["cat-freizeit", /\b(restaurant|ristorante|bar|cafe|caf[ée]|starbucks|mcdonald|burger king|kfc|subway|kino|cinema|pathe|ticketcorner|eventfrog|steam|playstation)\b/i],
  ["cat-wohnen", /\b(ikea|jumbo|hornbach|bauhaus|obi|interio|micasa|conforama)\b/i],
];

export function guessCategory(name: string, categories: Category[]): string | undefined {
  const ids = new Set(categories.map((c) => c.id));
  return CATEGORY_HINTS.find(([id, re]) => ids.has(id) && re.test(name))?.[0];
}

const day = (t: BankTransaction) => t.booking_date || t.value_date || t.transaction_date || "";

/** The merchant, or what the bank wrote about it. */
function merchant(t: BankTransaction, s: 1 | -1): string {
  const party = s === 1 ? t.creditor?.name : t.debtor?.name;
  const info = t.remittance_information?.filter(Boolean).join(" · ");
  if (t.bank_transaction_code?.code === "ATM") return `Bargeld ${party || info || ""}`.trim();
  return (party || info || "Kartenzahlung").slice(0, 200);
}

export interface ImportResult {
  /** New expenses per month ("YYYY-MM"), oldest first within a month. */
  byMonth: Map<string, MonthExpense[]>;
  /** Transactions in a currency without a rate, which were left out. */
  missingRate: Set<string>;
}

/**
 * The booked card payments of `transactions` as expenses in the budget's currency. `rates[currency]` is
 * how much one unit of `currency` is in the budget's currency. Pending ones wait for the next sync, as
 * their amount can still change.
 */
export function bankExpenses(
  transactions: BankTransaction[],
  opts: { currency: string; rates: Record<string, number>; categories: Category[] },
): ImportResult {
  const byMonth = new Map<string, MonthExpense[]>();
  const missingRate = new Set<string>();
  const seen = new Set<string>();
  const sorted = [...transactions].sort((a, b) => day(a).localeCompare(day(b)));
  for (const t of sorted) {
    if (t.status && t.status !== "BOOK") continue;
    const s = sign(t);
    const date = day(t);
    const ref = t.entry_reference || t.transaction_id;
    if (!s || !ref || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const id = `${BANK_PREFIX}${ref}`.slice(0, 100);
    if (seen.has(id)) continue;
    seen.add(id);
    const raw = Math.abs(Number(t.transaction_amount.amount));
    if (!Number.isFinite(raw) || raw === 0) continue;
    const from = t.transaction_amount.currency;
    const rate = from === opts.currency ? 1 : opts.rates[from];
    if (!rate) {
      missingRate.add(from);
      continue;
    }
    const name = merchant(t, s);
    const category = s === 1 ? guessCategory(name, opts.categories) : undefined;
    const expense: MonthExpense = {
      id,
      name: s === -1 ? `Rückerstattung ${name}` : name,
      amount: Math.round(s * raw * rate * 100) / 100,
      date,
      ...(from !== opts.currency ? { original: `${(s * raw).toFixed(2)} ${from}` } : {}),
      ...(category ? { category } : {}),
    };
    const month = date.slice(0, 7);
    byMonth.set(month, [...(byMonth.get(month) ?? []), expense]);
  }
  return { byMonth, missingRate };
}

/**
 * The budget with the imported expenses added to their months. Expenses already there (by id) keep what the
 * member changed, and those the member removed (`bankSkipped`) stay out. A month that isn't in the budget
 * yet starts from the current plan.
 */
export function mergeBankExpenses(budget: Budget, byMonth: Map<string, MonthExpense[]>): { budget: Budget; added: number } {
  const skipped = new Set(budget.bankSkipped ?? []);
  const months = new Map(budget.months.map((m) => [m.month, m]));
  let added = 0;
  for (const [key, expenses] of byMonth) {
    const month = months.get(key) ?? planMonth(budget, key);
    const have = new Set(month.expenses.map((e) => e.id));
    const fresh = expenses.filter((e) => !have.has(e.id) && !skipped.has(e.id));
    if (!fresh.length) continue;
    added += fresh.length;
    months.set(key, { ...month, expenses: [...month.expenses, ...fresh] });
  }
  return { budget: { ...budget, months: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)) }, added };
}

/** Ids of bank expenses that are in `before` but not in `after`, so a later sync doesn't bring them back. */
export function removedBankIds(before: MonthExpense[], after: MonthExpense[]): string[] {
  const kept = new Set(after.map((e) => e.id));
  return before.filter((e) => isBankExpense(e) && !kept.has(e.id)).map((e) => e.id);
}
