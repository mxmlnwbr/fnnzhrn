import { AssistantDock } from "@/components/Assistant";
import { ProjectCard } from "@/components/site/ProjectCard";
import { reveal } from "@/components/site/reveal";
import { SiteHeader } from "@/components/site/SiteHeader";
import { TickerBackground } from "@/components/site/TickerBackground";
import { WeberStudioCredit } from "@/components/site/WeberStudioCredit";
import { currentUser } from "@/lib/session";
import "./site.css";

const CHART = "M0 60.0 L6.25 62.5 L12.5 54.0 L18.75 54.5 L25 50.9 L31.25 55.6 L37.5 57.8 L43.75 61.1 L50 62.0 L56.25 58.0 L62.5 57.3 L68.75 56.3 L75 62.5 L81.25 64.3 L87.5 59.5 L93.75 57.7 L100 59.1 L106.25 56.1 L112.5 53.7 L118.75 52.1 L125 46.3 L131.25 49.4 L137.5 51.4 L143.75 44.9 L150 41.9 L156.25 41.3 L162.5 49.3 L168.75 43.4 L175 45.3 L181.25 41.3 L187.5 32.0 L193.75 31.9 L200 25.6 L206.25 25.5 L212.5 27.3 L218.75 30.1 L225 26.0 L231.25 23.3 L237.5 28.3 L243.75 37.3 L250 31.3 L256.25 33.7 L262.5 28.9 L268.75 32.9 L275 40.6 L281.25 32.1 L287.5 28.3 L293.75 33.0 L300 24.8 L306.25 29.4 L312.5 37.5 L318.75 32.8 L325 29.8 L331.25 21.5 L337.5 21.3 L343.75 20.8 L350 16.2 L356.25 10.9 L362.5 13.5 L368.75 14.1 L375 17.7 L381.25 18.4 L387.5 23.8 L393.75 25.5 L400 23.5 L406.25 23.8 L412.5 17.7 L418.75 26.4 L425 32.5 L431.25 28.5 L437.5 25.2 L443.75 35.9 L450 36.6 L456.25 34.6 L462.5 34.5 L468.75 34.5 L475 26.5 L481.25 25.3 L487.5 29.1 L493.75 28.9 L500 30.7 L506.25 27.9 L512.5 27.7 L518.75 23.5 L525 20.4 L531.25 31.4 L537.5 22.3 L543.75 20.5 L550 20.1 L556.25 21.1 L562.5 16.4 L568.75 18.2 L575 12.6 L581.25 11.0 L587.5 10.7 L593.75 8.7 L600 4.0";
const LETTERS = ["f", "n", "n", "z", "h", "r", "n"];

const iconProps = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

const TOOLS = [
  {
    href: "/depot",
    title: "Depot",
    text: "Unser Portfolio-Tracker",
    icon: (
      <svg {...iconProps}>
        <path d="M21 12a9 9 0 1 1-9-9v9z" />
        <path d="M15 3.5A9 9 0 0 1 20.5 9H15z" />
      </svg>
    ),
  },
  {
    href: "/budget",
    title: "Finanzen",
    text: "Einkommen, Fixkosten und wie viel du investierst",
    icon: (
      <svg {...iconProps}>
        <rect x="2" y="6" width="20" height="14" rx="2" />
        <path d="M2 10h20" />
        <path d="M16 15h2" />
        <path d="M6 6V4h12v2" />
      </svg>
    ),
  },
  {
    href: "/cockpit",
    title: "Cockpit",
    text: "Depot, Märkte, News und Chancen auf einen Blick",
    icon: (
      <svg {...iconProps}>
        <rect x="3" y="3" width="7" height="9" rx="1" />
        <rect x="14" y="3" width="7" height="5" rx="1" />
        <rect x="14" y="12" width="7" height="9" rx="1" />
        <rect x="3" y="16" width="7" height="5" rx="1" />
      </svg>
    ),
  },
];

export default async function Home() {
  const user = await currentUser();
  return (
    <>
      <div className="site">
        <TickerBackground />
        <SiteHeader email={user?.email ?? null} />
        <main>
          <span className="badge site-reveal" style={reveal(0.05)}>
            We talk about money
          </span>
          <h1 aria-label="fnnzhrn.">
            <span aria-hidden>
              {LETTERS.map((c, i) => (
                <span key={i} className="ch" style={{ "--i": i } as React.CSSProperties}>
                  {c}
                </span>
              ))}
              <span className="ch dot" style={{ "--i": LETTERS.length } as React.CSSProperties}>
                .
              </span>
            </span>
          </h1>

          <div className="chart-wrap">
            <svg className="chart" viewBox="0 0 600 72" preserveAspectRatio="none" aria-hidden>
              <defs>
                <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="currentColor" stopOpacity="0.18" />
                  <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path className="area" fill="url(#fill)" d={`${CHART} L600 72 L0 72 Z`} />
              <path className="line site-draw" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" d={CHART} />
              <path className="site-shimmer" fill="none" stroke="#fff" strokeOpacity="0.7" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" d={CHART} />
            </svg>
            <span className="chart-dot" aria-hidden />
          </div>

          <h2 className="site-reveal" style={reveal(1.1)}>
            Tools
          </h2>
          <ul>
            {TOOLS.map((t, i) => (
              <li key={t.href} className="site-reveal" style={reveal(1.25 + i * 0.1)}>
                <ProjectCard {...t} locked={!user} />
              </li>
            ))}
          </ul>
          {!user && (
            <p className="hint site-reveal" style={reveal(1.5)}>
              Die Tools sind für Mitglieder. <a href="/login">Anmelden</a>, um sie zu öffnen.
            </p>
          )}
        </main>
        <footer className="site-reveal" style={reveal(1.6)}>
          © fnnzhrn · Keine Anlageberatung · <a href="/support">Support</a> · <a href="/datenschutz">Datenschutz</a> · <WeberStudioCredit />
        </footer>
      </div>
      {user?.authorized && <AssistantDock />}
    </>
  );
}
