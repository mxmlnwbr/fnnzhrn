/** Trims whitespace and stray quotes that secret managers sometimes keep around values. */
export function cleanEnv(value: string | undefined): string | undefined {
  return value?.trim().replace(/^(["'])(.*)\1$/, "$2").trim() || undefined;
}

/** Sign-in and sync need the database, a secret for sessions and a way to send confirmation and password-reset emails. */
export function syncConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(cleanEnv(env.DATABASE_URL) && cleanEnv(env.BETTER_AUTH_SECRET) && cleanEnv(env.RESEND_API_KEY));
}

/**
 * pg treats sslmode prefer/require/verify-ca as verify-full today but warns that v9 will weaken them to libpq
 * semantics. Pinning verify-full keeps the certificate check and silences the warning; Neon's URLs carry require.
 */
export function withStrictSsl(url: string): string {
  return url.replace(/([?&]sslmode=)(prefer|require|verify-ca)(?=&|$)/, "$1verify-full");
}
