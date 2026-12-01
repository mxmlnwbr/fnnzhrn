import { type Budget, budgetDate, type MonthExpense, planMonth } from "./budget";

/**
 * The Tagesbudget: what's left of the month's income after the fixed costs, given out day by day. Each day
 * adds a day's share, and everything spent this month (from Revolut or typed in) comes off; what's typed in
 * as income (a negative expense) goes on top.
 */
export interface DailyBudget {
  /** "YYYY-MM-DD" in Switzerland. */
  today: string;
  /** The day of the month, from 1. */
  day: number;
  days: number;
  /** Income less fixed costs, for the whole month. */
  month: number;
  perDay: number;
  /** The days so far, today included. */
  allowance: number;
  /** Spent this month, less income typed in. */
  spent: number;
  /** What can still be spent today. */
  available: number;
  /** This month's entries, the latest first. */
  entries: MonthExpense[];
}

export function dailyBudget(budget: Budget, now: Date): DailyBudget {
  const today = budgetDate(now);
  const key = today.slice(0, 7);
  const m = budget.months.find((x) => x.month === key) ?? planMonth(budget, key);
  const [year, monthNumber, day] = today.split("-").map(Number);
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const month = m.income - m.fixed.reduce((s, l) => s + l.amount, 0);
  const perDay = month / days;
  const allowance = perDay * day;
  const spent = m.expenses.reduce((s, e) => s + e.amount, 0);
  // Undated entries were typed in on the Monate page; they sort as the oldest.
  const entries = [...m.expenses].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  return { today, day, days, month, perDay, allowance, spent, available: allowance - spent, entries };
}
