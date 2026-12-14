import { describe, expect, it } from "vitest";
import { noticeNumber, parseTradeNotice, repairIsin, validIsin } from "./trade-notice";

// Made-up notices in the layout Swissquote Bank uses for Swissquote and Yuh accounts.
const SWISSQUOTE_BUY = `TRANSAKTIONSBELEG
Kunde: 111111 - TRADING
Gland, 12.03.2024
Börsentransaktion: Kauf Unsere Referenz: 400000001
Gemäss Ihrem Kaufauftrag vom 11.03.2024 haben wir folgende Transaktionen vorgenommen:
Titel Ort der Ausführung
NESTLE N ISIN: CH0038863350 SIX Swiss Exchange
NKN: 3886335
Anzahl Preis Betrag
20 92.5 CHF 1'850.00
Total CHF 1'850.00
Kommission Swissquote Bank AG CHF 9.85
Abgabe (Eidg. Stempelsteuer) CHF 1.40
Börsengebühren CHF 1.00
Zu Ihren Lasten CHF 1'862.25
Swissquote Bank AG, Gland`;

const YUH_BUY = `TRANSAKTIONSBELEG
Kunde: 2222222
Gland, 03.06.2024
Kauf * Unsere Referenz: 500000002
Gemäss Ihrem Kaufauftrag vom 03.06.2024 haben wir folgende Transaktionen vorgenommen:
Titel Haupthandelsplatz **
GEBERIT N ISIN: CH0030170408 SIX Swiss Exchange
NKN: 3017040
Anzahl Preis Betrag
0.3571 560 CHF 199.98
Total CHF 199.98
Kommission CHF 1.00
Abgabe (Eidg. Stempelsteuer) CHF 0.15
Benutzter Trading Credit 1.00
Zu Ihren Lasten CHF 200.13
Die Bankdienstleistungen für Yuh werden von Swissquote Bank AG erbracht.`;

const YUH_SELL_EN = `TRANSACTION NOTIFICATION
Client: 3333333
Gland, 15.09.2025
Sell Our reference: 600000003
In accordance with your sell order of 14.09.2025, we have carried out the following transactions:
Security Exchange
iShares Core S&P 500 UCITS ETF ISIN: IE00B5BMR087 SIX Swiss Exchange
NKN: 10737041
Quantity Price Amount
1.25 540.2 USD 675.25
Total USD 675.25
Commission USD 1.00
Tax (Federal stamp duty) USD 1.01
To your credit USD 673.24
Yuh banking services are provided by Swissquote Bank Ltd.`;

const DIVIDEND = `TRANSAKTIONSBELEG
Gland, 30.04.2024
Dividende Unsere Referenz: 700000004
Im Hinblick auf folgenden Titel:
Titel
Bezeichnung Anzahl
MICROSOFT ORD ISIN: US5949181045NKN: 951692 12
haben wir Ihrem Konto den folgenden Betrag gutgeschrieben:
Kontonummer 12345600
Ausführungsdatum 25.04.2024
Valutadatum 30.04.2024
Anzahl 12
Dividende 0.75 USD
Betrag USD 9.00
Quellensteuer 15.00% (US) USD 1.35
Zusätzlicher Steuerrückbehalt 15% USD 1.35
Total USD 6.30
Swissquote Bank AG`;

describe("noticeNumber", () => {
  it("reads apostrophes, OCR quotes and decimal commas", () => {
    expect(noticeNumber("1'850.00")).toBe(1850);
    expect(noticeNumber("1’850.00")).toBe(1850);
    expect(noticeNumber("8236,75")).toBe(8236.75);
    expect(noticeNumber("0.3571")).toBe(0.3571);
  });
});

describe("repairIsin", () => {
  it("keeps a valid ISIN and repairs OCR lookalikes by the check digit", () => {
    expect(validIsin("CH0030170408")).toBe(true);
    expect(validIsin("CH0030170409")).toBe(false);
    expect(repairIsin("CH0030170408")).toBe("CH0030170408");
    expect(repairIsin("CHO@30170408")).toBe("CH0030170408");
    expect(repairIsin("USS949181045")).toBe("US5949181045");
    expect(repairIsin("XX0000000000")).toBe(undefined);
  });
});

