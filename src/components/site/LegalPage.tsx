import Link from "next/link";
import { reveal } from "@/components/site/reveal";
import { WeberStudioCredit } from "@/components/site/WeberStudioCredit";

/** Who runs fnnzhrn, for the privacy and support pages (and the App Store listing that links to them). */
export const OPERATOR = {
  name: "Maximilian Weber",
  business: "Weber Studio",
  address: "Wylenstrasse 14, 6440 Brunnen, CH",
  email: "max@weberstudio.ch",
};

export interface LegalSection {
  heading: string;
  paragraphs: React.ReactNode[];
}

/** A plain text page in the look of the site: brand link, title, lead and sections. */
export function LegalPage({ title, lead, sections }: { title: string; lead: React.ReactNode; sections: LegalSection[] }) {
  return (
    <div className="site">
      <main className="legal">
        <Link className="brand-link site-reveal" href="/" style={reveal(0)}>
          fnnzhrn<span className="dot">.</span>
        </Link>
        <h1 className="site-reveal" style={reveal(0.1)}>
          {title}
        </h1>
        <p className="lead site-reveal" style={reveal(0.2)}>
          {lead}
        </p>
        <div className="site-reveal" style={reveal(0.3)}>
          {sections.map((s) => (
            <section key={s.heading}>
              <h2>{s.heading}</h2>
              {s.paragraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </section>
          ))}
        </div>
      </main>
      <footer>
        © fnnzhrn · <Link href="/support">Support</Link> · <Link href="/datenschutz">Datenschutz</Link> · <WeberStudioCredit />
      </footer>
    </div>
  );
}
