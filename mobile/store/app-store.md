# App Store: fnnzhrn 1.0

The texts and answers for App Store Connect (app 6839550823, `ch.fnnzhrn.app`). The app is German, so the
listing is German. In App Store Connect the primary language is still English (U.S.): under **App Information →
Primary Language** set it to **German**, or add German as a localization and put these texts there.

## App Information

| Field | Value |
| --- | --- |
| Name | fnnzhrn |
| Subtitle (max. 30) | Depot, Budget und Märkte |
| Category | Finance |
| Secondary category | (none) |
| Content rights | No third-party content that needs rights (prices and news come from Yahoo Finance through our server) |
| Age rating | All questions "None" / "No" → **4+**. There is no gambling, no user content and no web browser. |

## Version 1.0

**Promotional text** (max. 170, can be changed without a review)

> Dein Depot, dein Budget und die Märkte an einem Ort: Positionen mit Rendite, Fixkosten und frei Verfügbares pro Monat und ein Cockpit mit Kursen und News.

**Description** (max. 4000)

> fnnzhrn ist das Finanz-Tool eines Freundeskreises, der über Geld redet. Die App zeigt dieselben Daten wie fnnzhrn.ch, unterwegs und schnell.
>
> DEPOT
> • Vermögen, heutige Veränderung und Gesamtrendite auf einen Blick
> • Alle Positionen mit Einstand, aktuellem Wert, Rendite und Anteil
> • Bargeld und Aktien getrennt
> • Transaktionen erfassen: Käufe, Verkäufe, Dividenden
>
> FINANZEN
> • Einkommen, Fixkosten, flexibles Budget und Investitionen pro Monat
> • Sieh, was frei verfügbar bleibt
> • Ausgaben erfassen und mit dem Plan vergleichen
>
> COCKPIT
> • Indizes, Märkte und Makrodaten
> • Grösste Gewinner und Verlierer
> • News zu den Titeln in deinem Depot und anstehende Quartalszahlen
>
> Du meldest dich mit deinem fnnzhrn-Konto an. Was du in der App einträgst, siehst du auch im Web.
>
> fnnzhrn ist ein Werkzeug für den Überblick, keine Anlageberatung.

**Keywords** (max. 100, comma-separated without spaces)

> depot,portfolio,aktien,etf,budget,finanzen,fixkosten,börse,märkte,dividenden,rendite,sparen

**Support URL:** https://www.fnnzhrn.ch/support
**Marketing URL:** https://www.fnnzhrn.ch
**Copyright:** 2026 Maximilian Weber

**Build:** 1.0.0 (5) from TestFlight.

## Screenshots

Three for the 6.9" iPhone (1320 × 2868) in [screenshots/](screenshots/), taken with the demo account so no
real figures show: Depot, Finanzen (Monat) and Cockpit.

## App Review Information

- **Sign-in required:** yes, with the demo account **appreview@weberstudio.ch** (authorized, sample data in
  Depot and Finanzen, not the owner). Its password is not kept in the repo.
- **Contact:** Maximilian Weber, e-mail and phone.
- **Notes:**

> fnnzhrn is a private finance tool for a circle of friends; accounts are created in the app or on https://www.fnnzhrn.ch (email and password, with email confirmation) and approved by hand; until then the app shows a waiting screen with sign-out and account deletion. The demo account above is approved and has sample data in Depot (portfolio), Finanzen (budget) and Cockpit (markets). The app shows the same data as the website; it does not move money, place trades or give investment advice. Prices and news come from Yahoo Finance through our own server.

## App Privacy

Privacy Policy URL: https://www.fnnzhrn.ch/datenschutz

Data collected (none of it is used for tracking):

| Type | Linked to the user | Purpose |
| --- | --- | --- |
| Contact Info → Email Address | Yes | App Functionality |
| Financial Info → Other Financial Info (portfolio, budget, expenses) | Yes | App Functionality |
| Identifiers → User ID | Yes | App Functionality |

Not collected: location, contacts, health, browsing or search history, usage data, diagnostics, purchases.
Tracking: **No.**

## Pricing and Availability

Free. Countries as you like (Switzerland at least). For the EU, the trader status (Digital Services Act)
has to be given under **Business → Agreements** first, or the app isn't offered there.

## Deleting an account

Apple (guideline 5.1.1(v)) wants apps with accounts to let people delete their account from the app. Since 1.0.1
the app has it under **Konto → Konto löschen …** (password, then a confirmation); the web has the same in the
account menu. Version 1.0 was submitted before that, so if review flags it, point to the next build.
