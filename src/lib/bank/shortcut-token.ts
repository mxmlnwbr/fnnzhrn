import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { Pool } from "pg";
import { getPool } from "../db";

let tableReady: Promise<unknown> | undefined;

/** Created on first use, like the budgets table. */
function ensureTable(pool: Pool) {
  tableReady ??= pool
    .query(
      `create table if not exists shortcut_tokens (
         user_id text primary key references "user" ("id") on delete cascade,
         token_hash text not null unique,
         created_at timestamptz not null default now()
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

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * A new key for the owner's Apple Pay shortcut (see /api/bank/tap), replacing the one before. Only its hash is
 * kept, so it's shown once.
 */
export async function createShortcutToken(userId: string): Promise<string> {
  const token = `fz_${randomBytes(24).toString("base64url")}`;
  await (await pool()).query(
    `insert into shortcut_tokens (user_id, token_hash) values ($1, $2)
     on conflict (user_id) do update set token_hash = excluded.token_hash, created_at = now()`,
    [userId, hash(token)],
  );
  return token;
}

/** When the owner's key was made, or null without one. */
export async function shortcutTokenCreated(userId: string): Promise<Date | null> {
  const { rows } = await (await pool()).query("select created_at from shortcut_tokens where user_id = $1", [userId]);
  return rows[0]?.created_at ?? null;
}

export async function deleteShortcutToken(userId: string) {
  await (await pool()).query("delete from shortcut_tokens where user_id = $1", [userId]);
}

/** Whose key `token` is, as long as that account is still the approved owner; else null. */
export async function shortcutTokenUser(token: string): Promise<string | null> {
  if (!/^fz_[\w-]{20,}$/.test(token)) return null;
  const { rows } = await (await pool()).query(
    `select t.user_id from shortcut_tokens t join "user" u on u.id = t.user_id
     where t.token_hash = $1 and u.owner and u.authorized`,
    [hash(token)],
  );
  return rows[0]?.user_id ?? null;
}
