import { type Budget, type BudgetMonth, budgetDate, type MonthExpense, planMonth } from "./budget";

/** The day a cycle starts on when the budget doesn't say: the 25th, when the salary usually comes in. */
export const DEFAULT_CYCLE_DAY = 25;

/** Up to the 28th, so every month has the day. */
export const MAX_CYCLE_DAY = 28;

/** One cycle: from the start day to the day before it a month later, both "YYYY-MM-DD". */
export interface Cycle {
  start: string;
  end: string;
  days: number;
}

const DAY = 86400_000;
const utc = (date: string) => Date.parse(`${date}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The cycle `today` falls in, or with `offset` -1, -2, … the ones before it. */
export function cycleOf(today: string, startDay: number, offset = 0): Cycle {
  const [year, month, day] = today.split("-").map(Number);
  // Months counted from year 0, so stepping back over a new year needs no special case.
  const index = year * 12 + (month - 1) - (day < startDay ? 1 : 0) + offset;
  const start = Date.UTC(Math.floor(index / 12), index % 12, startDay);
  const next = Date.UTC(Math.floor((index + 1) / 12), (index + 1) % 12, startDay);
  return { start: iso(start), end: iso(next - DAY), days: Math.round((next - start) / DAY) };
}

/** What's free in a month: income less fixed costs, the flexible budget and investments. */
export const monthFree = (m: BudgetMonth) => m.income - m.fixed.reduce((s, l) => s + l.amount, 0) - m.planned - m.invest;

/**
 * The Tagesbudget of one cycle: what the plan leaves free (Übersicht → Frei verfügbar), given out day by day.
 * Each day of the cycle adds its share; everything spent in the cycle (from Revolut or typed in) comes off,
 * and what's typed in as income (a negative expense) goes on top.
 */
export interface DailyBudget {
  /** "YYYY-MM-DD" in Switzerland. */
  today: string;
  cycle: Cycle;
  /** Whether the cycle is over; then `day` is its last. */
  past: boolean;
  /** The day of the cycle, from 1. */
  day: number;
  /** What's free for the whole cycle. */
  free: number;
  perDay: number;
  /** The days so far, today included. */
  allowance: number;
  /** Spent in the cycle, less income typed in. */
  spent: number;
  /** What can still be spent today; for a cycle that's over, what was left (or overspent) at its end. */
  available: number;
  /** The cycle's entries, the latest first. */
  entries: MonthExpense[];
}

export function dailyBudget(budget: Budget, now: Date, offset = 0): DailyBudget {
  const today = budgetDate(now);
  const cycle = cycleOf(today, budget.cycleDay ?? DEFAULT_CYCLE_DAY, offset);
  const past = cycle.end < today;
  // The running cycle follows the plan as it is now; one that's over keeps what its first month had.
  const startMonth = cycle.start.slice(0, 7);
  const base = past ? (budget.months.find((m) => m.month === startMonth) ?? planMonth(budget, startMonth)) : planMonth(budget, startMonth);
  const free = monthFree(base);
  const perDay = free / cycle.days;
  const day = past ? cycle.days : Math.round((utc(today) - utc(cycle.start)) / DAY) + 1;
  const allowance = perDay * day;
  // Entries typed in on the Monate page have no date; they count on the 1st of their month.
  const entries = budget.months
    .filter((m) => m.month >= startMonth && m.month <= cycle.end.slice(0, 7))
    .flatMap((m) => m.expenses.map((e) => ({ e, date: e.date ?? `${m.month}-01` })))
    .filter(({ date }) => date >= cycle.start && date <= cycle.end)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map(({ e }) => e);
  const spent = entries.reduce((s, e) => s + e.amount, 0);
  return { today, cycle, past, day, free, perDay, allowance, spent, available: allowance - spent, entries };
}

/** What's left today in rappen, to tell whether a change to the budget moves the Tagesbudget. */
export const availableToday = (budget: Budget | null, now: Date) => (budget ? Math.round(dailyBudget(budget, now).available * 100) : null);
