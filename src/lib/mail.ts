import "server-only";
import { Resend } from "resend";
import { cleanEnv } from "./env";

/** Sends a plain-text email through Resend from EMAIL_FROM (Resend's test sender only reaches the Resend account itself). */
export async function sendMail(to: string | string[], subject: string, text: string) {
  const resend = new Resend(cleanEnv(process.env.RESEND_API_KEY));
  const from = cleanEnv(process.env.EMAIL_FROM) ?? "fnnzhrn <onboarding@resend.dev>";
  const { error } = await resend.emails.send({ from, to, subject, text });
  if (error) throw new Error(`Couldn't send the email: ${error.message}`);
}

/** The site's public address for links in emails. */
export function siteUrl() {
  return (cleanEnv(process.env.BETTER_AUTH_URL) ?? "https://www.fnnzhrn.ch").replace(/\/$/, "");
}
