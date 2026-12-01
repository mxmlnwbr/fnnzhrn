import "server-only";
import type { Pool } from "pg";
import { getPool } from "../db";
import { decrypt } from "../secret-box";
import { type AppCredentials, type BankAccount, envCredentials } from "./enable-banking";

let tableReady: Promise<unknown> | undefined;

/** Created on first use, like the budgets table. */
function ensureTable(pool: Pool) {
  tableReady ??= pool
    .query(
      `create table if not exists bank_connections (
         user_id text primary key references "user" ("id") on delete cascade,
         app_id text not null,
         private_key text not null,
         country text not null default 'LT',
         bank text not null default 'Revolut',
         pending_state text,
         session_id text,
         accounts jsonb,
         valid_until timestamptz,
         synced_at timestamptz,
         updated_at timestamptz not null default now()
       )`,
    )
    // The app now comes from the environment; rows from when each member stored their own keep theirs.
    .then(() => pool.query("alter table bank_connections alter column app_id drop not null, alter column private_key drop not null"))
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

export interface BankConnection {
  creds: AppCredentials;
  country: string;
  bank: string;
  pendingState: string | null;
  sessionId: string | null;
  accounts: BankAccount[];
  validUntil: Date | null;
  syncedAt: Date | null;
}

/**
 * The owner's connection, or null when there is no Enable Banking app to call: the one from the environment,
 * else one stored earlier (unreadable after a change of the session secret).
 */
export async function loadConnection(userId: string): Promise<BankConnection | null> {
  const { rows } = await (await pool()).query("select * from bank_connections where user_id = $1", [userId]);
  const r = rows[0];
  let creds = envCredentials();
  if (!creds && r?.app_id && r.private_key) {
    try {
      creds = { appId: r.app_id, privateKey: decrypt(r.private_key) };
    } catch {}
  }
  if (!creds) return null;
  return {
    creds,
    country: r?.country ?? "LT",
    bank: r?.bank ?? "Revolut",
    pendingState: r?.pending_state ?? null,
    sessionId: r?.session_id ?? null,
    accounts: r?.accounts ?? [],
    validUntil: r?.valid_until ?? null,
    syncedAt: r?.synced_at ?? null,
  };
}

export async function savePendingState(userId: string, state: string, country: string) {
  await (await pool()).query(
    `insert into bank_connections (user_id, pending_state, country) values ($1, $2, $3)
     on conflict (user_id) do update set pending_state = excluded.pending_state, country = excluded.country, updated_at = now()`,
    [userId, state, country],
  );
}

export async function saveSession(userId: string, sessionId: string, accounts: BankAccount[], validUntil: string) {
  await (await pool()).query(
    `update bank_connections set pending_state = null, session_id = $2, accounts = $3, valid_until = $4, synced_at = null, updated_at = now()
     where user_id = $1`,
    [userId, sessionId, JSON.stringify(accounts), validUntil],
  );
}

export async function markSynced(userId: string) {
  await (await pool()).query("update bank_connections set synced_at = now() where user_id = $1", [userId]);
}

export async function deleteConnection(userId: string) {
  await (await pool()).query("delete from bank_connections where user_id = $1", [userId]);
}

/** What the Finanzen page shows; never the key itself. */
export interface BankStatus {
  connected: boolean;
  appId?: string;
  country?: string;
  bank?: string;
  linked: boolean;
  accounts: { currency?: string; iban?: string }[];
  validUntil?: string;
  syncedAt?: string;
}

export function bankStatus(c: BankConnection | null): BankStatus {
  if (!c) return { connected: false, linked: false, accounts: [] };
  const linked = !!c.sessionId && !!c.validUntil && c.validUntil.getTime() > Date.now();
  return {
    connected: true,
    appId: c.creds.appId,
    country: c.country,
    bank: c.bank,
    linked,
    accounts: c.accounts.map((a) => ({ currency: a.currency, iban: a.account_id?.iban })),
    ...(c.validUntil ? { validUntil: c.validUntil.toISOString() } : {}),
    ...(c.syncedAt ? { syncedAt: c.syncedAt.toISOString() } : {}),
  };
}

/** Where the bank sends the owner back to; it must be one of the redirect URLs of the Enable Banking app. */
export const callbackUrl = (request: Request) => `${new URL(request.url).origin}/api/bank/callback`;
