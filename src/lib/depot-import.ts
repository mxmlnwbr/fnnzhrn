import {
  isSwissquoteCsv,
  type Listing,
  parseSwissquoteCsv,
  swissquoteListings,
  type SwissquoteImport,
  tickerCandidates,
} from "./swissquote";
import { isYuhCsv, parseYuhCsv, yuhListings } from "./yuh";

/**
 * The bank exports a depot can be imported from, shared by the website and the app. Each lists the
 * securities in the file first, so their Yahoo tickers can be checked before the file is parsed.
 */
export interface BankCsv {
  name: "Swissquote" | "Yuh";
  listings: (text: string) => Listing[];
  parse: (text: string, tickers?: Record<string, string>) => SwissquoteImport;
}

const BANKS: (BankCsv & { matches: (text: string) => boolean })[] = [
  { name: "Swissquote", matches: isSwissquoteCsv, listings: swissquoteListings, parse: parseSwissquoteCsv },
  { name: "Yuh", matches: isYuhCsv, listings: yuhListings, parse: parseYuhCsv },
];

/** The bank whose export `text` is, or null for anything else. */
export function bankCsv(text: string): BankCsv | null {
  return BANKS.find((b) => b.matches(text)) ?? null;
}

/** The securities of an import with the ticker each was booked under, and whether Yahoo confirmed it. */
export function importedSecurities(listings: Listing[], tickers: Record<string, string> | null) {
  return listings.map((l) => {
    const key = l.isin || l.symbol;
    return { ...l, ticker: tickers?.[key] ?? tickerCandidates(l)[0], verified: Boolean(tickers?.[key]) };
  });
}
