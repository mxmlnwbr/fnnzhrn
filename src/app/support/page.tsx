import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, type LegalSection, OPERATOR } from "@/components/site/LegalPage";
import "../site.css";

export const metadata: Metadata = {
  title: "Support · fnnzhrn",
  description: "Hilfe zu fnnzhrn: Konto, App, Widget und Kontakt.",
  alternates: { canonical: "/support" },
};

const mail = <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>;

const SECTIONS: LegalSection[] = [
  {
    heading: "Kontakt",
    paragraphs: [<>Fragen, Fehler oder Wünsche: schreib an {mail}. Du bekommst in der Regel innert ein paar Tagen eine Antwort.</>],
  },
  {
    heading: "Konto",
    paragraphs: [
      <>
        Ein Konto legst du auf <Link href="/login">fnnzhrn.ch</Link> an. fnnzhrn ist für einen Freundeskreis gedacht; neue Konten werden deshalb von Hand
        freigeschaltet. Dein Passwort setzt du auf der Anmeldeseite unter «Passwort vergessen» zurück.
      </>,
      <>
        Dein Konto mit allen Daten löschst du selbst: in der App unter Konto → «Konto löschen …», auf der Website im
        Kontomenü oben rechts. Du bestätigst es mit deinem Passwort. Ohne Passwort schreib an {mail}.
      </>,
    ],
  },
  {
    heading: "App",
    paragraphs: [
      "In der App meldest du dich mit demselben Konto an wie auf fnnzhrn.ch. Depot und Finanzen zeigen dieselben Daten; was du in der App einträgst, siehst du auch im Web.",
      "Das Widget «Tagesbudget» fügst du auf dem Home-Bildschirm hinzu: lange drücken, auf + tippen und fnnzhrn wählen. Es zeigt die Werte, die die App zuletzt geschickt hat; öffne die App, damit es aktuell bleibt.",
    ],
  },
  {
    heading: "Keine Anlageberatung",
    paragraphs: ["fnnzhrn hilft dir, den Überblick zu behalten. Die Zahlen und Auswertungen sind keine Anlage-, Steuer- oder Finanzberatung."],
  },
];

export default function Support() {
  return <LegalPage title="Support" lead="Hilfe zu fnnzhrn auf dem Web und in der App." sections={SECTIONS} />;
}
