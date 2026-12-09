import { requireOwner, requireUser } from "@/lib/auth";
import { deletePushToken, isPushToken, savePushToken } from "@/lib/push";

/**
 * The app's push token, so a change to the budget made elsewhere (Revolut, Apple Pay, the website) wakes it to
 * update the Tagesbudget widget. Only the owner has the widget. Body: `{ token, platform }`.
 */
export async function POST(request: Request) {
  const id = await requireOwner(request);
  if (id instanceof Response) return id;
  const body = await request.json().catch(() => ({}));
  if (!isPushToken(body.token)) return Response.json({ error: "Invalid token" }, { status: 400 });
  await savePushToken(id, body.token, String(body.platform ?? "ios"));
  return Response.json({ ok: true });
}

/** Forgets the token, on sign-out. Body: `{ token }`. */
export async function DELETE(request: Request) {
  const id = await requireUser(request);
  if (id instanceof Response) return id;
  const body = await request.json().catch(() => ({}));
  if (isPushToken(body.token)) await deletePushToken(id, body.token);
  return Response.json({ ok: true });
}
