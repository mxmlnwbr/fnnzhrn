import type { NoticeDraft } from "./trade-notice";

/** What `/api/notice` answers: the notice's contents and, when Yahoo knows the ISIN, its ticker. */
export interface NoticeResult {
  draft: NoticeDraft;
  ticker?: string;
}

const LABELS: Partial<Record<keyof NoticeDraft | "symbol", string>> = {
  symbol: "Symbol",
  type: "Art",
  date: "Datum",
  quantity: "Anzahl",
  price: "Kurs",
};

/**
 * The form fields a notice fills in, shared by the website and the app, and what the user still has to enter.
 * The symbol is the Yahoo ticker, or the ISIN to search for when Yahoo had none.
 */
export function noticeFields({ draft, ticker }: NoticeResult) {
  const type = draft.type ?? "buy";
  const fields = {
    type,
    symbol: ticker ?? draft.isin ?? "",
    date: draft.date,
    quantity: draft.quantity,
    price: draft.price,
    fees: draft.fees,
  };
  const keys: ("symbol" | "type" | "date" | "quantity" | "price")[] = ["symbol", "type", "date", ...(type === "dividend" ? [] : (["quantity"] as const)), "price"];
  const missing = keys.filter((k) =>
    k === "symbol" ? !ticker : k === "type" ? !draft.type : fields[k] === undefined,
  );
  const source = [draft.bank, draft.name].filter(Boolean).join(", ");
  return { fields, missing: missing.map((k) => LABELS[k]!), source, currency: draft.currency };
}
