import type { Metadata } from "next";
import { LegalPage, type LegalSection, OPERATOR } from "@/components/site/LegalPage";
import "../site.css";

export const metadata: Metadata = {
  title: "Datenschutz · fnnzhrn",
  description: "Welche Daten fnnzhrn auf fnnzhrn.ch und in der App bearbeitet, wozu und bei wem.",
  alternates: { canonical: "/datenschutz" },
};

const mail = <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>;

const SECTIONS: LegalSection[] = [
  {
    heading: "Verantwortlich",
    paragraphs: [
      <>
        Verantwortlich für die Datenbearbeitung auf fnnzhrn.ch und in der fnnzhrn-App ist {OPERATOR.name}, {OPERATOR.business},{" "}
        {OPERATOR.address}, {mail}. Diese Erklärung richtet sich nach dem Schweizer Datenschutzgesetz (DSG).
      </>,
    ],
  },
  {
    heading: "Konto",
    paragraphs: [
      "Für die Tools brauchst du ein Konto. Dafür speichern wir deine E-Mail-Adresse und dein Passwort (nur als Hash, nie im Klartext) sowie die Sitzung, mit der du angemeldet bleibst. Im Browser ist das ein Cookie, in der App ein Eintrag im geschützten Schlüsselbund des Geräts.",
      "E-Mails zum Bestätigen der Adresse und zum Zurücksetzen des Passworts verschicken wir über Resend.",
    ],
  },
  {
    heading: "Deine Finanzdaten",
    paragraphs: [
      "Was du in Depot und Finanzen einträgst, speichern wir in deinem Konto: Transaktionen und Positionen, Bargeld, Einkommen, Fixkosten, Budgets und Ausgaben. Diese Daten brauchen wir nur, um sie dir anzuzeigen und auszuwerten. Andere Mitglieder sehen sie nicht.",
      "Kurse und Firmenangaben holt der Server bei Yahoo Finance. Dabei gehen nur Ticker-Symbole hinaus, keine Angaben über dich.",
      "Lädst du einen Bankbeleg hoch (PDF oder Screenshot), liest ihn unser Server, um das Formular auszufüllen. Der Beleg wird dabei weder gespeichert noch an Dritte weitergegeben; nur die ISIN geht an Yahoo Finance, um den Ticker zu finden.",
      "Das Widget auf dem Home-Bildschirm bekommt von der App nur den Betrag des Tagesbudgets. Er bleibt auf deinem Gerät.",
    ],
  },
  {
    heading: "Bankverbindung",
    paragraphs: [
      "Verbindest du ein Bankkonto, liest fnnzhrn über Enable Banking Oy (Finnland), einen nach PSD2 zugelassenen Dienst, die Umsätze dieses Kontos. Du gibst den Zugriff bei deiner Bank selbst frei und kannst ihn jederzeit trennen. Gespeichert werden die Ausgaben, die im Budget erscheinen.",
    ],
  },
  {
    heading: "Assistent",
    paragraphs: [
      "Der Assistent auf fnnzhrn.ch läuft mit deinem eigenen Claude-API-Key. Was du ihn fragst, geht mit den nötigen Daten aus deinem Konto an Anthropic (USA). Den Key und deine Gespräche speichern wir in deinem Konto. Ohne Key ist der Assistent aus.",
    ],
  },
  {
    heading: "Hosting und Speicherung",
    paragraphs: [
      "Die Webseite und der Server laufen bei Vercel Inc., die Datenbank bei Neon, beide in Frankfurt (EU). Beim Aufruf verarbeitet Vercel technisch nötige Daten wie IP-Adresse, Zeitpunkt, Adresse, Browser und Betriebssystem, um die Seite auszuliefern und vor Missbrauch zu schützen.",
      "Vercel und Neon sind US-Firmen, Anthropic ebenfalls. Für Übermittlungen in die USA stützen sie sich auf die vom Gesetz vorgesehenen Garantien.",
    ],
  },
  {
    heading: "Kein Tracking",
    paragraphs: [
      "fnnzhrn zeigt keine Werbung, nutzt keine Analyse- oder Tracking-Dienste und gibt deine Daten nicht weiter oder verkauft sie.",
    ],
  },
  {
    heading: "Deine Rechte",
    paragraphs: [
      <>
        Du kannst jederzeit Auskunft über deine Daten verlangen oder sie berichtigen lassen. Schreib dafür an {mail}. Dein
        Konto mit allen Daten löschst du selbst, in der App unter Konto oder auf der Website im Kontomenü; die Daten sind
        dann aus der Datenbank entfernt und verschwinden mit der Zeit auch aus den Sicherungskopien.
      </>,
    ],
  },
];

export default function Datenschutz() {
  return <LegalPage title="Datenschutz" lead="Welche Daten fnnzhrn auf fnnzhrn.ch und in der App bearbeitet, wozu und bei wem." sections={SECTIONS} />;
}