describe("parseTradeNotice", () => {
  it("reads a Swissquote buy with all its fees", () => {
    expect(parseTradeNotice(SWISSQUOTE_BUY)).toEqual({
      bank: "Swissquote",
      type: "buy",
      date: "2024-03-11",
      isin: "CH0038863350",
      name: "NESTLE N",
      quantity: 20,
      price: 92.5,
      fees: 12.25,
      currency: "CHF",
    });
  });

  it("reads a fractional Yuh buy, net of the trading credit", () => {
    expect(parseTradeNotice(YUH_BUY)).toEqual({
      bank: "Yuh",
      type: "buy",
      date: "2024-06-03",
      isin: "CH0030170408",
      name: "GEBERIT N",
      quantity: 0.3571,
      price: 560,
      fees: 0.15,
      currency: "CHF",
    });
  });

  it("reads an English Yuh sell", () => {
    expect(parseTradeNotice(YUH_SELL_EN)).toMatchObject({
      bank: "Yuh",
      type: "sell",
      date: "2025-09-14",
      isin: "IE00B5BMR087",
      name: "iShares Core S&P 500 UCITS ETF",
      quantity: 1.25,
      price: 540.2,
      fees: 2.01,
      currency: "USD",
    });
  });

  it("books a dividend gross, with the withholding taxes as fees", () => {
    expect(parseTradeNotice(DIVIDEND)).toEqual({
      bank: "Swissquote",
      type: "dividend",
      date: "2024-04-25",
      isin: "US5949181045",
      name: "MICROSOFT ORD",
      quantity: 12,
      price: 9,
      fees: 2.7,
      currency: "USD",
    });
  });

  it("takes both US withholding taxes from a screenshot, even when OCR misreads a line", () => {
    const screenshot = `Dividende Unsere Referenz: 1233312598
ALPHABET CL C ORD ISIN: US02079K1079 33
Ausführungsdatum 07.12.2026
Valutadatum 14.12.2026
Anzahl 33
Dividende pro Aktie USD 0.22
Bezeichnung Währung
Betrag USD
7.26
Quellensteuer 15.00% (US) USD 1.09
Wechselkurs USD/CHF 0.86449
Zusätzlicher Steuerrückbehalt 15% USO 1.09
Total USD 5.08
Swissquote Bank AG`;
    expect(parseTradeNotice(screenshot)).toMatchObject({ type: "dividend", quantity: 33, price: 7.26, fees: 2.18, currency: "USD" });
  });

  it("averages the price of an order filled in parts", () => {
    const split = SWISSQUOTE_BUY.replace("20 92.5 CHF 1'850.00", "15 92.4 CHF 1'386.00\n5 92.8 CHF 464.00");
    expect(parseTradeNotice(split)).toMatchObject({ quantity: 20, price: 92.5, fees: 12.25 });
  });

  it("turns fees settled in francs back into the trade's currency", () => {
    const eur = SWISSQUOTE_BUY.replace("20 92.5 CHF 1'850.00\nTotal CHF 1'850.00", "20 50 EUR 1'000.00\nTotal EUR 1'000.00\nWechselkurs 0.95\nCHF 950.00").replace(
      "Zu Ihren Lasten CHF 1'862.25",
      "Zu Ihren Lasten CHF 959.50",
    );
    expect(parseTradeNotice(eur)).toMatchObject({ currency: "EUR", price: 50, fees: 10 });
  });

  it("adds up withholding taxes even when the total is converted", () => {
    const sek = DIVIDEND.replace(/USD/g, "SEK").replace("Total SEK 6.30", "Wechselkurs 0.085\nTotal CHF 0.54");
    expect(parseTradeNotice(sek)).toMatchObject({ currency: "SEK", price: 9, fees: 2.7 });
  });

  it("copes with OCR quirks: curly apostrophes, extra spaces, lines run together", () => {
    const ocr = SWISSQUOTE_BUY.replace(/'/g, "’").replace(/ /g, "  ").replace("Total", " Total");
    expect(parseTradeNotice(ocr)).toMatchObject({ type: "buy", quantity: 20, price: 92.5, fees: 12.25, isin: "CH0038863350" });
  });

  it("keeps what it finds in a notice it only partly understands", () => {
    expect(parseTradeNotice("Kaufauftrag vom 02.01.2025\nISIN: US0378331005")).toEqual({
      type: "buy",
      date: "2025-01-02",
      isin: "US0378331005",
    });
  });

  it("returns null for text that isn't a notice", () => {
    expect(parseTradeNotice("Einkaufsliste: Milch, Brot")).toBeNull();
  });
});

describe("noticeFields", () => {
  it("fills the form and names what is left to check", async () => {
    const { noticeFields } = await import("./notice-fill");
    const done = noticeFields({ draft: parseTradeNotice(YUH_BUY)!, ticker: "GEBN.SW" });
    expect(done.fields).toEqual({ type: "buy", symbol: "GEBN.SW", date: "2024-06-03", quantity: 0.3571, price: 560, fees: 0.15 });
    expect(done.missing).toEqual([]);
    expect(done.source).toBe("Yuh, GEBERIT N");
    const partial = noticeFields({ draft: { isin: "US0378331005" } });
    expect(partial.fields.symbol).toBe("US0378331005");
    expect(partial.missing).toEqual(["Symbol", "Art", "Datum", "Anzahl", "Kurs"]);
  });
});

describe("parseTradeNotice, layout of current PDFs", () => {
  // Today's PDFs put the totals before the execution lines; a fractional share has "Kauf" alone as its heading.
  const FRACTION = `TRANSAKTIONSBELEG
Gland, 25.11.2026
Unsere Referenz: 800000005
Kauf
Total USD 2.56
Zu Ihren Lasten USD 2.56
Titel Börse
EXAMPLE CORP ORD ISIN: US0378331005 NASDAQ New York
Am 25.11.2026 haben wir folgende Transaktionen vorgenommen:
Anzahl Preis Betrag
0.0323 79.3599 USD 2.56
Swissquote Bank AG`;

  it("reads a fractional buy with the totals first", () => {
    expect(parseTradeNotice(FRACTION)).toMatchObject({ type: "buy", date: "2026-11-25", quantity: 0.0323, price: 79.3599, fees: 0, currency: "USD" });
  });

  it("reads a sell whose heading stands alone", () => {
    expect(parseTradeNotice(FRACTION.replace("\nKauf\n", "\nVerkauf\n").replace("Zu Ihren Lasten USD 2.56", "Zu Ihren Gunsten USD 2.50"))).toMatchObject({
      type: "sell",
      fees: 0.06,
    });
  });

  it("leaves account statements alone", () => {
    expect(parseTradeNotice("Ihr Kontoauszug\nKontoauszug vom 01.11.2026 bis 30.11.2026\nDividende ISIN: CH0025238863 CHF 12.00")).toBeNull();
  });
});
