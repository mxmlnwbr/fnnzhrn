import { type Budget, type MonthExpense, planMonth } from "../budget";

/**
 * Payments reported the moment they happen, by an iPhone Shortcuts automation that runs when the Revolut card is
 * used with Apple Pay (see /api/bank/tap). They count right away and stand in for the bank's own entry until a
 * Revolut sync brings it; mergeBankExpenses then drops them. Their ids start with the bank's prefix (BANK_PREFIX
 * in import.ts), so the app and the website treat them like the bank's expenses: a sync's result wins, and a
 * removed one stays out.
 */
export const TAP_PREFIX = "bank:tap:";

export const isTapExpense = (e: Pick<MonthExpense, "id">) => e.id.startsWith(TAP_PREFIX);

const SYMBOLS: Record<string, string> = { "€": "EUR", $: "USD", "£": "GBP", "¥": "JPY", Fr: "CHF", "Fr.": "CHF", SFr: "CHF", "SFr.": "CHF" };

/**
 * An amount as Shortcuts writes it, e.g. "CHF 12.50", "12,50 €", "CHF 1’234.50" or "-4.20": the number and,
 * when it says one, the currency. Null when there's no number in it.
 */
export function parseTapAmount(text: string): { amount: number; currency?: string } | null {
  const raw = text.trim();
  const code = raw.match(/\b[A-Z]{3}\b/)?.[0];
  const symbol = Object.keys(SYMBOLS)
    .sort((a, b) => b.length - a.length)
    .find((s) => raw.includes(s));
  const number = raw.match(/-?\d[\d'’\s.,]*/)?.[0];
  if (!number) return null;
  let digits = number.replace(/['’\s]/g, "");
  // "1.234,50" and "1,234.50": the last separator is the decimal one, if two digits or fewer follow it.
  const last = Math.max(digits.lastIndexOf("."), digits.lastIndexOf(","));
  if (last >= 0 && digits.length - last - 1 <= 2) digits = `${digits.slice(0, last).replace(/[.,]/g, "")}.${digits.slice(last + 1)}`;
  else digits = digits.replace(/[.,]/g, "");
  const amount = Math.abs(Number(digits));
  if (!Number.isFinite(amount) || amount === 0) return null;
  const currency = code ?? (symbol ? SYMBOLS[symbol] : undefined);
  return currency ? { amount, currency } : { amount };
}

const DAY = 86400_000;
const days = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);

/** How far the bank's amount may differ from what Apple Pay showed: a few rappen, or 3 % for other currencies. */
const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.05, Math.abs(b) * 0.03);

/**
 * Which of the bank's `expenses` each tap in `taps` is: one booked on the tap's day or up to three days later, for
 * about the same amount, the nearest day first. Each bank expense stands for one tap at most. Answers the tap's
 * id → the bank expense's id.
 */
export function matchTaps(taps: MonthExpense[], expenses: MonthExpense[]): Map<string, string> {
  const used = new Set<string>();
  const matched = new Map<string, string>();
  for (const tap of [...taps].sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""))) {
    if (!tap.date) continue;
    const best = expenses
      .filter((e) => !used.has(e.id) && !isTapExpense(e) && e.date && e.amount > 0 && close(e.amount, tap.amount))
      .map((e) => ({ e, gap: days(tap.date!, e.date!) }))
      .filter(({ gap }) => gap >= 0 && gap <= 3)
      .sort((a, b) => a.gap - b.gap || Math.abs(a.e.amount - tap.amount) - Math.abs(b.e.amount - tap.amount))[0];
    if (!best) continue;
    used.add(best.e.id);
    matched.set(tap.id, best.e.id);
  }
  return matched;
}

/** A tap that no sync has matched for this many days is dropped once a sync covers its day: by then the bank has it, under another amount. */
export const TAP_KEEP_DAYS = 5;

export const tapAge = (tap: MonthExpense, today: string) => (tap.date ? days(tap.date, today) : 0);

/**
 * `incoming` (a budget a page or the app is saving) with the taps `stored` has and it doesn't: a payment reported
 * while the page was open isn't lost when the page saves what it had. Those it removed (in `bankSkipped`) stay out.
 */
export function withStoredTaps(incoming: Budget, stored: Budget | null): Budget {
  if (!stored) return incoming;
  const have = new Set(incoming.months.flatMap((m) => m.expenses.map((e) => e.id)));
  const skipped = new Set(incoming.bankSkipped ?? []);
  const missing = stored.months.flatMap((m) => m.expenses.filter((e) => isTapExpense(e) && !have.has(e.id) && !skipped.has(e.id)).map((e) => ({ e, month: m.month })));
  if (!missing.length) return incoming;
  const months = new Map(incoming.months.map((m) => [m.month, m]));
  for (const { e, month: key } of missing) {
    const month = months.get(key) ?? planMonth(incoming, key);
    months.set(key, { ...month, expenses: [...month.expenses, e] });
  }
  return { ...incoming, months: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)) };
}

/** Adds `tap` to the month of its date. */
export function withTap(budget: Budget, tap: MonthExpense): Budget {
  const key = (tap.date ?? "").slice(0, 7);
  const month = budget.months.find((m) => m.month === key) ?? planMonth(budget, key);
  return {
    ...budget,
    months: [...budget.months.filter((m) => m.month !== key), { ...month, expenses: [...month.expenses, tap] }].sort((a, b) => a.month.localeCompare(b.month)),
  };
}
