import "server-only";
import type { Pool } from "pg";
import { getPool } from "./db";
import { cleanEnv } from "./env";

let tableReady: Promise<unknown> | undefined;

/** Created on first use, like the budgets table. */
function ensureTable(pool: Pool) {
  tableReady ??= pool
    .query(
      `create table if not exists push_tokens (
         token text primary key,
         user_id text not null references "user" ("id") on delete cascade,
         platform text not null default 'ios',
         updated_at timestamptz not null default now()
       )`,
    )
    .catch((e) => {
      tableReady = undefined;
      throw e;
    });
  return tableReady;
}

async function pool() {
  const p = getPool()!;
  await ensureTable(p);
  return p;
}

/** Expo push tokens look like `ExponentPushToken[...]`. */
export const isPushToken = (token: unknown): token is string => typeof token === "string" && /^Expo(nent)?PushToken\[[\w-]+\]$/.test(token);

/** Remembers which device belongs to the user; a token that moves to another account moves with it. */
export async function savePushToken(userId: string, token: string, platform: string) {
  await (await pool()).query(
    `insert into push_tokens (token, user_id, platform) values ($1, $2, $3)
     on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now()`,
    [token, userId, platform === "android" ? "android" : "ios"],
  );
}

export async function deletePushToken(userId: string, token: string) {
  await (await pool()).query("delete from push_tokens where token = $1 and user_id = $2", [token, userId]);
}

const EXPO_PUSH = "https://exp.host/--/api/v2/push/send";

/**
 * Wakes the user's phones without showing anything (a silent push through Expo's push service), so the app
 * fetches the budget in the background and the Tagesbudget widget shows it. `except`: the device that made the
 * change, which has it already. Never throws: a widget that's late is no reason to fail the request.
 */
export async function notifyBudgetChanged(userId: string, except?: string | null) {
  try {
    const { rows } = await (await pool()).query<{ token: string }>("select token from push_tokens where user_id = $1", [userId]);
    const tokens = rows.map((r) => r.token).filter((t) => t !== except);
    if (!tokens.length) return;
    const accessToken = cleanEnv(process.env.EXPO_ACCESS_TOKEN);
    const res = await fetch(EXPO_PUSH, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      // No title or body: iOS wakes the app in the background (content-available), Android hands the data to its task.
      body: JSON.stringify(tokens.map((to) => ({ to, data: { kind: "budget" }, _contentAvailable: true, priority: "high" }))),
    });
    const body = (await res.json().catch(() => ({}))) as { data?: { status: string; details?: { error?: string } }[]; errors?: unknown };
    if (!res.ok) {
      console.warn(`push: ${res.status} ${JSON.stringify(body.errors ?? body)}`);
      return;
    }
    const gone = (body.data ?? []).flatMap((ticket, i) => (ticket.details?.error === "DeviceNotRegistered" ? [tokens[i]] : []));
    if (gone.length) await (await pool()).query("delete from push_tokens where token = any($1)", [gone]);
  } catch (e) {
    console.warn(`push: ${(e as Error).message}`);
  }
}
