import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getPool } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { approve, decline } from "./actions";
import { DeclineButton } from "./DeclineButton";
import "../site.css";

export const metadata: Metadata = { title: "Freigaben · fnnzhrn" };

type Pending = { id: string; email: string; emailVerified: boolean; createdAt: Date };

const date = new Intl.DateTimeFormat("de-CH", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Zurich" });

/** The owner's list of new accounts that wait for approval. */
export default async function Freigaben() {
  const user = await currentUser();
  if (!user?.owner) redirect("/login?next=/freigaben");
  const { rows } = await getPool()!.query<Pending>(
    `select id, email, "emailVerified", "createdAt" from "user" where authorized is not true order by "createdAt" desc`,
  );
  return (
    <div className="site">
      <main className="legal">
        <Link className="brand-link" href="/">
          fnnzhrn<span className="dot">.</span>
        </Link>
        <h1>Freigaben</h1>
        <p className="lead">Neue Konten warten hier, bis du sie freischaltest. Erst dann sehen sie Depot, Finanzen und Cockpit.</p>
        {rows.length === 0 ? (
          <p>Keine Konten offen.</p>
        ) : (
          rows.map((r) => (
            <section key={r.id} className="card" style={{ marginBottom: 12 }}>
              <h2 style={{ wordBreak: "break-all" }}>{r.email}</h2>
              <p>
                Erstellt {date.format(r.createdAt)} · {r.emailVerified ? "E-Mail bestätigt" : "E-Mail noch nicht bestätigt"}
              </p>
              <div style={{ display: "flex", gap: 8 }}>
                <form action={approve.bind(null, r.id)}>
                  <button className="pill-btn approve">Freischalten</button>
                </form>
                <form action={decline.bind(null, r.id)}>
                  <DeclineButton email={r.email} />
                </form>
              </div>
            </section>
          ))
        )}
      </main>
    </div>
  );
}
