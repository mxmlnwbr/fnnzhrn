import type { NextRequest } from "next/server";
import { requireOwner } from "@/lib/auth";
import { createSession, EnableBankingError } from "@/lib/bank/enable-banking";
import { loadConnection, saveSession } from "@/lib/bank/store";

/**
 * Where Revolut sends the member back to after the consent, with `code` and `state` (or `error`). Creates the
 * bank session and returns to Finanzen, which says how it went (`?bank=linked`, or `?bank=error&reason=…`).
 */
export async function GET(request: NextRequest) {
  const back = (params: Record<string, string>) => Response.redirect(new URL(`/budget?${new URLSearchParams(params)}`, request.url), 303);
  const id = await requireOwner(request);
  if (id instanceof Response) return Response.redirect(new URL("/login?next=/budget", request.url), 303);
  const q = request.nextUrl.searchParams;
  const connection = await loadConnection(id);
  if (!connection?.pendingState || q.get("state") !== connection.pendingState) return back({ bank: "error", reason: "Die Anmeldung bei der Bank ist abgelaufen. Bitte nochmals verbinden." });
  const error = q.get("error");
  if (error) return back({ bank: "error", reason: q.get("error_description") || `Die Bank hat abgelehnt (${error}).` });
  const code = q.get("code");
  if (!code) return back({ bank: "error", reason: "Die Bank hat keinen Code zurückgegeben." });
  try {
    const session = await createSession(connection.creds, code);
    await saveSession(id, session.session_id, session.accounts, session.access.valid_until);
    return back({ bank: "linked", accounts: String(session.accounts.length) });
  } catch (e) {
    return back({ bank: "error", reason: e instanceof EnableBankingError ? e.message : "Enable Banking ist gerade nicht erreichbar." });
  }
}
