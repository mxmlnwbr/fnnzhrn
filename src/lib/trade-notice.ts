/**
 * Reads a single trade or dividend notice ("Transaktionsbeleg" / "Transaction notification") as Swissquote Bank
 * issues it, for Swissquote and for Yuh accounts alike, in German or English. The text comes from the PDF's text layer
 * or from OCR of a screenshot, so line breaks, apostrophes and spacing may differ from the original: everything is
 * found by its label, not by its position.
 *
 * The result only pre-fills the transaction form; the user checks it before it is saved. Anything not found is left
 * out, so the form shows it empty.
 */

export interface NoticeDraft {
  /** Who issued it, when the notice says so. */
  bank?: "Swissquote" | "Yuh";
  type?: "buy" | "sell" | "dividend";
  /** ISO date of the order (trades) or of the payout (dividends). */
  date?: string;
  isin?: string;
  /** The security as the notice names it, e.g. "RICHEMONT N". */
  name?: string;
  /** Shares bought or sold; for a dividend, the shares it was paid on. */
  quantity?: number;
  /** Price per share (trades) or the gross amount (dividends), like the CSV import books it. */
  price?: number;
  /** Commission, stamp duty and exchange fees (trades), withholding taxes (dividends). */
  fees?: number;
  currency?: string;
}

/** A number as notices print it: apostrophes group thousands (OCR may read them as ’ or `), never spaces. */
const NUMBER = String.raw`\d(?:[\d'’‘´` + "`" + String.raw`]*\d)?(?:[.,]\d+)?`;
const CURRENCY = "[A-Z]{3}";

/** "2'895.00", "2’895.00" or "8236,75" as a number; NaN when it isn't one. */
export function noticeNumber(s: string): number {
  const clean = s.replace(/['’‘´`\s]/g, "");
  // A comma is a decimal separator only when no dot is present (OCR sometimes reads "." as ",").
  return Number(clean.includes(".") ? clean.replace(/,/g, "") : clean.replace(",", "."));
}

/** dd.mm.yyyy (or with / or -) as ISO. */
function isoDate(d: string, m: string, y: string) {
  return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

const DATE = String.raw`(\d{1,2})[./-](\d{1,2})[./-](\d{4})`;

function dateAfter(text: string, label: string): string | undefined {
  const m = new RegExp(`${label}[^\\d\\n]{0,20}${DATE}`, "i").exec(text);
  return m ? isoDate(m[1], m[2], m[3]) : undefined;
}

/** The first "<label> … CUR 1'234.50" after a label, with where it stands in the text. */
function amountAfter(text: string, label: string): { currency: string; amount: number; index: number; end: number } | undefined {
  const m = new RegExp(`${label}[^\\n\\d]*?(${CURRENCY})\\s*(${NUMBER})`, "i").exec(text);
  if (!m) return undefined;
  const amount = noticeNumber(m[2]);
  return Number.isFinite(amount) ? { currency: m[1], amount, index: m.index, end: m.index + m[0].length } : undefined;
}

const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits;

function detectType(text: string): NoticeDraft["type"] {
  // The heading names the kind of notice: "Börsentransaktion: Kauf", "Kauf * Unsere Referenz …", or for a fractional
  // share "Kauf" alone on its line. The order sentence confirms it for whole shares.
  const heading = (kind: string) =>
    new RegExp(`(?:Transaktion|Transaction):\\s*${kind}\\b|\\b${kind}\\b\\s*\\*?\\s*(?:Unsere Referenz|Our reference)|^\\s*${kind}\\s*\\*?\\s*$`, "im");
  if (heading("(?:Kauf|Buy)").test(text) || /Kaufauftrag|buy order/i.test(text)) return "buy";
  if (heading("(?:Verkauf|Sell)").test(text) || /Verkaufsauftrag|sell order/i.test(text)) return "sell";
  if (/\b(Dividende|Dividend|Kapitalgewinn|Capital Gain)\b/i.test(text)) return "dividend";
  return undefined;
}

/** Whether an ISIN's last digit checks out (Luhn over the letters spelled as numbers). */
export function validIsin(isin: string): boolean {
  if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin)) return false;
  const digits = [...isin].map((c) => (/\d/.test(c) ? c : String(c.charCodeAt(0) - 55))).join("");
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
    sum += d;
  }
  return sum % 10 === 0;
}

