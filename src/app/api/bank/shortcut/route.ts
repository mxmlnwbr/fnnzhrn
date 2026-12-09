import { requireOwner } from "@/lib/auth";
import { createShortcutToken, deleteShortcutToken, shortcutTokenCreated } from "@/lib/bank/shortcut-token";

const noStore = { "Cache-Control": "private, no-store" };

/** Whether the owner has a key for the Apple Pay shortcut (see /api/bank/tap), and since when. */
export async function GET(request: Request) {
  const id = await requireOwner(request);
  if (id instanceof Response) return id;
  const created = await shortcutTokenCreated(id);
  return Response.json({ exists: !!created, ...(created ? { createdAt: created.toISOString() } : {}) }, { headers: noStore });
}

/** A new key, shown this once; the one before stops working. */
export async function POST(request: Request) {
  const id = await requireOwner(request);
  if (id instanceof Response) return id;
  return Response.json({ token: await createShortcutToken(id) }, { headers: noStore });
}

/** Removes the key, so the shortcut stops working. */
export async function DELETE(request: Request) {
  const id = await requireOwner(request);
  if (id instanceof Response) return id;
  await deleteShortcutToken(id);
  return Response.json({ exists: false }, { headers: noStore });
}
