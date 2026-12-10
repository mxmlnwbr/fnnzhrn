import { requireUser } from "@/lib/auth";
import { NOTICE_MAX_BYTES, NOTICE_TYPES, noticeText } from "@/lib/notice-text";
import { parseTradeNotice } from "@/lib/trade-notice";
import { resolveTickers } from "@/lib/yahoo";

/**
 * Reads a trade or dividend notice (PDF or screenshot, form field `file`) and returns what it says, to pre-fill the
 * transaction form on the website and in the app: `{ draft, ticker }`. Nothing is saved; the file is read in memory
 * and dropped. `ticker` is the Yahoo ticker for the notice's ISIN in its currency, when Yahoo has one.
 */
export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof Blob)) return Response.json({ error: "Keine Datei erhalten" }, { status: 400 });
  if (!(NOTICE_TYPES as readonly string[]).includes(file.type))
    return Response.json({ error: "Nur PDF oder Bilder (PNG, JPEG, WebP)" }, { status: 415 });
  if (file.size > NOTICE_MAX_BYTES) return Response.json({ error: "Die Datei ist grösser als 4 MB" }, { status: 413 });

  let text: string;
  try {
    text = await noticeText(file);
  } catch (error) {
    return Response.json({ error: `Die Datei liess sich nicht lesen: ${(error as Error).message}` }, { status: 422 });
  }
  const draft = parseTradeNotice(text);
  if (!draft) return Response.json({ error: "Darin habe ich keinen Kauf, Verkauf oder keine Dividende gefunden" }, { status: 422 });

  let ticker: string | undefined;
  if (draft.isin) {
    const tickers = await resolveTickers([{ symbol: "", isin: draft.isin, name: draft.name, currency: draft.currency ?? "" }]).catch(
      () => ({}) as Record<string, string>,
    );
    ticker = tickers[draft.isin];
  }
  return Response.json({ draft, ticker });
}