/** Characters OCR mixes up, each with what it may stand for. */
const LOOKALIKES: Record<string, string[]> = { O: ["0"], "0": ["O"], "@": ["0"], I: ["1"], l: ["1"], "1": ["I"], S: ["5"], "5": ["S"], B: ["8"], "8": ["B"], Z: ["2"], "2": ["Z"] };

/**
 * The ISIN an OCR reading stands for: as read if its check digit fits, else the reading with the fewest lookalike
 * characters swapped (up to two) that fits. Undefined when none does.
 */
export function repairIsin(read: string): string | undefined {
  const upper = read.toUpperCase().replace("@", "0");
  if (validIsin(upper)) return upper;
  const chars = [...read];
  const options = chars.map((c, i) => {
    const swaps = LOOKALIKES[c] ?? LOOKALIKES[c.toUpperCase()] ?? [];
    // The country code is letters, the check digit a digit.
    return swaps.filter((s) => (i < 2 ? /[A-Z]/.test(s) : i === 11 ? /\d/.test(s) : true));
  });
  const base = chars.map((c) => (c === "@" ? "0" : c.toUpperCase()));
  for (let i = 0; i < base.length; i++)
    for (const a of options[i]) {
      const one = base.with(i, a);
      if (validIsin(one.join(""))) return one.join("");
    }
  for (let i = 0; i < base.length; i++)
    for (let j = i + 1; j < base.length; j++)
      for (const a of options[i])
        for (const b of options[j]) {
          const two = base.with(i, a).with(j, b).join("");
          if (validIsin(two)) return two;
        }
  return undefined;
}

/** Name and ISIN from "RICHEMONT N ISIN: CH0210483332 SIX Swiss Exchange". OCR misreadings are repaired by the check digit. */
function security(text: string): { isin?: string; name?: string } {
  const m = /^(.*?)\bISIN[:\s]*([A-Z0-9@]{12})/im.exec(text);
  if (!m) return {};
  const name = m[1].replace(/^(Titel|Security|Bezeichnung)\b.*$/i, "").trim();
  const isin = repairIsin(m[2]);
  return { ...(isin ? { isin } : {}), ...(name ? { name } : {}) };
}

/** The execution lines under "Anzahl Preis Betrag": quantity, price, currency, amount. A split order has several. */
function executions(text: string) {
  const start = /(Anzahl\s+Preis\s+Betrag|Quantity\s+Price\s+Amount)/i.exec(text);
  if (!start) return [];
  const rest = text.slice(start.index + start[0].length);
  const end = /\bTotal\b/i.exec(rest);
  const block = end ? rest.slice(0, end.index) : rest;
  const line = new RegExp(`(${NUMBER})\\s+(${NUMBER})\\s+(${CURRENCY})\\s+(${NUMBER})`, "g");
  return [...block.matchAll(line)]
    .map((m) => ({ quantity: noticeNumber(m[1]), price: noticeNumber(m[2]), currency: m[3], amount: noticeNumber(m[4]) }))
    .filter((e) => [e.quantity, e.price, e.amount].every(Number.isFinite) && e.quantity > 0);
}

/** The trade's total in the settlement currency, printed after the exchange rate ("Wechselkurs 15.0198 … CHF 5'602.65"). */
function convertedTotal(text: string, currency: string) {
  const rate = /(Wechselkurs|Exchange rate)/i.exec(text);
  return rate ? amountAfter(text.slice(rate.index), `(?:^|\\n|\\s)(?=${currency}\\s)`) : undefined;
}

