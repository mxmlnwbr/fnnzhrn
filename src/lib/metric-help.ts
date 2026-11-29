/**
 * Short explanations of the depot's figures, shown behind the «?» next to each one. They describe
 * how `summarize`, `buildHistory` and `incomeOverview` in `portfolio.ts` compute them, so keep them
 * in step when those change.
 */
export const HELP = {
  netWorth:
    "Alles zusammen: der aktuelle Wert aller Positionen plus die Saldi deiner Konten, umgerechnet in die Basiswährung zum heutigen Wechselkurs.",
  split: "Wie viel deines Vermögens in Positionen (Aktien, ETFs, Fonds, Krypto) steckt und wie viel auf Konten liegt.",
  today:
    "Wie sich der Wert deiner Positionen seit dem letzten Schlusskurs verändert hat. Konten zählen nicht mit. Fonds mit nur einem Kurs pro Tag zeigen die letzte Veränderung.",
  unrealized:
    "Gewinn oder Verlust der Positionen, die du noch hältst: aktueller Wert minus Einstand. Realisiert ist er erst, wenn du verkaufst. Der Prozentwert bezieht sich auf den Einstand. Dividenden sind nicht eingerechnet.",
  totalReturn:
    "Was deine Anlagen bisher insgesamt eingebracht haben: Gewinn/Verlust der gehaltenen Positionen + realisierte Gewinne aus Verkäufen + Dividenden (netto) − Depotgebühren. Der Prozentwert bezieht sich auf die Summe aller Käufe.",
  history:
    "Marktwert: Wert deiner Positionen an jedem Tag. Netto investiert: Käufe minus Verkäufe, zum Preis der Transaktion. Die Zahl oben ist der Gewinn im gewählten Zeitraum ohne Einzahlungen: Wertzuwachs minus das Geld, das du in dieser Zeit neu investiert hast. Konten sind nicht enthalten.",
  quantity: "Wie viele Stücke oder Anteile du hältst.",
  cost: "Was du für die gehaltenen Stücke bezahlt hast, inklusive Kaufgebühren, nach Durchschnittskosten. Verkaufst du einen Teil, sinkt der Einstand anteilig.",
  value: "Anzahl × aktueller Kurs, umgerechnet in die Basiswährung.",
  dayChange: "Kursveränderung seit dem letzten Schlusskurs, in Prozent.",
  performance: "Aktueller Wert gegenüber dem Einstand, in Prozent. Dividenden und realisierte Gewinne sind nicht eingerechnet.",
  weight: "Anteil der Position am Wert aller Positionen. Konten zählen hier nicht mit.",
  allocation:
    "Aufteilung: wie sich dein Vermögen inklusive Konten auf Anlageklassen, Sektoren, Währungen oder einzelne Titel verteilt. Umschichten: berechnet, was du kaufen oder verkaufen müsstest, damit deine Aktien und Aktienfonds deinen Zielgewichten entsprechen.",
  rebalanceNow: "Heutiger Anteil des Titels am Wert aller Aktien und Aktienfonds.",
  rebalanceTarget: "Der Anteil, den du für diesen Titel anstrebst. Titel ohne Ziel bleiben, wie sie sind.",
  rebalanceTrade:
    "Betrag, den du kaufen (+) oder verkaufen (−) müsstest, um das Ziel zu erreichen. Bei «Nur kaufen» wird nur neues Geld verteilt, ohne etwas zu verkaufen.",
  dividends:
    "Netto erhalten: Dividenden nach Abzug der Verrechnungs- oder Quellensteuer. Brutto: vor Steuern. Letzte 12 Monate: netto erhaltene Dividenden im letzten Jahr.",
  fees: "Handelsgebühren aller Käufe und Verkäufe plus die Depotgebühren. Ø pro Trade und der Anteil am Handelsvolumen (Summe aller Käufe und Verkäufe) zeigen, wie teuer dein Handeln ist.",
  cash: "Saldi deiner Bank-, Broker- und Vorsorgekonten, von Hand erfasst oder importiert. Sie zählen zum Vermögen, aber nicht zu Gewinn/Verlust oder Gesamtrendite.",
} as const;
