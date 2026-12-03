import { bankCsv, importedSecurities } from "@core/depot-import";
import { decodeText, isImported, isImportedCash, type Listing } from "@core/swissquote";
import type { CashAccount, Depot, DepotStore, Transaction } from "@core/types";
import { getDocumentAsync } from "expo-document-picker";
import { File } from "expo-file-system";
import { Alert } from "react-native";

import { postJson } from "./api";
import { importIntoDepot } from "./depot";

const entries = (tx: Transaction[], accounts: CashAccount[]) =>
  `${tx.length} ${tx.length === 1 ? "Transaktion" : "Transaktionen"} und ${accounts.length} ${accounts.length === 1 ? "Konto" : "Konten"}`;

/** Verified Yahoo tickers, or null when the server can't be asked; the import then goes by its own guess. */
function resolveTickers(listings: Listing[]): Promise<Record<string, string> | null> {
  return postJson<Record<string, string>>("/api/resolve", listings).catch(() => null);
}

/** An Alert that resolves with the chosen button's value, or null when it's cancelled or dismissed. */
function choose<T>(title: string, message: string, options: { text: string; value: T; style?: "destructive" }[]): Promise<T | null> {
  return new Promise((resolve) =>
    Alert.alert(
      title,
      message,
      [{ text: "Abbrechen", style: "cancel", onPress: () => resolve(null) }, ...options.map((o) => ({ ...o, onPress: () => resolve(o.value) }))],
      { cancelable: true, onDismiss: () => resolve(null) },
    ),
  );
}

/**
 * Lets the member pick a Swissquote or Yuh export and imports it into `depot`, asking first what
 * happens to what's already there. Resolves with the saved depots, or null when nothing was imported.
 * `onBusy` reports when the file is being read and saved.
 */
export async function importCsv(depot: Depot, onBusy: (busy: boolean) => void): Promise<DepotStore | null> {
  let picked;
  try {
    picked = await getDocumentAsync({
      type: ["text/csv", "text/comma-separated-values", "text/plain", "application/vnd.ms-excel", "public.comma-separated-values-text"],
      copyToCacheDirectory: true,
    });
  } catch (e) {
    Alert.alert("Datei konnte nicht geöffnet werden", (e as Error).message);
    return null;
  }
  if (picked.canceled || !picked.assets[0]) return null;

  onBusy(true);
  try {
    const text = decodeText(await new File(picked.assets[0].uri).arrayBuffer());
    const bank = bankCsv(text);
    if (!bank) {
      Alert.alert(
        "Datei nicht erkannt",
        "Die App liest die Transaktionsexporte von Swissquote und Yuh als CSV. Andere Banken und Sicherungen (JSON) kannst du auf fnnzhrn.ch importieren.",
      );
      return null;
    }
    const listings = bank.listings(text);
    const tickers = await resolveTickers(listings);
    const parsed = bank.parse(text, tickers ?? {});

    const { transactions, cash } = depot.data;
    const imported = transactions.filter(isImported).length + cash.filter(isImportedCash).length;
    const manual = transactions.length + cash.length - imported;
    let replaceAll = false;
    if (transactions.length || cash.length) {
      onBusy(false);
      const choice = await choose(
        `${bank.name}-Datei importieren`,
        `Die Datei enthält ${entries(parsed.transactions, parsed.cash)}. ` +
          (manual
            ? `Dein letzter Import wird ersetzt. Deine ${manual} Einträge von Hand bleiben, ausser du ersetzt alles.`
            : `Sie ersetzt deinen letzten Import (${imported} ${imported === 1 ? "Eintrag" : "Einträge"}).`),
        manual
          ? [
              { text: "Import ersetzen", value: false },
              { text: "Alles ersetzen", value: true, style: "destructive" },
            ]
          : [{ text: "Importieren", value: false }],
      );
      if (choice === null) return null;
      replaceAll = choice;
      onBusy(true);
    }

    const next = await importIntoDepot(depot.id, parsed, replaceAll);
    Alert.alert("Import fertig", report(entries(parsed.transactions, parsed.cash), parsed, importedSecurities(listings, tickers), tickers === null));
    return next;
  } catch (e) {
    Alert.alert("Import fehlgeschlagen", (e as Error).message);
    return null;
  } finally {
    onBusy(false);
  }
}

/** The import report of fnnzhrn.ch, cut down to what fits in an alert. */
function report(
  counts: string,
  parsed: { unknown: Record<string, { count: number }>; warnings?: string[] },
  securities: ReturnType<typeof importedSecurities>,
  resolveFailed: boolean,
): string {
  const lines = [`${counts} importiert.`];
  const unverified = securities.filter((s) => !s.verified);
  if (resolveFailed) lines.push("Die Ticker konnten nicht geprüft werden, es sind Vermutungen. Fehlen Kurse, importiere die Datei später noch einmal.");
  else if (unverified.length)
    lines.push(`Ohne bestätigten Kurs: ${unverified.map((s) => s.symbol).join(", ")}. Prüfe die Ticker auf fnnzhrn.ch.`);
  const unknown = Object.entries(parsed.unknown);
  if (unknown.length)
    lines.push(`Übersprungen, weil unbekannt: ${unknown.map(([type, { count }]) => `${type} (${count})`).join(", ")}.`);
  lines.push(...(parsed.warnings ?? []));
  return lines.join("\n\n");
}