function trade(text: string): Partial<NoticeDraft> {
  const lines = executions(text);
  const total = amountAfter(text, String.raw`\bTotal\b`);
  const settled = amountAfter(text, "(?:Zu Ihren (?:Lasten|Gunsten)|To your (?:debit|credit))");
  const quantity = lines.length ? round(lines.reduce((s, e) => s + e.quantity, 0), 8) : undefined;
  const gross = total?.amount ?? (lines.length ? lines.reduce((s, e) => s + e.amount, 0) : undefined);
  // One fill: the quoted price. Several: their average, from the total.
  const price = lines.length === 1 ? lines[0].price : quantity && gross ? round(gross / quantity, 6) : undefined;
  // Fees are whatever lies between the trade's value and what was booked: commission less any trading credit,
  // stamp duty and exchange fees, without having to know each label. Settled in another currency, they are taken
  // against the converted total and turned back into the trade's currency, which is what the form expects.
  let fees: number | undefined;
  if (total && settled) {
    const converted = total.currency === settled.currency ? total : convertedTotal(text, settled.currency);
    if (converted?.amount) fees = round((Math.abs(settled.amount - converted.amount) * total.amount) / converted.amount, 2);
  }
  return {
    // "Gemäss Ihrem Kaufauftrag vom …", or for a fractional share "Am … haben wir".
    date: dateAfter(text, String.raw`(?:auftrag vom|order of|(?:^|\n)(?:Am|On))`),
    quantity,
    price,
    fees,
    currency: lines[0]?.currency ?? total?.currency ?? settled?.currency,
  };
}

function dividend(text: string): Partial<NoticeDraft> {
  const shares = new RegExp(`^(?:Anzahl|Quantity)\\s+(${NUMBER})\\s*$`, "im").exec(text);
  const gross = amountAfter(text, String.raw`(?:^|\n)(?:Betrag|Amount)\b`);
  const net = amountAfter(text, String.raw`\bTotal\b`);
  // Withholding taxes (Swissquote takes two on US shares: "Quellensteuer" and "Zusätzlicher Steuerrückbehalt"). With
  // the total in the dividend's currency they are simply gross less total, however OCR split the table's lines. A
  // total converted into another currency leaves the amounts in the dividend's currency after the gross amount.
  let fees: number | undefined;
  if (gross && net && gross.currency === net.currency) fees = round(gross.amount - net.amount, 2);
  else if (gross) {
    const between = net ? text.slice(gross.end, net.index) : "";
    const taxes = [...between.matchAll(new RegExp(`\\b${gross.currency}\\s*(${NUMBER})`, "g"))].map((m) => noticeNumber(m[1]));
    if (taxes.length) fees = round(taxes.reduce((s, n) => s + n, 0), 2);
  }
  return {
    date: dateAfter(text, String.raw`(?:Ausführungsdatum|Execution date|Payment date|Valutadatum|Value date)`),
    quantity: shares ? noticeNumber(shares[1]) : undefined,
    price: gross?.amount,
    fees: fees !== undefined && fees >= 0 ? fees : undefined,
    currency: gross?.currency ?? net?.currency,
  };
}

/** What a notice says, or null when the text holds nothing a transaction could be filled with. */
export function parseTradeNotice(text: string): NoticeDraft | null {
  const normalized = text.replace(/\r/g, "").replace(/[ \t]+/g, " ");
  // An account statement lists many bookings; it isn't one notice.
  if (/^(?:Ihr )?Kontoauszug\b|^(?:Your )?(?:Account|Transaction) statement\b/im.test(normalized)) return null;
  const type = detectType(normalized);
  const details = type === "dividend" ? dividend(normalized) : type ? trade(normalized) : {};
  const bank = /\bYuh\b/i.test(normalized) ? "Yuh" : /Swissquote/i.test(normalized) ? "Swissquote" : undefined;
  const fallbackDate = /(?:Gland|Zürich|Zurich)\s*,\s*(\d{1,2})\.(\d{1,2})\.(\d{4})/i.exec(normalized);
  const draft: NoticeDraft = {
    ...(bank ? { bank } : {}),
    ...(type ? { type } : {}),
    ...security(normalized),
    ...details,
  };
  if (!draft.date && fallbackDate) draft.date = isoDate(fallbackDate[1], fallbackDate[2], fallbackDate[3]);
  for (const key of Object.keys(draft) as (keyof NoticeDraft)[]) if (draft[key] === undefined) delete draft[key];
  return draft.type || draft.isin ? draft : null;
}
