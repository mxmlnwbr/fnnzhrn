import { afterEach, describe, expect, it, vi } from "vitest";
import { bankCsv, importedSecurities } from "./depot-import";
import { decodeText } from "./swissquote";

const YUH_HEADER =
  "DATE;ACTIVITY TYPE;ACTIVITY NAME;DEBIT;DEBIT CURRENCY;CREDIT;CREDIT CURRENCY;CARD NUMBER;LOCALITY;RECIPIENT;SENDER;FEES/COMMISSION;BUY/SELL;QUANTITY;ASSET;PRICE PER UNIT";

describe("bankCsv", () => {
  it("tells Swissquote and Yuh exports apart", () => {
    expect(bankCsv("Datum;Auftrag #;Transaktionen;Symbol")?.name).toBe("Swissquote");
    expect(bankCsv("Date;Order #;Transaction;Symbol")?.name).toBe("Swissquote");
    expect(bankCsv(YUH_HEADER)?.name).toBe("Yuh");
    expect(bankCsv('{"transactions":[]}')).toBeNull();
    expect(bankCsv("Datum,Valor,Anzahl")).toBeNull();
  });
});

describe("importedSecurities", () => {
  it("marks the tickers Yahoo confirmed and falls back to a guess for the rest", () => {
    const listings = [
      { symbol: "LOGN", isin: "CH0025751329", currency: "CHF" },
      { symbol: "KO", isin: "", currency: "USD" },
    ];
    expect(importedSecurities(listings, { CH0025751329: "LOGN.SW" })).toMatchObject([
      { symbol: "LOGN", ticker: "LOGN.SW", verified: true },
      { symbol: "KO", verified: false },
    ]);
    expect(importedSecurities(listings, null).every((s) => !s.verified && s.ticker)).toBe(true);
  });
});

describe("decodeText without a Windows-1252 decoder", () => {
  afterEach(() => vi.unstubAllGlobals());

  // Hermes, the app's engine, only decodes UTF-8 and marks other bytes with U+FFFD instead of throwing.
  it("decodes Windows-1252 by hand", () => {
    const Native = TextDecoder;
    vi.stubGlobal(
      "TextDecoder",
      class {
        decode(buffer: ArrayBuffer) {
          return new Native("utf-8").decode(buffer);
        }
      },
    );
    const bytes = new Uint8Array([...Buffer.from("St"), 0xfc, ...Buffer.from("ckpreis "), 0x80, 0x96]);
    expect(decodeText(bytes.buffer)).toBe("Stückpreis €–");
  });
});
