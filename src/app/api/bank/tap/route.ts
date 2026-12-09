import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { type MonthExpense, budgetDate, withSnapshots } from "@/lib/budget";
import { loadStoredBudget, saveBudget } from "@/lib/budget-store";
import { guessCategory } from "@/lib/bank/import";
import { shortcutTokenUser } from "@/lib/bank/shortcut-token";
import { parseTapAmount, TAP_PREFIX, withTap } from "@/lib/bank/tap";
import { formatMoney, fxSymbol } from "@/lib/currency";
import { dailyBudget } from "@/lib/daily";
import { notifyBudgetChanged } from "@/lib/push";
import { getQuotes } from "@/lib/yahoo";

/**
 * A payment reported the moment it's made, by the owner's iPhone Shortcuts automation «Transaktion» (runs when
 * the Revolut card is used with Apple Pay). Header `Authorization: Bearer fz_…` (the key from the app, Konto →
 * Apple Pay), body `{ amount: "CHF 12.50", merchant?: "Migros" }`. It goes into today's expenses as pending, the
 * phones are woken to update the widget, and the next Revolut sync replaces it with the bank's entry (tap.ts).
 * Answers `{ text }`, e.g. "Heute noch CHF 43.20", for the shortcut to show.
 */
export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ?? "";
  const userId = token ? await shortcutTokenUser(token) : null;
  if (!userId) return Response.json({ error: "Unbekannter Schlüssel" }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { amount?: unknown; merchant?: unknown; currency?: unknown };
  const parsed = typeof body.amount === "number" ? { amount: Math.abs(body.amount) } : parseTapAmount(String(body.amount ?? ""));
  if (!parsed?.amount) return Response.json({ error: "Kein Betrag" }, { status: 400 });

  const stored = await loadStoredBudget(userId);
  if (!stored) return Response.json({ error: "Finanzen ist noch nicht eingerichtet." }, { status: 400 });
  const now = new Date();
  const currency = (typeof body.currency === "string" && /^[A-Z]{3}$/.test(body.currency) ? body.currency : undefined) ?? ("currency" in parsed ? parsed.currency : undefined) ?? stored.currency;
  let amount = parsed.amount;
  if (currency !== stored.currency) {
    const quotes = await getQuotes([fxSymbol(currency, stored.currency)]).catch(() => ({}) as Awaited<ReturnType<typeof getQuotes>>);
    const rate = quotes[fxSymbol(currency, stored.currency)]?.price;
    if (!rate) return Response.json({ error: `Kein Kurs für ${currency}` }, { status: 502 });
    amount = parsed.amount * rate;
  }
  const name = (typeof body.merchant === "string" ? body.merchant.trim() : "").slice(0, 200) || "Apple Pay";
  const category = guessCategory(name, stored.categories);
  const tap: MonthExpense = {
    id: `${TAP_PREFIX}${randomUUID()}`,
    name,
    amount: Math.round(amount * 100) / 100,
    date: budgetDate(now),
    pending: true,
    ...(currency !== stored.currency ? { original: `${parsed.amount.toFixed(2)} ${currency}` } : {}),
    ...(category ? { category } : {}),
  };
  const budget = withSnapshots(withTap(stored, tap), now);
  await saveBudget(userId, budget);
  after(() => notifyBudgetChanged(userId));
  const d = dailyBudget(budget, now);
  return Response.json({ ok: true, text: `${d.available < 0 ? "Heute überzogen um" : "Heute noch"} ${formatMoney(Math.abs(d.available), budget.currency)}` });
}
