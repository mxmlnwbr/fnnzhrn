import { randomUUID } from "node:crypto";
import { requireOwner } from "@/lib/auth";
import { deleteSession, EnableBankingError, listAspsps, startAuthorization } from "@/lib/bank/enable-banking";
import { bankStatus, callbackUrl, deleteConnection, loadConnection, savePendingState } from "@/lib/bank/store";

const COUNTRY = /^[A-Z]{2}$/;
const noStore = { "Cache-Control": "private, no-store" };

async function status(userId: string, request: Request) {
  return Response.json({ ...bankStatus(await loadConnection(userId)), callbackUrl: callbackUrl(request) }, { headers: noStore });
}

/** Whether the Enable Banking app is set up and Revolut linked, and the redirect URL the app needs. Only for the owner. */
export async function GET(request: Request) {
  const id = await requireOwner(request);
  if (id instanceof Response) return id;
  return status(id, request);
}

/** Starts the consent at Revolut and answers with the URL to send the member to. Body: `{ country? }`. */
export async function POST(request: Request) {
  const id = await requireOwner(request);
  if (id instanceof Response) return id;
  const connection = await loadConnection(id);
  if (!connection) return Response.json({ error: "ENABLE_BANKING_APP_ID und ENABLE_BANKING_PRIVATE_KEY fehlen in der Umgebung." }, { status: 503 });
  const body = await request.json().catch(() => ({}));
  const country = typeof body.country === "string" && COUNTRY.test(body.country) ? body.country : connection.country;
  const state = randomUUID();
  try {
    const banks = await listAspsps(connection.creds, country);
    const bank = banks.find((b) => b.name === connection.bank);
    if (!bank) return Response.json({ error: `Enable Banking führt ${connection.bank} nicht für ${country}.` }, { status: 400 });
    // As long as the bank allows, at most 180 days.
    const days = Math.min(180, Math.floor((bank.maximum_consent_validity ?? 90 * 86400) / 86400));
    const { url } = await startAuthorization(connection.creds, {
      bank: connection.bank,
      country,
      redirectUrl: callbackUrl(request),
      state,
      validUntil: new Date(Date.now() + days * 86400_000),
    });
    await savePendingState(id, state, country);
    return Response.json({ url });
  } catch (e) {
    const message = e instanceof EnableBankingError ? e.message : "Enable Banking ist gerade nicht erreichbar.";
    // The most common cause: the app doesn't list this site's callback URL yet.
    const hint = /redirect/i.test(message) ? ` Trag ${callbackUrl(request)} in deiner Enable-Banking-App unter «Allowed redirect URLs» ein.` : "";
    return Response.json({ error: `${message}${hint}` }, { status: 502 });
  }
}

/** Ends the bank session at Enable Banking. Imported expenses stay in Finanzen. */
export async function DELETE(request: Request) {
  const id = await requireOwner(request);
  if (id instanceof Response) return id;
  const connection = await loadConnection(id);
  if (connection?.sessionId) await deleteSession(connection.creds, connection.sessionId).catch(() => {});
  await deleteConnection(id);
  return status(id, request);
}
