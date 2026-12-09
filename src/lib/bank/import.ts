import { type Budget, type Category, type MonthExpense, planMonth } from "../budget";
import { isTapExpense, matchTaps, TAP_KEEP_DAYS, tapAge } from "./tap";
import type { BankTransaction } from "./types";

/** Ids of expenses that came from the bank start with this, so a sync can tell them from those typed in. */
export const BANK_PREFIX = "bank:";

export const isBankExpense = (e: Pick<MonthExpense, "id">) => e.id.startsWith(BANK_PREFIX);

/** Outgoing payments that aren't by card: invoices paid by transfer, direct debits (LSV, eBill), standing orders, fees. */
const BILL_CODES = new Set(["TRANSFER", "DIRECT_DEBIT", "STANDING_ORDER", "BILL_PAYMENT", "FEE", "TAX"]);

const sameName = (a?: string | null, b?: string | null) =>
  !!a && !!b && a.trim().toLowerCase().replace(/\s+/g, " ") === b.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * What counts as spending: card payments, cash from the ATM and bills paid by transfer or direct debit, less
 * card refunds. Top-ups and currency exchanges only move money, and transfers to the member's own name go to
 * another account of theirs, so they are left out. Fixed costs are paid from another bank, so a bill here is
 * never one of them.
 */
function sign(t: BankTransaction): 1 | -1 | 0 {
  const code = t.bank_transaction_code?.code ?? "";
  if (t.credit_debit_indicator === "DBIT" && (code === "CARD_PAYMENT" || code === "ATM")) return 1;
  if (t.credit_debit_indicator === "DBIT" && BILL_CODES.has(code) && !sameName(t.creditor?.name, t.debtor?.name)) return 1;
  if (t.credit_debit_indicator === "CRDT" && code === "CARD_REFUND") return -1;
  return 0;
}

const isBill = (t: BankTransaction) => BILL_CODES.has(t.bank_transaction_code?.code ?? "");

/**
 * Which category a merchant goes into: the first rule whose merchant pattern matches picks the member's
 * category whose name matches its name pattern. Going by names, not ids, follows the member's own
 * categories: a renamed "Freizeit" that now says "Sport" no longer gets restaurants.
 */
const CATEGORY_HINTS: { category: RegExp; merchant: RegExp }[] = [
  {
    category: /essen|lebensmittel|einkauf|haushalt/i,
    merchant: /\b(migros|coop|denner|lidl|aldi|spar|volg|manor food|globus|farmy|alnatura|k kiosk|avec|rewe|edeka|carrefour)\b/i,
  },
  {
    category: /mobilit|verkehr|transport|auto|reisen/i,
    merchant: /\b(sbb|zvv|bls|uber|bolt|mobility|shell|bp|avia|agrola|socar|tamoil|eni|parking|parkhaus|easyjet|swiss\.com|lime|tier|publibike)\b/i,
  },
  { category: /gesundheit|pflege|apotheke/i, merchant: /\b(apotheke|pharmacie|pharmacy|amavita|sun ?store|drogerie|dropa|coiffeur|dentist|zahnarzt)\b/i },
  {
    category: /abo|kommunikation|software|streaming/i,
    merchant: /\b(netflix|spotify|apple\.com|itunes|google|youtube|disney|swisscom|salt|sunrise|wingo|yallo|cloudflare|openai|anthropic|claude|github|adobe|microsoft|icloud|dropbox)\b/i,
  },
  {
    category: /freizeit|ausgang|restaurant|gastro|essen gehen/i,
    merchant: /\b(restaurant|ristorante|bar|cafe|caf[ée]|starbucks|mcdonald|burger king|kfc|subway|kino|cinema|pathe|ticketcorner|eventfrog|steam|playstation)\b/i,
  },
  { category: /wohnen|haushalt|einrichtung/i, merchant: /\b(ikea|jumbo|hornbach|bauhaus|obi|interio|micasa|conforama)\b/i },
];

export function guessCategory(name: string, categories: Category[]): string | undefined {
  for (const hint of CATEGORY_HINTS) {
    if (!hint.merchant.test(name)) continue;
    const match = categories.find((c) => hint.category.test(c.name));
    if (match) return match.id;
  }
  return undefined;
}

