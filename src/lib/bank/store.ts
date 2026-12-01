import "server-only";
import type { Pool } from "pg";
import { getPool } from "../db";
import { decrypt, encrypt } from "../secret-box";
import type { AppCredentials, BankAccount } from "./enable-banking";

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

/** The member's connection, or null when there is none (or its key can't be read after a secret change). */
export async function loadConnection(userId: string): Promise<BankConnection | null> {
  const { rows } = await (await pool()).query("select * from bank_connections where user_id = $1", [userId]);
  const r = rows[0];
  if (!r) return null;
  let privateKey: string;
  try {
    privateKey = decrypt(r.private_key);
  } catch {
    return null;
  }
  return {
    creds: { appId: r.app_id, privateKey },
    country: r.country,
    bank: r.bank,
    pendingState: r.pending_state,
    sessionId: r.session_id,
    accounts: r.accounts ?? [],
    validUntil: r.valid_until,
    syncedAt: r.synced_at,
  };
}

/** Stores a (new) Enable Banking app; any earlier bank session is dropped with the old app. */
export async function saveApp(userId: string, creds: AppCredentials, country: string) {
  await (await pool()).query(
    `insert into bank_connections (user_id, app_id, private_key, country) values ($1, $2, $3, $4)
     on conflict (user_id) do update set app_id = excluded.app_id, private_key = excluded.private_key, country = excluded.country,
       pending_state = null, session_id = null, accounts = null, valid_until = null, synced_at = null, updated_at = now()`,
    [userId, creds.appId, encrypt(creds.privateKey), country],
  );
}

export async function savePendingState(userId: string, state: string, country: string) {
  await (await pool()).query("update bank_connections set pending_state = $2, country = $3, updated_at = now() where user_id = $1", [
    userId,
    state,
    country,
  ]);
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

/** Where the bank sends the member back to; it must be one of the redirect URLs of their Enable Banking app. */
export const callbackUrl = (request: Request) => `${new URL(request.url).origin}/api/bank/callback`;
