import { requireOwner } from "@/lib/auth";
import { budgetDate, normalizeBudget } from "@/lib/budget";
import { after } from "next/server";
import { loadStoredBudget, saveBudget } from "@/lib/budget-store";
import { type BankTransaction, EnableBankingError, listTransactions } from "@/lib/bank/enable-banking";
import { bankExpenses, mergeBankExpenses } from "@/lib/bank/import";
import { markSynced, loadConnection } from "@/lib/bank/store";
import { withStoredTaps } from "@/lib/bank/tap";
import { availableToday } from "@/lib/daily";
import { notifyBudgetChanged } from "@/lib/push";
import { fxSymbol } from "@/lib/currency";
import { getQuotes } from "@/lib/yahoo";

// Fetching a year of transactions for several accounts takes a few pages each.
export const maxDuration = 60;

const MAX_BYTES = 2_000_000;

/**
 * Brings the card payments and bills since the last sync (the first time: since 1 January) into the months of the budget
 * the page holds, saves it and sends it back. Body: `{ data: Budget, from?: "YYYY-MM-DD" }`. The page sends its
 * own budget, so changes it hasn't saved yet aren't lost. Sends `X-Push-Token` from the app, so that device isn't woken.
 */
export async function POST(request: Request) {
  const id = await requireOwner(request);
  if (id instanceof Response) return id;
  const text = await request.text();
  if (text.length > MAX_BYTES) return Response.json({ error: "Budget too large" }, { status: 413 });
  let body: { data?: unknown; from?: unknown };
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: "Invalid body" }, { status: 400 });
  }
  const stored = await loadStoredBudget(id);
  // Payments Apple Pay reported since the page loaded are matched with the bank's like the others.
  const budget = withStoredTaps(normalizeBudget(body.data), stored);
  const connection = await loadConnection(id);
  if (!connection?.sessionId || !connection.validUntil) return Response.json({ error: "Revolut ist noch nicht verbunden." }, { status: 400 });
  if (connection.validUntil.getTime() < Date.now()) return Response.json({ error: "Die Freigabe bei Revolut ist abgelaufen. Bitte neu verbinden.", expired: true }, { status: 400 });

  const now = new Date();
  const from =
    typeof body.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.from)
      ? body.from
      : connection.syncedAt
        ? budgetDate(new Date(connection.syncedAt.getTime() - 14 * 86400_000))
        : `${budgetDate(now).slice(0, 4)}-01-01`;

  let transactions: BankTransaction[];
  try {
    const psu = { ip: request.headers.get("x-forwarded-for")?.split(",")[0].trim() || undefined, userAgent: request.headers.get("user-agent") ?? undefined };
    transactions = (await Promise.all(connection.accounts.map((a) => listTransactions(connection.creds, a.uid, from, psu)))).flat();
  } catch (e) {
    if (e instanceof EnableBankingError && (e.status === 401 || e.status === 403 || e.status === 422))
      return Response.json({ error: `Revolut gibt die Daten nicht mehr frei: ${e.message}. Bitte neu verbinden.`, expired: true }, { status: 400 });
    return Response.json({ error: e instanceof EnableBankingError ? e.message : "Enable Banking ist gerade nicht erreichbar." }, { status: 502 });
  }

  const days = transactions.map((t) => t.booking_date || t.value_date || "").filter(Boolean).sort();
  const codes = Object.entries(
    transactions.reduce<Record<string, number>>((n, t) => {
      const k = `${t.credit_debit_indicator ?? "?"} ${t.bank_transaction_code?.code ?? "-"}`;
      return { ...n, [k]: (n[k] ?? 0) + 1 };
    }, {}),
  )
    .map(([k, n]) => `${k}: ${n}`)
    .join(", ");
  console.info(`bank sync: ${transactions.length} transactions from ${connection.accounts.length} accounts since ${from}, booked ${days[0] ?? "-"} to ${days.at(-1) ?? "-"} (${codes})`);

  // Today's rates; the bank's own rate isn't there for every currency.
  const foreign = [...new Set(transactions.map((t) => t.transaction_amount.currency))].filter((c) => c && c !== budget.currency);
  const quotes = await getQuotes(foreign.map((c) => fxSymbol(c, budget.currency))).catch(() => ({}) as Awaited<ReturnType<typeof getQuotes>>);
  const rates = Object.fromEntries(foreign.flatMap((c) => (quotes[fxSymbol(c, budget.currency)]?.price ? [[c, quotes[fxSymbol(c, budget.currency)].price]] : [])));

  const { byMonth, missingRate, skippedBills } = bankExpenses(transactions, { currency: budget.currency, rates, categories: budget.categories });
  if (skippedBills.length) console.info(`bank sync: bills left out: ${skippedBills.join("; ")}`);
  const merged = mergeBankExpenses(budget, byMonth, from, budgetDate(now));
  await saveBudget(id, merged.budget);
  await markSynced(id);
  // The other phones' widgets, when what's left today moved; the one asking has it already.
  if (availableToday(stored, now) !== availableToday(merged.budget, now)) after(() => notifyBudgetChanged(id, request.headers.get("x-push-token")));
  return Response.json({ data: merged.budget, added: merged.added, pending: merged.pending, from, missingRate: [...missingRate] });
}