const day = (t: BankTransaction) => t.booking_date || t.value_date || t.transaction_date || "";

/** The merchant, or what the bank wrote about it. */
function merchant(t: BankTransaction, s: 1 | -1): string {
  const party = s === 1 ? t.creditor?.name : t.debtor?.name;
  const info = t.remittance_information?.filter(Boolean).join(" · ");
  if (t.bank_transaction_code?.code === "ATM") return `Bargeld ${party || info || ""}`.trim();
  return (party || info || (isBill(t) ? "Zahlung" : "Kartenzahlung")).slice(0, 200);
}

export interface ImportResult {
  /** New expenses per month ("YYYY-MM"), oldest first within a month. */
  byMonth: Map<string, MonthExpense[]>;
  /** Transactions in a currency without a rate, which were left out. */
  missingRate: Set<string>;
  /** Why each outgoing bill that was left out was left out, e.g. "2026-12-06 TRANSFER 25.25 CHF: to own name", for the log. */
  skippedBills: string[];
}

/**
 * The spending of `transactions` (see `sign`) as expenses in the budget's currency. `rates[currency]` is how much
 * one unit of `currency` is in the budget's currency. Pending ones come in marked `pending`, as their amount
 * can still change; mergeBankExpenses replaces them on every sync.
 */
export function bankExpenses(
  transactions: BankTransaction[],
  opts: { currency: string; rates: Record<string, number>; categories: Category[] },
): ImportResult {
  const byMonth = new Map<string, MonthExpense[]>();
  const missingRate = new Set<string>();
  const skippedBills: string[] = [];
  const seen = new Set<string>();
  const sorted = [...transactions].sort((a, b) => day(a).localeCompare(day(b)));
  for (const t of sorted) {
    const bill = t.credit_debit_indicator === "DBIT" && isBill(t);
    const skip = (why: string) => {
      if (bill) skippedBills.push(`${day(t) || "?"} ${t.bank_transaction_code?.code} ${t.transaction_amount.amount} ${t.transaction_amount.currency}: ${why}`);
    };
    const pending = t.status === "PDNG";
    if (t.status && t.status !== "BOOK" && !pending) {
      skip(`status ${t.status}`);
      continue;
    }
    const s = sign(t);
    const date = day(t);
    const ref = t.entry_reference || t.transaction_id;
    if (!s || !ref || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      skip(!s ? "to own name" : !ref ? "no reference" : "no date");
      continue;
    }
    const id = `${BANK_PREFIX}${ref}`.slice(0, 100);
    if (seen.has(id)) continue;
    seen.add(id);
    const raw = Math.abs(Number(t.transaction_amount.amount));
    if (!Number.isFinite(raw) || raw === 0) continue;
    const from = t.transaction_amount.currency;
    const rate = from === opts.currency ? 1 : opts.rates[from];
    if (!rate) {
      skip("no exchange rate");
      missingRate.add(from);
      continue;
    }
    const amount = Math.round(s * raw * rate * 100) / 100;
    const name = merchant(t, s);
    const category = s === 1 ? guessCategory(name, opts.categories) : undefined;
    const expense: MonthExpense = {
      id,
      name: s === -1 ? `Rückerstattung ${name}` : name,
      amount,
      date,
      ...(from !== opts.currency ? { original: `${(s * raw).toFixed(2)} ${from}` } : {}),
      ...(category ? { category } : {}),
      ...(pending ? { pending: true } : {}),
    };
    const month = date.slice(0, 7);
    byMonth.set(month, [...(byMonth.get(month) ?? []), expense]);
  }
  return { byMonth, missingRate, skippedBills };
}

/**
 * The budget with the imported expenses added to their months. Booked expenses already there (by id) keep
 * what the member changed, and those the member removed (`bankSkipped`) stay out. Pending ones from `from`
 * ("YYYY-MM-DD", where the sync started) on are replaced by what the bank says now: dropped when the payment
 * fell through or was booked under another id, updated when it's still pending or was booked under the same
 * id (keeping the member's name and category). A month that isn't in the budget yet starts from the current plan.
 *
 * Payments reported by Apple Pay (see tap.ts) give way to the bank's entry for them, which takes their category
 * if it has none; one the bank hasn't brought after TAP_KEEP_DAYS days (counted to `today`) is dropped once the
 * sync covers its day.
 */
