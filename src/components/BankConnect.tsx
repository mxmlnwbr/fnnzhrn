"use client";

import { useEffect, useRef, useState } from "react";
import type { Budget } from "@/lib/budget";
import { Card, primaryButtonClass } from "./ui";

export interface BankStatus {
  connected: boolean;
  linked: boolean;
  accounts: { currency?: string; iban?: string }[];
  validUntil?: string;
  syncedAt?: string;
  callbackUrl: string;
}

const date = (iso: string) => new Date(iso).toLocaleDateString("de-CH", { day: "numeric", month: "long", year: "numeric" });
export const dateTime = (iso: string) => new Date(iso).toLocaleString("de-CH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

async function send(method: string, url: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Fehler ${res.status}`);
  return data;
}

// Banks count how often an app reads; while the page is open, every few minutes is plenty.
const AUTO_EVERY = 3 * 60_000;

/**
 * The owner's Revolut connection: its status, and syncing the card payments and bills into the months. `budget` is sent
 * along on sync, so unsaved changes aren't lost. With `auto`, it syncs when the page opens, when it comes back
 * to the front and every few minutes while it's open, so a payment shows up soon after it was made. Does
 * nothing unless `enabled` (for everyone but the owner).
 */
export function useBankSync(budget: Budget, onSynced: (budget: Budget) => void, { enabled = true, auto = false } = {}) {
  const [status, setStatus] = useState<BankStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const budgetRef = useRef(budget);
  const onSyncedRef = useRef(onSynced);
  useEffect(() => {
    budgetRef.current = budget;
    onSyncedRef.current = onSynced;
  });

  // One sync at a time: two at once would each merge into the same budget, and the slower one would win.
  const syncing = useRef(false);
  const lastSync = useRef(0);
  const sync = async (quiet = false) => {
    if (syncing.current) return;
    syncing.current = true;
    lastSync.current = Date.now();
    setBusy(true);
    if (!quiet) setMessage(null);
    try {
      const res = await send("POST", "/api/bank/sync", { data: budgetRef.current });
      onSyncedRef.current(res.data);
      const missing = res.missingRate?.length ? ` Ohne Kurs übersprungen: ${res.missingRate.join(", ")}.` : "";
      const open = res.pending ? ` ${res.pending} davon noch ausstehend.` : "";
      if (!quiet || res.added || missing)
        setMessage({ text: res.added ? `${res.added} neue Zahlungen übernommen.${open}${missing}` : `Nichts Neues seit dem letzten Abgleich.${open}${missing}` });
      setStatus(await send("GET", "/api/bank"));
    } catch (e) {
      setMessage({ text: (e as Error).message, error: true });
    } finally {
      syncing.current = false;
      setBusy(false);
    }
  };
  const syncRef = useRef(sync);
  useEffect(() => {
    syncRef.current = sync;
  });

  useEffect(() => {
    if (!enabled) return;
    // Back from Revolut: say how it went, tidy the address, and fetch the payments right away.
    const params = new URLSearchParams(window.location.search);
    const result = params.get("bank");
    if (result) window.history.replaceState(null, "", window.location.pathname);
    send("GET", "/api/bank")
      .then((s: BankStatus) => {
        setStatus(s);
        if (result === "error") setMessage({ text: params.get("reason") || "Die Verbindung mit Revolut hat nicht geklappt.", error: true });
        if (s.linked && (result === "linked" || auto)) void syncRef.current(result !== "linked");
      })
      .catch((e) => setMessage({ text: (e as Error).message, error: true }));
  }, [enabled, auto]);

  useEffect(() => {
    if (!auto || !status?.linked) return;
    const maybe = () => {
      if (document.visibilityState === "visible" && Date.now() - lastSync.current > AUTO_EVERY) void syncRef.current(true);
    };
    const timer = setInterval(maybe, 30_000);
    document.addEventListener("visibilitychange", maybe);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", maybe);
    };
  }, [auto, status?.linked]);

  const link = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const { url } = await send("POST", "/api/bank", {});
      window.location.assign(url);
    } catch (e) {
      setMessage({ text: (e as Error).message, error: true });
      setBusy(false);
    }
  };

  const disconnect = async () => {
    if (!confirm("Revolut trennen? Die Freigabe wird beendet. Übernommene Ausgaben bleiben.")) return;
    setBusy(true);
    try {
      setStatus(await send("DELETE", "/api/bank"));
      setMessage(null);
    } catch (e) {
      setMessage({ text: (e as Error).message, error: true });
    } finally {
      setBusy(false);
    }
  };

  return { status, busy, message, sync: () => sync(), link, disconnect };
}

export type BankSync = ReturnType<typeof useBankSync>;

/** The Revolut card on the Monate page; only the owner sees it. */
export function BankConnect({ bank }: { bank: BankSync }) {
  const { status, busy, message, sync, link, disconnect } = bank;
  if (!status) return null;
  const note = message && <p className={`mt-2 text-sm ${message.error ? "text-red-600" : "text-zinc-600 dark:text-zinc-400"}`}>{message.text}</p>;

  if (!status.connected)
    return (
      <Card title="Revolut">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Die Enable-Banking-App fehlt: <code className="text-xs">ENABLE_BANKING_APP_ID</code> und <code className="text-xs">ENABLE_BANKING_PRIVATE_KEY</code> in der Umgebung
          setzen (siehe README).
        </p>
      </Card>
    );

  if (!status.linked)
    return (
      <Card title="Revolut">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {status.validUntil ? `Die Freigabe ist am ${date(status.validUntil)} abgelaufen.` : "Noch nicht mit Revolut verbunden."} Gib bei Revolut frei, dass fnnzhrn deine
          Zahlungen lesen darf.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button className={primaryButtonClass} disabled={busy} onClick={link}>
            {busy ? "Weiterleiten …" : "Bei Revolut freigeben"}
          </button>
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          Revolut schickt dich danach zurück auf {status.callbackUrl}. Diese Adresse muss in der Enable-Banking-App unter «Allowed redirect URLs» stehen.
        </p>
        {note}
      </Card>
    );

  return (
    <Card
      title="Revolut"
      hint="Kartenzahlungen, Bargeldbezüge und Rechnungen (Überweisungen, Lastschriften) kommen als Ausgaben in ihren Monat, Rückerstattungen werden abgezogen. Noch nicht verbuchte Zahlungen sind als «ausstehend» markiert und werden beim nächsten Abgleich aktualisiert. Aufladungen, Umtausch und Überweisungen an dich selbst bleiben weg. Eine Rechnung, deren Betrag einem Fixkosten-Posten entspricht (z. B. die Miete), bleibt ebenfalls weg, damit sie nicht doppelt zählt. Fremdwährungen werden zum heutigen Kurs umgerechnet. Was du entfernst, kommt beim nächsten Abgleich nicht wieder."
      action={
        <button className={primaryButtonClass} disabled={busy} onClick={sync}>
          {busy ? "Abgleichen …" : "Abgleichen"}
        </button>
      }
    >
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {status.accounts.map((a) => a.currency).filter(Boolean).join(", ") || "Konten"} verbunden
        {status.syncedAt ? ` · zuletzt abgeglichen ${dateTime(status.syncedAt)}` : " · noch nie abgeglichen"}
        {status.validUntil && ` · Freigabe bis ${date(status.validUntil)}`}
      </p>
      <div className="mt-2 flex flex-wrap gap-x-3 text-xs">
        <button className="text-zinc-500 underline-offset-2 hover:underline" disabled={busy} onClick={link}>
          Freigabe erneuern
        </button>
        <button className="text-zinc-500 underline-offset-2 hover:underline" disabled={busy} onClick={disconnect}>
          Trennen
        </button>
      </div>
      {note}
    </Card>
  );
}
