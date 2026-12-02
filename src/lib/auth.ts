import "server-only";
import { expo } from "@better-auth/expo";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { getPool } from "./db";
import { cleanEnv, syncConfigured } from "./env";
import { sendMail, siteUrl } from "./mail";

function createAuth() {
  const send = sendMail;
  return betterAuth({
    database: getPool()!,
    secret: cleanEnv(process.env.BETTER_AUTH_SECRET),
    baseURL: cleanEnv(process.env.BETTER_AUTH_URL),
    // Sign-in requests are accepted from these sites besides BETTER_AUTH_URL, so a www. address or a
    // leftover BETTER_AUTH_URL from the old depot.fnnzhrn.ch project doesn't block signing in.
    // fnnzhrn:// is the iOS and Android app (mobile/); exp:// is Expo Go while developing it.
    trustedOrigins: [
      "https://fnnzhrn.ch",
      "https://www.fnnzhrn.ch",
      "fnnzhrn://",
      ...(process.env.NODE_ENV === "development" ? ["exp://", "exp://**"] : []),
    ],
    session: {
      // Stay signed in like before: a year, renewed daily while the app is used.
      expiresIn: 60 * 60 * 24 * 365,
      updateAge: 60 * 60 * 24,
    },
    user: {
      // Members delete their own account in the app or under Konto on the web; the password confirms it, as
      // sessions last a year and are rarely "fresh". Everything they stored goes with it (on delete cascade).
      deleteUser: { enabled: true },
      additionalFields: {
        // Set by hand in the database for members; everyone else can sign in but not use the tools.
        authorized: { type: "boolean", required: false, defaultValue: false, input: false },
        // Also set by hand: the one account that sees the extras (Revolut, Tagesbudget). Nobody else can turn them on.
        owner: { type: "boolean", required: false, defaultValue: false, input: false },
      },
    },
    emailAndPassword: {
      enabled: true,
      // New accounts confirm their address first, so nobody can sign up with someone else's email.
      requireEmailVerification: true,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      // Also how members from the email-link days get a password: resetting creates it.
      async sendResetPassword({ user, url }) {
        await send(
          user.email,
          "Passwort zurücksetzen bei fnnzhrn",
          `Öffne diesen Link, um ein neues Passwort für fnnzhrn festzulegen:\n\n${url}\n\nEr läuft nach einer Stunde ab. Falls du das nicht angefordert hast, ignoriere diese E-Mail.`,
        );
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      // A confirmed address waits for the owner's approval: tell the owner, who approves it under /freigaben.
      async afterEmailVerification(user) {
        if ((user as { authorized?: boolean }).authorized) return;
        const owners = await getPool()!.query<{ email: string }>(`select email from "user" where owner = true`);
        if (!owners.rowCount) return;
        await send(
          owners.rows.map((o) => o.email),
          `Neues Konto bei fnnzhrn: ${user.email}`,
          `${user.email} hat ein Konto erstellt und die E-Mail-Adresse bestätigt.\n\nFreischalten oder ablehnen:\n${siteUrl()}/freigaben`,
        ).catch((error) => console.error("Couldn't notify the owner of a new account", error));
      },
      async sendVerificationEmail({ user, url }) {
        await send(
          user.email,
          "E-Mail bestätigen bei fnnzhrn",
          `Öffne diesen Link, um deine E-Mail-Adresse zu bestätigen und dich bei fnnzhrn anzumelden:\n\n${url}\n\nFalls du dich nicht registriert hast, ignoriere diese E-Mail.`,
        );
      },
    },
    plugins: [
      // Lets the app sign in: it has no browser cookies, so it sends the session cookie from the keychain.
      expo(),
      nextCookies(),
    ],
  });
}

let instance: ReturnType<typeof createAuth> | null | undefined;

/** Better Auth, or null when sign-in isn't configured (the app then stays locked). */
export function getAuth() {
  instance ??= syncConfigured() ? createAuth() : null;
  return instance;
}

/**
 * The signed-in user, or the response to send instead: 503 without sign-in configured,
 * 401 when signed out, 403 when the account isn't authorized for the tools.
 */
export async function requireMemberUser(request: Request): Promise<{ id: string; email: string; owner?: boolean | null } | Response> {
  const auth = getAuth();
  if (!auth) return Response.json({ error: "Sign-in isn't configured" }, { status: 503 });
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Not signed in" }, { status: 401 });
  return session.user.authorized ? session.user : Response.json({ error: "Not authorized" }, { status: 403 });
}

/** The signed-in user's id, or the response to send instead (see `requireMemberUser`). */
export async function requireUser(request: Request): Promise<string | Response> {
  const user = await requireMemberUser(request);
  return user instanceof Response ? user : user.id;
}

/** The owner's id, or the response to send instead: like `requireUser`, and 403 for every other member. */
export async function requireOwner(request: Request): Promise<string | Response> {
  const user = await requireMemberUser(request);
  if (user instanceof Response) return user;
  return user.owner ? user.id : Response.json({ error: "Nur für den Besitzer" }, { status: 403 });
}
