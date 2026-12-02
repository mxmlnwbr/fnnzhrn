"use server";

import { refresh } from "next/cache";
import { getPool } from "@/lib/db";
import { sendMail, siteUrl } from "@/lib/mail";
import { currentUser } from "@/lib/session";

async function requireOwnerPool() {
  const user = await currentUser();
  if (!user?.owner) throw new Error("Nur für den Besitzer");
  return getPool()!;
}

/** Lets the account use the tools and tells its owner by email. */
export async function approve(id: string) {
  const pool = await requireOwnerPool();
  const { rows } = await pool.query<{ email: string }>(
    `update "user" set authorized = true, "updatedAt" = now() where id = $1 and authorized is not true returning email`,
    [id],
  );
  if (rows[0])
    await sendMail(
      rows[0].email,
      "Dein fnnzhrn-Konto ist freigeschaltet",
      `Dein Konto bei fnnzhrn ist freigeschaltet. Melde dich in der App oder auf ${siteUrl()}/login an.`,
    ).catch((error) => console.error("Couldn't send the approval email", error));
  refresh();
}

/** Deletes an account that is still waiting; it has no data yet. */
export async function decline(id: string) {
  const pool = await requireOwnerPool();
  await pool.query(`delete from "user" where id = $1 and authorized is not true and owner is not true`, [id]);
  refresh();
}
