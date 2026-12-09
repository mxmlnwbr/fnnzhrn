"use client";

import { useState } from "react";
import { type Budget, type BudgetMonth, type MonthExpense, parseAmount, planMonth } from "@/lib/budget";
import { isBankExpense, removedBankIds } from "@/lib/bank/import";
import { isTapExpense } from "@/lib/bank/tap";
import { DEFAULT_CYCLE_DAY, dailyBudget, MAX_CYCLE_DAY } from "@/lib/daily";
import { type BankSync, dateTime } from "./BankConnect";
import { buttonClass, Card, inputClass, primaryButtonClass } from "./ui";

type Kind = "income" | "expense";

const dayLabel = (date: string, today: string) =>
  date === today ? "heute" : new Date(`${date}T12:00:00`).toLocaleDateString("de-CH", { weekday: "short", day: "numeric", month: "short" });
const shortDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("de-CH", { day: "numeric", month: "short" });

// As far back as months are kept.
const OLDEST = -240;

/**
 * The Tagesbudget, only for the owner: one big number for what can still be spent today. Each day of the
 * cycle (from the start day, the 25th unless set otherwise) adds its share of what the plan leaves free;
 * Revolut's card payments and what's typed in with − come off, what's typed in with + goes on top. Earlier
 * cycles can be looked at with ‹.
 */
