import "server-only";
import { createSign } from "node:crypto";
import { cleanEnv } from "../env";

/**
 * A small client for Enable Banking's account-information API (https://enablebanking.com/docs/api/reference/).
 * Only the owner uses it, with the application set in the environment (see `envCredentials`).
 */

const API = "https://api.enablebanking.com";

export interface AppCredentials {
  appId: string;
  /** The application's private RSA key, PEM. */
  privateKey: string;
}

export class EnableBankingError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * The owner's Enable Banking application: ENABLE_BANKING_APP_ID and ENABLE_BANKING_PRIVATE_KEY, the key as
 * the downloaded PEM (newlines kept, or written as \n) or that PEM in base64. Undefined when either is missing.
 */
export function envCredentials(env: Record<string, string | undefined> = process.env): AppCredentials | undefined {
  const appId = cleanEnv(env.ENABLE_BANKING_APP_ID);
  let key = cleanEnv(env.ENABLE_BANKING_PRIVATE_KEY);
  if (!appId || !key) return undefined;
  key = key.includes("BEGIN") ? key.replace(/\\n/g, "\n") : Buffer.from(key, "base64").toString("utf8");
  return { appId, privateKey: key };
}

/**
 * The member in front of the screen. Banks limit how often an app may read without them (PSD2: four times a
 * day), so the sync passes these on to show the member is there.
 */
export interface Psu {
  ip?: string;
  userAgent?: string;
}

const base64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

/** The JWT Enable Banking expects: RS256, the app id as `kid`, valid for an hour. */
export function signJwt({ appId, privateKey }: AppCredentials, now = Date.now()): string {
  const iat = Math.floor(now / 1000);
  const header = base64url(JSON.stringify({ typ: "JWT", alg: "RS256", kid: appId }));
  const body = base64url(JSON.stringify({ iss: "enablebanking.com", aud: "api.enablebanking.com", iat, exp: iat + 3600 }));
  const signature = createSign("RSA-SHA256").update(`${header}.${body}`).sign(privateKey);
  return `${header}.${body}.${base64url(signature)}`;
}

async function call<T>(creds: AppCredentials, method: string, path: string, body?: unknown, psu?: Psu): Promise<T> {
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${signJwt(creds)}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(psu?.ip ? { "Psu-Ip-Address": psu.ip } : {}),
      ...(psu?.userAgent ? { "Psu-User-Agent": psu.userAgent } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  if (!res.ok) {
    let message = text.slice(0, 300);
    try {
      const err = JSON.parse(text);
      message = err.message ?? err.detail ?? err.error ?? message;
    } catch {}
    throw new EnableBankingError(res.status, typeof message === "string" ? message : JSON.stringify(message));
  }
  return (text ? JSON.parse(text) : {}) as T;
}

export interface Aspsp {
  name: string;
  country: string;
  maximum_consent_validity?: number;
}

/** The banks Enable Banking offers in `country` (two letters). Also how a new app's credentials are checked. */
export async function listAspsps(creds: AppCredentials, country: string): Promise<Aspsp[]> {
  const data = await call<{ aspsps: Aspsp[] }>(creds, "GET", `/aspsps?country=${encodeURIComponent(country)}&psu_type=personal`);
  return data.aspsps;
}

/** Starts the bank's consent flow; the member is sent to `url` and comes back to `redirectUrl` with `code` and `state`. */
export async function startAuthorization(
  creds: AppCredentials,
  opts: { bank: string; country: string; redirectUrl: string; state: string; validUntil: Date },
): Promise<{ url: string }> {
  return call(creds, "POST", "/auth", {
    access: { valid_until: opts.validUntil.toISOString().replace(/\.\d{3}Z$/, "Z") },
    aspsp: { name: opts.bank, country: opts.country },
    state: opts.state,
    redirect_url: opts.redirectUrl,
    psu_type: "personal",
  });
}

export interface BankAccount {
  uid: string;
  currency?: string;
  name?: string;
  account_id?: { iban?: string } | null;
}

export interface BankSession {
  session_id: string;
  accounts: BankAccount[];
  access: { valid_until: string };
}

export async function createSession(creds: AppCredentials, code: string): Promise<BankSession> {
  return call(creds, "POST", "/sessions", { code });
}

export async function deleteSession(creds: AppCredentials, sessionId: string): Promise<void> {
  await call(creds, "DELETE", `/sessions/${encodeURIComponent(sessionId)}`);
}

/** A transaction as Enable Banking returns it; only the fields the import reads. */
export interface BankTransaction {
  entry_reference?: string | null;
  transaction_id?: string | null;
  transaction_amount: { amount: string; currency: string };
  credit_debit_indicator?: "CRDT" | "DBIT";
  status?: string;
  booking_date?: string | null;
  value_date?: string | null;
  transaction_date?: string | null;
  creditor?: { name?: string | null } | null;
  debtor?: { name?: string | null } | null;
  remittance_information?: string[] | null;
  bank_transaction_code?: { code?: string | null } | null;
}

/** Every transaction of `accountUid` since `from` ("YYYY-MM-DD"), following the continuation keys. */
export async function listTransactions(creds: AppCredentials, accountUid: string, from: string, psu?: Psu): Promise<BankTransaction[]> {
  const all: BankTransaction[] = [];
  let key: string | undefined;
  for (let page = 0; page < 100; page++) {
    const query = new URLSearchParams({ date_from: from, ...(key ? { continuation_key: key } : {}) });
    const data = await call<{ transactions?: BankTransaction[]; continuation_key?: string | null }>(
      creds,
      "GET",
      `/accounts/${encodeURIComponent(accountUid)}/transactions?${query}`,
      undefined,
      psu,
    );
    all.push(...(data.transactions ?? []));
    if (!data.continuation_key) break;
    key = data.continuation_key;
  }
  return all;
}
