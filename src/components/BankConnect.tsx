"use client";

import { useEffect, useRef, useState } from "react";
import type { Budget } from "@/lib/budget";
import { buttonClass, Card, inputClass, primaryButtonClass } from "./ui";

interface Status {
  connected: boolean;
  appId?: string;
  country?: string;
  linked: boolean;
  accounts: { currency?: string; iban?: string }[];
  validUntil?: string;
  syncedAt?: string;
  callbackUrl: string;
}

// Revolut's customers in Switzerland and most of the EU bank with Revolut Bank UAB in Lithuania.
const COUNTRIES = ["LT", "DE", "AT", "FR", "IT", "ES", "NL", "BE", "IE", "PT", "PL"];

const date = (iso: string) => new Date(iso).toLocaleDateString("de-CH", { day: "numeric", month: "long", year: "numeric" });
const dateTime = (iso: string) => new Date(iso).toLocaleString("de-CH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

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

/**
 * Brings the card payments of the member's Revolut account into the months, through their own Enable Banking
 * app (see README → Finanzen → Revolut). `budget` is sent along on sync, so unsaved changes aren't lost.
 */
export function BankConnect({ budget, onSynced }: { budget: Budget; onSynced: (budget: Budget) => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [setup, setSetup] = useState(false);
  const budgetRef = useRef(budget);
  useEffect(() => {
    budgetRef.current = budget;
  }, [budget]);

  // One sync at a time: two at once would each merge into the same budget, and the slower one would win.
  const syncing = useRef(false);
  const sync = async () => {
    if (syncing.current) return;
    syncing.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const res = await send("POST", "/api/bank/sync", { data: budgetRef.current });
      onSynced(res.data);
      const missing = res.missingRate?.length ? ` Ohne Kurs übersprungen: ${res.missingRate.join(", ")}.` : "";
      const open = res.pending ? ` ${res.pending} davon noch ausstehend.` : "";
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
    // Back from Revolut: say how it went, tidy the address, and fetch the payments right away.
    const params = new URLSearchParams(window.location.search);
    const result = params.get("bank");
    if (result) window.history.replaceState(null, "", window.location.pathname);
    send("GET", "/api/bank")
      .then((s: Status) => {
        setStatus(s);
        if (result === "error") setMessage({ text: params.get("reason") || "Die Verbindung mit Revolut hat nicht geklappt.", error: true });
        if (result === "linked" && s.linked) void syncRef.current();
      })
      .catch((e) => setMessage({ text: (e as Error).message, error: true }));
  }, []);

  const link = async (country?: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const { url } = await send("POST", "/api/bank", country ? { country } : {});
      window.location.assign(url);
    } catch (e) {
      setMessage({ text: (e as Error).message, error: true });
      setBusy(false);
    }
  };

  const disconnect = async () => {
    if (!confirm("Revolut trennen? Die Enable-Banking-App und ihr Schlüssel werden hier gelöscht. Übernommene Ausgaben bleiben.")) return;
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

  if (!status) return null;
  const note = message && <p className={`mt-2 text-sm ${message.error ? "text-red-600" : "text-zinc-600 dark:text-zinc-400"}`}>{message.text}</p>;

  if (!status.connected || setup)
    return (
      <Card title="Revolut verbinden">
        <SetupForm
          callbackUrl={status.callbackUrl}
          onCancel={status.connected ? () => setSetup(false) : undefined}
          onConnected={(s) => {
            setStatus(s);
            setSetup(false);
            setMessage(null);
          }}
        />
      </Card>
    );

  if (!status.linked)
    return (
      <Card title="Revolut">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {status.validUntil ? `Die Freigabe ist am ${date(status.validUntil)} abgelaufen.` : "Deine Enable-Banking-App ist verbunden."} Gib jetzt bei Revolut frei, dass fnnzhrn deine
          Zahlungen lesen darf.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button className={primaryButtonClass} disabled={busy} onClick={() => link()}>
            {busy ? "Weiterleiten …" : "Bei Revolut freigeben"}
          </button>
          <button className={buttonClass} disabled={busy} onClick={() => setSetup(true)}>
            Andere App
          </button>
          <button className={buttonClass} disabled={busy} onClick={disconnect}>
            Trennen
          </button>
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          Revolut schickt dich danach zurück auf {status.callbackUrl}. Diese Adresse muss in deiner App unter «Allowed redirect URLs» stehen.
        </p>
        {note}
      </Card>
    );

  return (
    <Card
      title="Revolut"
      hint="Kartenzahlungen und Bargeldbezüge kommen als Ausgaben in ihren Monat, Rückerstattungen werden abgezogen. Noch nicht verbuchte Zahlungen sind als «ausstehend» markiert und werden beim nächsten Abgleich aktualisiert. Aufladungen, Umtausch und Überweisungen bleiben weg, damit z. B. die Miete nicht doppelt zählt. Fremdwährungen werden zum heutigen Kurs umgerechnet. Was du entfernst, kommt beim nächsten Abgleich nicht wieder."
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
        <button className="text-zinc-500 underline-offset-2 hover:underline" disabled={busy} onClick={() => link()}>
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

function SetupForm({ callbackUrl, onConnected, onCancel }: { callbackUrl: string; onConnected: (s: Status) => void; onCancel?: () => void }) {
  const [appId, setAppId] = useState("");
  const [privateKey, setPrivateKey] = useState("");
  const [country, setCountry] = useState("LT");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    setPrivateKey(await file.text());
    // Enable Banking names the file after the app.
    const id = file.name.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0];
    if (id && !appId) setAppId(id);
  };

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      onConnected(await send("PUT", "/api/bank", { appId, privateKey, country }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="-mt-2 mb-3 text-xs text-zinc-500">
        Deine Kartenzahlungen kommen dann von selbst in die Monate. Das läuft über deine eigene, kostenlose App bei Enable Banking, einem in Finnland
        regulierten Open-Banking-Anbieter. Sie kann nur lesen, nie zahlen.
      </p>
      <ol className="mb-4 list-decimal space-y-1.5 pl-5 text-sm text-zinc-700 dark:text-zinc-300">
        <li>
          Konto auf{" "}
          <a className="underline" href="https://enablebanking.com/sign-in/" target="_blank" rel="noreferrer">
            enablebanking.com
          </a>{" "}
          erstellen und unter <b>API applications</b> eine App anlegen: <b>Production</b>, Schlüssel <b>im Browser erzeugen</b>.
        </li>
        <li>
          Bei <b>Allowed redirect URLs</b> eintragen: <code className="rounded bg-zinc-100 px-1 text-xs break-all dark:bg-zinc-800">{callbackUrl}</code>. Name, Beschreibung und die
          URLs zu Datenschutz und Nutzungsbedingungen sind frei wählbar.
        </li>
        <li>
          <b>Register</b> lädt eine <code className="text-xs">.pem</code>-Datei herunter. Dann bei der App Land <b>Lithuania</b>, Bank <b>Revolut</b>, Typ <b>Personal</b> wählen und{" "}
          <b>Link</b>: so wird die App für deine eigenen Konten freigeschaltet.
        </li>
        <li>Hier die .pem-Datei wählen. Die App-ID steht im Dateinamen.</li>
      </ol>
      <form
        className="grid gap-2 sm:grid-cols-[1fr_6rem]"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <input className={`${inputClass} sm:col-span-2`} type="file" accept=".pem,application/x-pem-file,text/plain" aria-label=".pem-Datei" onChange={(e) => readFile(e.target.files?.[0])} />
        <input className={inputClass} aria-label="App-ID" placeholder="App-ID, z. B. 71006e5c-bef4-…" value={appId} onChange={(e) => setAppId(e.target.value)} />
        <select className={inputClass} aria-label="Land" value={country} onChange={(e) => setCountry(e.target.value)}>
          {COUNTRIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <div className="flex gap-2 sm:col-span-2">
          <button type="submit" className={primaryButtonClass} disabled={busy || !appId || !privateKey}>
            {busy ? "Prüfen …" : "Verbinden"}
          </button>
          {onCancel && (
            <button type="button" className={buttonClass} onClick={onCancel}>
              Abbrechen
            </button>
          )}
        </div>
      </form>
      <p className="mt-2 text-xs text-zinc-500">Der Schlüssel wird verschlüsselt gespeichert und nur für den Abruf bei Enable Banking gebraucht. «Trennen» löscht ihn.</p>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </>
  );
}