export function mergeBankExpenses(
  budget: Budget,
  byMonth: Map<string, MonthExpense[]>,
  from = "",
  today = "",
): { budget: Budget; added: number; pending: number; taps: number } {
  const skipped = new Set(budget.bankSkipped ?? []);
  const replaced = (e: MonthExpense) => isBankExpense(e) && !isTapExpense(e) && e.pending && (e.date ?? "") >= from;
  const before = new Map<string, MonthExpense>();
  const months = new Map(
    budget.months.map((m) => {
      for (const e of m.expenses) before.set(e.id, e);
      return [m.month, m.expenses.some(replaced) ? { ...m, expenses: m.expenses.filter((e) => !replaced(e)) } : m];
    }),
  );
  let added = 0;
  let pending = 0;
  for (const [key, expenses] of byMonth) {
    const month = months.get(key) ?? planMonth(budget, key);
    const have = new Set(month.expenses.map((e) => e.id));
    const fresh = expenses
      .filter((e) => !have.has(e.id) && !skipped.has(e.id))
      .map((e) => {
        const old = before.get(e.id);
        if (!old) added++;
        if (e.pending) pending++;
        if (!old?.pending) return e;
        // Was pending: the bank's amount and state, the member's name and category.
        const next: MonthExpense = { ...e, name: old.name };
        delete next.category;
        return old.category ? { ...next, category: old.category } : next;
      });
    if (!fresh.length) continue;
    months.set(key, { ...month, expenses: [...month.expenses, ...fresh] });
  }

  const taps = [...months.values()].flatMap((m) => m.expenses.filter(isTapExpense));
  let resolved = 0;
  if (taps.length) {
    const matched = matchTaps(taps, [...byMonth.values()].flat().filter((e) => !skipped.has(e.id)));
    const categoryFor = new Map<string, string>();
    for (const tap of taps) {
      const bank = matched.get(tap.id);
      if (bank && tap.category) categoryFor.set(bank, tap.category);
    }
    const stale = (tap: MonthExpense) => !!today && (tap.date ?? "") >= from && tapAge(tap, today) >= TAP_KEEP_DAYS;
    for (const [key, month] of months) {
      if (!month.expenses.some((e) => isTapExpense(e) || categoryFor.has(e.id))) continue;
      const expenses = month.expenses
        .filter((e) => !isTapExpense(e) || !(matched.has(e.id) || stale(e)))
        .map((e) => (categoryFor.has(e.id) && !e.category ? { ...e, category: categoryFor.get(e.id) } : e));
      resolved += month.expenses.length - expenses.length;
      months.set(key, { ...month, expenses });
    }
  }
  return { budget: { ...budget, months: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)) }, added, pending, taps: resolved };
}

/** Ids of bank expenses that are in `before` but not in `after`, so a later sync doesn't bring them back. */
export function removedBankIds(before: MonthExpense[], after: MonthExpense[]): string[] {
  const kept = new Set(after.map((e) => e.id));
  return before.filter((e) => isBankExpense(e) && !kept.has(e.id)).map((e) => e.id);
}

/**
 * `synced` (what a sync made of the budget the page sent) applied to `current` (the page's budget by the time
 * the sync came back): the bank's expenses from `synced`, everything typed in from `current`, so an entry
 * made or removed while the sync ran isn't lost or brought back.
 */
export function withBankFrom(current: Budget, synced: Budget): Budget {
  const keys = [...new Set([...current.months, ...synced.months].map((m) => m.month))].sort();
  const skipped = new Set(current.bankSkipped);
  const months = keys.map((key) => {
    const mine = current.months.find((m) => m.month === key);
    const theirs = synced.months.find((m) => m.month === key);
    const base = mine ?? theirs!;
    return {
      ...base,
      expenses: [
        ...(mine?.expenses.filter((e) => !isBankExpense(e)) ?? []),
        ...(theirs ?? mine)!.expenses.filter((e) => isBankExpense(e) && !skipped.has(e.id)),
      ],
    };
  });
  return { ...current, months };
}
