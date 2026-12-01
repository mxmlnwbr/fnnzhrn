import { randomUUID } from "node:crypto";
import { requireUser } from "@/lib/auth";
import { deleteSession, EnableBankingError, isPrivateKey, listAspsps, startAuthorization } from "@/lib/bank/enable-banking";
import { bankStatus, callbackUrl, deleteConnection, loadConnection, saveApp, savePendingState } from "@/lib/bank/store";

const COUNTRY = /^[A-Z]{2}$/;
const noStore = { "Cache-Control": "private, no-store" };

async function status(userId: string, request: Request) {
  return Response.json({ ...bankStatus(await loadConnection(userId)), callbackUrl: callbackUrl(request) }, { headers: noStore });
}

/** Whether the member has connected an Enable Banking app and linked their bank, and the redirect URL their app needs. */
export async function GET(request: Request) {
  const id = await requireUser(request);
  if (id instanceof Response) return id;
  return status(id, request);
}

/**
 * Connects the member's own Enable Banking app after checking it with Enable Banking.
 * Body: `{ appId, privateKey, country }`, the key as the PEM file Enable Banking downloaded.
 */
export async function PUT(request: Request) {
  const id = await requireUser(request);
  if (id instanceof Response) return id;
  const body = await request.json().catch(() => ({}));
  const appId = typeof body.appId === "string" ? body.appId.trim() : "";
  const privateKey = typeof body.privateKey === "string" ? body.privateKey.trim() : "";
  const country = typeof body.country === "string" ? body.country.trim().toUpperCase() : "LT";
  if (!/^[0-9a-f-]{36}$/i.test(appId)) return Response.json({ error: "Die App-ID sieht nicht richtig aus (z. B. 71006e5c-…)." }, { status: 400 });
  if (privateKey.length > 10_000 || !isPrivateKey(privateKey)) return Response.json({ error: "Das ist kein privater RSA-Schlüssel (.pem)." }, { status: 400 });
  if (!COUNTRY.test(country)) return Response.json({ error: "Unbekanntes Land" }, { status: 400 });
  try {
    const banks = await listAspsps({ appId, privateKey }, country);
    if (!banks.some((b) => b.name === "Revolut")) return Response.json({ error: `Enable Banking führt Revolut nicht für ${country}.` }, { status: 400 });
  } catch (e) {
    if (e instanceof EnableBankingError && (e.status === 401 || e.status === 403))
      return Response.json({ error: `Enable Banking kennt diese App nicht oder der Schlüssel passt nicht: ${e.message}` }, { status: 400 });
    return Response.json({ error: "Enable Banking ist gerade nicht erreichbar." }, { status: 502 });
  }
  await saveApp(id, { appId, privateKey }, country);
  return status(id, request);
}

/** Starts the consent at Revolut and answers with the URL to send the member to. Body: `{ country? }`. */
export async function POST(request: Request) {
  const id = await requireUser(request);
  if (id instanceof Response) return id;
  const connection = await loadConnection(id);
  if (!connection) return Response.json({ error: "Zuerst die Enable-Banking-App verbinden." }, { status: 400 });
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

/** Ends the bank session at Enable Banking and removes the app and key. Imported expenses stay in Finanzen. */
export async function DELETE(request: Request) {
  const id = await requireUser(request);
  if (id instanceof Response) return id;
  const connection = await loadConnection(id);
  if (connection?.sessionId) await deleteSession(connection.creds, connection.sessionId).catch(() => {});
  await deleteConnection(id);
  return status(id, request);
}
