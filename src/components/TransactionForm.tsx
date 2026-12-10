"use client";

import { useEffect, useRef, useState } from "react";
import { BASE_CURRENCIES } from "@/lib/currency";
import { noticeFields, type NoticeResult } from "@/lib/notice-fill";
import { isImported } from "@/lib/swissquote";
import type { Transaction, TransactionType } from "@/lib/types";
import { buttonClass, Card, inputClass, primaryButtonClass } from "./ui";

interface SearchResult {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
}

const today = () => new Date().toISOString().slice(0, 10);

const text = (n: number | undefined) => (n ? String(n) : "");

/**
 * Adds a transaction, or edits one when `editing` is given (remount it with a `key` per transaction).
 * @param currency base currency, the default for custody fees
 */
export function TransactionForm({
  onAdd,
  currency,
  editing,
  onCancel,
}: {
  /** Called with the new transaction, or the edited one under its original id. */
  onAdd: (t: Transaction) => void;
  currency: string;
  editing?: Transaction;
  onCancel?: () => void;
}) {
  const [symbol, setSymbol] = useState(editing?.symbol ?? "");
  const [feeCurrency, setFeeCurrency] = useState(editing?.currency ?? currency);
  const [type, setType] = useState<TransactionType>(editing?.type ?? "buy");
  const [date, setDate] = useState(editing?.date ?? today);
  const [quantity, setQuantity] = useState(text(editing?.quantity));
  // A buy or sell can be free (e.g. shares from a spin-off), so an edited 0 price shows as 0.
  const [price, setPrice] = useState(editing ? String(editing.price) : "");
  const [fees, setFees] = useState(text(editing?.fees));
  const root = useRef<HTMLDivElement>(null);

  // The form sits away from the list, so bring it into view when editing starts.
  const editingId = editing?.id;
  useEffect(() => {
    if (editingId) root.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [editingId]);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [showResults, setShowResults] = useState(false);
  /** Reading an uploaded notice: busy, what it filled in (to check), or why it failed. */
  const [notice, setNotice] = useState<{ busy?: boolean; filled?: ReturnType<typeof noticeFields>; error?: string } | null>(null);

  /** Sends a notice (PDF or screenshot) to be read, and fills the form with what it says; saving stays with the user. */
  async function readNotice(file: File) {
    setNotice({ busy: true });
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/notice", { method: "POST", body });
      const data = (await res.json().catch(() => ({}))) as NoticeResult & { error?: string };
      if (!res.ok) throw new Error(data.error ?? `Fehler ${res.status}`);
      const filled = noticeFields(data);
      const f = filled.fields;
      setType(f.type);
      setSymbol(f.symbol);
      setShowResults(false);
      if (f.date) setDate(f.date);
      setQuantity(text(f.quantity));
      setPrice(f.price === undefined ? "" : String(f.price));
      setFees(text(f.fees));
      setNotice({ filled });
    } catch (error) {
      setNotice({ error: (error as Error).message });
    }
  }

  useEffect(() => {
    const q = symbol.trim();
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d) => Array.isArray(d) && setResults(d))
        .catch(() => {});
    }, 250);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [symbol]);

  const isDividend = type === "dividend";
  /** A custody fee belongs to the account, so it has an amount and currency but no symbol. */
  const isFee = type === "fee";
  const code = feeCurrency.trim().toUpperCase();
  const amountOk = isDividend || isFee ? Number(price) > 0 : price.trim() !== "" && Number(price) >= 0;
  const valid =
    date &&
    amountOk &&
    (isFee ? /^[A-Z]{3}$/.test(code) : symbol.trim() && (isDividend || Number(quantity) > 0));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    // An edit keeps the id (and note); fields that don't apply to the new type are reset.
    const base = editing ? { ...editing, currency: undefined } : { id: crypto.randomUUID() };
    if (isFee) {
      onAdd({ ...base, symbol: "", type, date, quantity: 0, price: Number(price), fees: 0, currency: code });
      setPrice("");
      return;
    }
    onAdd({
      ...base,
      symbol: symbol.trim().toUpperCase(),
      type,
      date,
      quantity: isDividend ? 0 : Number(quantity),
      price: Number(price),
      fees: Number(fees) || 0,
    });
    setQuantity("");
    setPrice("");
    setFees("");
  }

  return (
    <div ref={root}>
      <Card title={editing ? "Transaktion bearbeiten" : "Transaktion erfassen"}>
        <form onSubmit={submit} className="grid grid-cols-2 gap-3">
          {!editing && (
            <div className="col-span-2 space-y-2">
              <label className={`${buttonClass} flex w-full cursor-pointer justify-center ${notice?.busy ? "opacity-60" : ""}`}>
                {notice?.busy ? "Beleg wird gelesen …" : "Aus Beleg ausfüllen (PDF oder Screenshot)"}
                <input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  className="sr-only"
                  disabled={notice?.busy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void readNotice(file);
                  }}
                />
              </label>
              {notice?.filled && (
                <p className="rounded-md bg-sky-50 px-2 py-1.5 text-xs text-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
                  Aus dem Beleg ausgefüllt{notice.filled.source ? ` (${notice.filled.source})` : ""}. Bitte prüfen und dann erfassen.
                  {notice.filled.missing.length > 0 && ` Nicht gefunden: ${notice.filled.missing.join(", ")}.`}
                  {notice.filled.currency && ` Beträge in ${notice.filled.currency}.`}
                </p>
              )}
              {notice?.error && (
                <p className="rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">{notice.error}</p>
              )}
            </div>
          )}
          {!isFee && (
            <label className="relative col-span-2 text-xs text-zinc-500">
              Symbol (Yahoo-Ticker, z. B. NESN.SW, AAPL)
              <input
                className={`${inputClass} mt-1 uppercase placeholder:normal-case`}
                value={symbol}
                onChange={(e) => {
                  setSymbol(e.target.value);
                  setShowResults(true);
                }}
                onBlur={() => setTimeout(() => setShowResults(false), 150)}
                placeholder="Name oder Ticker suchen"
                autoComplete="off"
              />
              {showResults && symbol.trim().length >= 2 && results.length > 0 && (
                <ul className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-md border border-zinc-200 bg-white text-sm text-zinc-900 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
                  {results.map((r) => (
                    <li key={r.symbol}>
                      <button
                        type="button"
                        className="flex w-full justify-between gap-2 px-2 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        onMouseDown={() => {
                          setSymbol(r.symbol);
                          setShowResults(false);
                        }}
                      >
                        <span className="truncate">
                          <span className="font-medium">{r.symbol}</span> <span className="text-zinc-500">{r.name}</span>
                        </span>
                        <span className="shrink-0 text-xs text-zinc-500">{r.exchange}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </label>
          )}
          <label className="text-xs text-zinc-500">
            Art
            <select className={`${inputClass} mt-1`} value={type} onChange={(e) => setType(e.target.value as TransactionType)}>
              <option value="buy">Kauf</option>
              <option value="sell">Verkauf</option>
              <option value="dividend">Dividende</option>
              <option value="fee">Depotgebühr</option>
            </select>
          </label>
          <label className="text-xs text-zinc-500">
            Datum
            <input type="date" className={`${inputClass} mt-1`} value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </label>
          {!isDividend && !isFee && (
            <label className="text-xs text-zinc-500">
              Anzahl
              <input type="number" step="any" min="0" className={`${inputClass} mt-1`} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </label>
          )}
          <label className={`text-xs text-zinc-500 ${isDividend ? "col-span-1" : ""}`}>
            {isDividend || isFee ? "Gesamtbetrag" : "Kurs pro Aktie"}
            <input type="number" step="any" min="0" className={`${inputClass} mt-1`} value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
          {isFee ? (
            <label className="text-xs text-zinc-500">
              Währung
              <input
                className={`${inputClass} mt-1 uppercase`}
                value={feeCurrency}
                onChange={(e) => setFeeCurrency(e.target.value)}
                list="fee-currencies"
                maxLength={3}
              />
              <datalist id="fee-currencies">
                {BASE_CURRENCIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
          ) : (
            <label className="text-xs text-zinc-500">
              {isDividend ? "Verrechnungssteuer" : "Gebühren"}
              <input type="number" step="any" min="0" className={`${inputClass} mt-1`} value={fees} onChange={(e) => setFees(e.target.value)} />
            </label>
          )}
          <p className="col-span-2 text-xs text-zinc-500">
            {isFee ? "Was die Bank für das Depot verrechnet hat, z. B. die jährliche Depotgebühr." : "Beträge in der Handelswährung der Aktie."}
          </p>
          {editing && isImported(editing) && (
            <p className="col-span-2 rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
              Diese Transaktion stammt aus einem Import. Importierst du die Datei erneut, wird deine Änderung durch das Original ersetzt.
            </p>
          )}
          {editing ? (
            <div className="col-span-2 flex gap-2">
              <button type="button" className={`${buttonClass} flex-1`} onClick={onCancel}>
                Abbrechen
              </button>
              <button type="submit" disabled={!valid} className={`${primaryButtonClass} flex-1`}>
                Änderungen speichern
              </button>
            </div>
          ) : (
            <button type="submit" disabled={!valid} className={`${primaryButtonClass} col-span-2`}>
              {{ buy: "Kauf erfassen", sell: "Verkauf erfassen", dividend: "Dividende erfassen", fee: "Depotgebühr erfassen" }[type]}
            </button>
          )}
        </form>
      </Card>
    </div>
  );
}