export function DailyBudget({
  budget,
  bank,
  format,
  onChange,
  onCycleDay,
}: {
  budget: Budget;
  bank: BankSync;
  format: (v: number) => string;
  onChange: (month: BudgetMonth, skipped: string[]) => void;
  onCycleDay: (day: number) => void;
}) {
  const [offset, setOffset] = useState(0);
  const d = dailyBudget(budget, new Date(), offset);
  const key = d.today.slice(0, 7);
  const month = budget.months.find((m) => m.month === key) ?? planMonth(budget, key);
  // A cycle before the first month in the budget has nothing to show.
  const oldest = budget.months[0]?.month ?? key;
  const [kind, setKind] = useState<Kind | null>(null);
  const [amount, setAmount] = useState("");
  const [name, setName] = useState("");
  const value = Math.abs(parseAmount(amount));

  const setExpenses = (expenses: MonthExpense[]) => onChange({ ...month, expenses }, removedBankIds(month.expenses, expenses));
  const remove = (id: string) => {
    const of = budget.months.find((m) => m.expenses.some((e) => e.id === id));
    if (!of) return;
    const expenses = of.expenses.filter((e) => e.id !== id);
    onChange({ ...of, expenses }, removedBankIds(of.expenses, expenses));
  };
  const add = () => {
    if (!kind || !value) return;
    const entry: MonthExpense = {
      id: crypto.randomUUID(),
      name: name.trim() || (kind === "income" ? "Einnahme" : "Ausgabe"),
      amount: kind === "income" ? -value : value,
      date: d.today,
    };
    setExpenses([...month.expenses, entry]);
    setKind(null);
    setAmount("");
    setName("");
  };
  const open = (k: Kind) => {
    setKind(kind === k ? null : k);
    setAmount("");
    setName("");
  };

  const round = "flex h-16 w-16 items-center justify-center rounded-full text-4xl leading-none font-light transition-colors";
  const negative = d.available < 0;

  return (
    // Room at the bottom, so the assistant's round button doesn't cover the last entry's ×.
    <div className="space-y-4 pb-20">
      <div className="flex items-center justify-between gap-2">
        <button
          className={buttonClass}
          disabled={offset <= OLDEST || d.cycle.start.slice(0, 7) <= oldest}
          onClick={() => setOffset(offset - 1)}
          aria-label="Zyklus davor"
        >
          ‹
        </button>
        <h2 className="text-base font-semibold tabular-nums">
          {shortDate(d.cycle.start)} – {shortDate(d.cycle.end)}
          {!d.past && <span className="ml-2 text-xs font-normal text-zinc-500">laufend</span>}
        </h2>
        <button className={buttonClass} disabled={offset >= 0} onClick={() => setOffset(offset + 1)} aria-label="Zyklus danach">
          ›
        </button>
      </div>

      <Card>
        <div className="flex flex-col items-center py-4 text-center">
          <div className="text-sm text-zinc-500">{d.past ? (negative ? "Überzogen am Ende" : "Übrig am Ende") : "Heute verfügbar"}</div>
          <div
            className={`mt-1 text-6xl font-extrabold tracking-tight tabular-nums sm:text-7xl ${negative ? "text-red-600 dark:text-red-400" : ""}`}
            aria-live="polite"
          >
            {format(d.past ? Math.abs(d.available) : d.available)}
          </div>
          <div className="mt-2 text-sm text-zinc-500 tabular-nums">
            {format(d.perDay)} pro Tag · {d.past ? `${d.cycle.days} Tage` : `Tag ${d.day} von ${d.cycle.days}`}
          </div>

          {!d.past && (
            <>
          <div className="mt-6 flex w-full max-w-xs items-center justify-between">
            <button
              className={`${round} ${kind === "income" ? "bg-emerald-600 text-white" : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-400"}`}
              aria-label="Einnahme eintragen"
              aria-pressed={kind === "income"}
              onClick={() => open("income")}
            >
              +
            </button>
            <button
              className={`${round} ${kind === "expense" ? "bg-red-600 text-white" : "bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-950 dark:text-red-400"}`}
              aria-label="Ausgabe eintragen"
              aria-pressed={kind === "expense"}
              onClick={() => open("expense")}
            >
              −
            </button>
          </div>

          {kind && (
            <form
              className="mt-4 grid w-full max-w-xs grid-cols-[1fr_auto] gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                add();
              }}
            >
              <input
                className={`${inputClass} text-right text-lg tabular-nums`}
                aria-label={kind === "income" ? "Betrag der Einnahme" : "Betrag der Ausgabe"}
                inputMode="decimal"
                placeholder="0.00"
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <button type="submit" className={primaryButtonClass} disabled={!value}>
                {kind === "income" ? "+ Eintragen" : "− Eintragen"}
              </button>
              <input
                className={`${inputClass} col-span-2`}
                aria-label="Wofür"
                placeholder={kind === "income" ? "Wofür (optional), z. B. Twint von Anna" : "Wofür (optional), z. B. Kaffee"}
                maxLength={200}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </form>
          )}

          <BankLine bank={bank} />
            </>
          )}
        </div>
      </Card>

      <Card title={d.past ? "In diesem Zyklus" : "Diesen Zyklus"}>
        <div className="-mt-1 mb-3 grid grid-cols-3 gap-2 text-center text-xs text-zinc-500 tabular-nums">
          <div>
            <div>frei im Zyklus</div>
            <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{format(d.free)}</div>
          </div>
          <div>
            <div>{d.past ? "verteilt" : "bis heute"}</div>
            <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{format(d.allowance)}</div>
          </div>
          <div>
            <div>ausgegeben</div>
            <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{format(d.spent)}</div>
          </div>
        </div>
        {d.entries.length === 0 ? (
          <p className="text-sm text-zinc-500">Nichts in diesem Zyklus.</p>
        ) : (
          <ul className="divide-y divide-zinc-100 border-t border-zinc-200 text-sm dark:divide-zinc-800 dark:border-zinc-800">
            {d.entries.map((e) => (
              <li key={e.id} className="flex items-center gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate">{e.name || "Eintrag"}</div>
                  <div className="truncate text-xs text-zinc-500">
                    {e.date ? dayLabel(e.date, d.today) : "ohne Datum"}
                    {isTapExpense(e) ? " · Apple Pay" : isBankExpense(e) ? " · Revolut" : " · von Hand"}
                    {e.original && ` · ${e.original}`}
                    {e.pending && <span className="text-amber-600 dark:text-amber-500"> · ausstehend</span>}
                  </div>
                </div>
                <span className={`tabular-nums ${e.amount < 0 ? "text-emerald-600 dark:text-emerald-400" : ""}`}>
                  {e.amount < 0 ? `+ ${format(-e.amount)}` : `− ${format(e.amount)}`}
                </span>
                <button
                  className="rounded-md px-2 py-1 text-zinc-400 hover:bg-zinc-100 hover:text-red-600 dark:hover:bg-zinc-800"
                  aria-label={`${e.name || "Eintrag"} entfernen`}
                  onClick={() => remove(e.id)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <label className="mt-3 flex items-center justify-end gap-2 border-t border-zinc-200 pt-3 text-xs text-zinc-500 dark:border-zinc-800">
          Zyklus beginnt jeweils am
          <select
            className={`${inputClass} w-auto`}
            value={budget.cycleDay ?? DEFAULT_CYCLE_DAY}
            onChange={(e) => {
              onCycleDay(Number(e.target.value));
              setOffset(0);
            }}
          >
            {Array.from({ length: MAX_CYCLE_DAY }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}.
              </option>
            ))}
          </select>
        </label>
      </Card>
    </div>
  );
}

/** A small line under the buttons: when Revolut was last read, or what's needed to connect it. */
function BankLine({ bank }: { bank: BankSync }) {
  const { status, busy, message, sync, link } = bank;
  if (!status) return null;
  return (
    <div className="mt-6 text-xs text-zinc-500">
      {!status.connected ? (
        "Revolut ist nicht eingerichtet."
      ) : !status.linked ? (
        <button className={buttonClass} disabled={busy} onClick={link}>
          {busy ? "Weiterleiten …" : "Revolut freigeben"}
        </button>
      ) : (
        <button className="underline-offset-2 hover:underline" disabled={busy} onClick={sync}>
          {busy ? "Revolut wird abgeglichen …" : `Revolut · ${status.syncedAt ? `abgeglichen ${dateTime(status.syncedAt)}` : "noch nie abgeglichen"} · ↻`}
        </button>
      )}
      {message && <p className={`mt-1 ${message.error ? "text-red-600" : ""}`}>{message.text}</p>}
    </div>
  );
}
