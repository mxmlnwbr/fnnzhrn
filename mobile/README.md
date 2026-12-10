# fnnzhrn for iOS and Android

The fnnzhrn tools as a native app, built with [Expo](https://expo.dev) (React Native). It signs in with the same account as fnnzhrn.ch and uses the web app's API, so there is no second backend.

| Screen | What |
| --- | --- |
| Sign-in | Email and password. Sign-up and password reset open fnnzhrn.ch |
| Depot | Net worth, today's change, total return, gain/loss and realized, per depot or all added up; then as on the website: **Entwicklung** (market value against money put in, 1M to Alle, drag to read a day), **Aufteilung** (donut by asset class, sector, currency or position, tap a row for its share and positions), the positions, **Dividenden** and **Gebühren** per year or position, the **Konten**, and the latest transactions. The details are in `src/components/DepotDetails.tsx`, with the web app's calculations (`@core/allocation`, `@core/portfolio`). Pull to refresh |
| Transaktion erfassen | Kauf, Verkauf, Dividende or Depotgebühr for a depot, as on the website. **Screenshot wählen** (Photos, `expo-image-picker`) or **PDF-Beleg wählen** (Files) sends a Swissquote or Yuh notice to `/api/notice` and fills the form, to check before saving (see the web README, Depot) |
| Finanzen | **Heute** (only for the owner, see below): the Tagesbudget as on the website, with + and −, earlier cycles and the cycle's start day; Revolut syncs when Finanzen opens, on pull to refresh and when the app comes back to the front. **Monat**: frei verfügbar, Einkommen, Fixkosten, Investieren und Ausgaben gegen das Budget; Ausgaben erfassen (Name, Betrag, Kategorie) und mit langem Drücken löschen; die Fixkosten aus dem Plan. **Monat** also shows fixed costs and spending per category (bars). **Plan**: pro Monat oder Jahr, wohin das Einkommen geht, die Ausgaben nach Kategorie (Donut, tippen zeigt den Anteil) und alle Einträge. **Verlauf**: jedes Jahr mit Einkommen, Ausgaben, Investieren, Frei und Sparquote, die Veränderung zum Vorjahr und die Kategorien gegenüber dem Vorjahr, pro Monat oder Jahr. The statistics are in `src/components/FinanzStats.tsx`, the same calculations as the website (`categoryTotals`, `monthCategoryTotals`, `snapshotBudget`). Changes save right away to `/api/budget`; the plan itself is edited on the website |
| Cockpit | Märkte (Heute bis 1 Jahr, mit Verlauf), Marktstimmung (Fear & Greed, VIX, Put/Call), Tagesgewinner und -verlierer pro Markt, Makro (Rohstoffe, Krypto, Währungen), News zu den eigenen Aktien und die nächsten Quartalszahlen. Eigene Titel sind hervorgehoben. Same `/api/cockpit/*` routes as the web Cockpit; the lists in `src/lib/cockpit.ts` mirror `src/app/cockpit/cockpit.html` |
| Konto | Who is signed in, a link to the website, sign out |

**Tagesbudget widget** (iOS and Android): on iOS the small size shows what can still be spent today; the medium size also shows today and the next two days as they'd be if nothing more is spent, each with a bar above the line (left over) or below it (overspent). The app sends it the owner's figures whenever the budget changes (`src/lib/tagesbudget-widget.ts`), as a timeline for the next seven days, so the next day's share comes in at midnight even while the app stays closed.

New payments reach it without opening the app (`src/lib/background.ts`): whenever the budget changes on the server (a Revolut sync, an entry on the website), the server sends a silent push and the app, woken in the background, fetches the budget and updates the widget. A background task (`expo-background-task`) also syncs Revolut every half hour or so, as iOS and Android allow. Revolut itself has no push, so a payment shows up with the next of these syncs, not the moment it's made. Silent pushes need no permission prompt, but iOS doesn't deliver them to an app the user swiped away, and limits how many it delivers. The session cookie is kept in the keychain readable after the first unlock, so this also works while the phone is locked.

Push needs an APNs key on the Expo project, once: `npx eas-cli@latest credentials` → iOS → production → Push Notifications: set up a key (EAS creates it with the Apple account). Android needs Firebase (FCM) set up in EAS for push; without it only the background task runs there. Everyone else's widget, and a signed-out one, shows a dash. On iOS a tap opens Finanzen → Heute (`fnnzhrn://finanzen?view=heute`; the Finanzen tab also takes `view=month` and `view=overview`); expo-widgets has no way yet to open the app from an Android widget. On Android (`src/widgets/Tagesbudget.android.tsx`, Jetpack Compose through Glance) it looks like the medium iOS size, 4×2 cells by default; Android widgets have no timelines, so it shows the values the app last sent, until the background task or a push brings new ones. It's built with `expo-widgets` (`src/widgets/Tagesbudget.tsx`, configured in `app.json`), which adds a widget extension sharing an App Group with the app, so it's left out of builds signed with a free personal team (`FNNZHRN_PERSONAL_TEAM=1`), as is push. After changing the widget's options in `app.json`, run `npx expo prebuild` again.

Who's the owner comes from the session (`owner` on the account, set in the database); the bank routes check it again on the server.

Editing the Finanzen plan, the Cockpit's other tiles (radar, value, Buffett, takeovers, watchlist) and the assistant are still website-only.

## How it fits together

- **Shared logic.** The Depot calculation is not copied: the app imports the web app's `src/lib` as `@core/...` (see `tsconfig.json` and `metro.config.js`), e.g. `@core/portfolio` for `summarize` and `@core/market` for loading quotes. Only files without web or Node dependencies can be shared that way.
- **Sign-in.** Better Auth's Expo plugin (`@better-auth/expo`) runs on the server (`src/lib/auth.ts`) and in the app (`src/lib/auth-client.ts`). The session cookie lives in the iOS keychain / Android keystore (`expo-secure-store`) and goes along with every API call (`src/lib/api.ts`). The server trusts the app's scheme `fnnzhrn://`.
- **API address.** Production by default, at `https://www.fnnzhrn.ch` (the bare domain redirects there). For a local web app, put `EXPO_PUBLIC_API_URL=http://localhost:3000` in `mobile/.env.local` (the iOS simulator reaches the Mac at localhost). The server needs the Expo plugin, so sign-in only works against a deployment that includes it.

- **Password AutoFill.** The app claims `webcredentials:fnnzhrn.ch` (Associated Domains, in `app.config.ts`) and the website confirms it at `/.well-known/apple-app-site-association` (`src/lib/app-links.ts`). iOS then suggests the passwords saved for fnnzhrn.ch in the sign-in and offers to save new ones. This needs a production build signed by the paid developer account and the site deployed; Apple's CDN can take a while to pick up a changed file.

## Run it

Needs Xcode for iOS and Android Studio for Android.

```bash
cd mobile
npm install
npm run ios        # builds and opens the iOS simulator
npm run android    # same for an Android emulator
npm start          # just the bundler, for an app that's already installed
npm run typecheck
```

**On your own iPhone with a free Apple account** (a "personal team"): Apple doesn't allow Associated Domains there, so leave them out. Plug in the iPhone, unlock it, then:

```bash
FNNZHRN_PERSONAL_TEAM=1 npx expo run:ios --device --configuration Release
```

On the iPhone, trust the certificate once under Settings → General → VPN & Device Management. Apps from a personal team stop opening after 7 days; install again then. Password AutoFill only suggests fnnzhrn.ch's passwords in builds with Associated Domains; without them, pick the password from the key in the keyboard's bar.

The icons in `assets/images/` are drawn from the logo by `python3 scripts/make-icons.py` (needs ImageMagick).

`ios/` and `android/` are generated (Expo's Continuous Native Generation) and not committed. Change native settings in `app.json`.

## Publishing

Builds and uploads run on [EAS](https://docs.expo.dev/eas/) (`eas.json`). One-time setup:

1. An [Apple Developer Program](https://developer.apple.com/programs/) membership (99 USD a year) and, for Android, a [Google Play Console](https://play.google.com/console) account (25 USD once).
2. `npx eas-cli@latest login`. The project is already linked to the Expo account `weber-studio` (`owner` and `extra.eas.projectId` in `app.json`), at https://expo.dev/accounts/weber-studio/projects/fnnzhrn.

Then for each release:

1. **Raise the version** in `app.json` (`expo.version`, e.g. 1.0.2). Apple accepts only one release per
   version; the build number counts up by itself (`autoIncrement`, kept on EAS).
2. **Write what's new** in `store/whats-new/<version>.txt` (German, one or two sentences, max. 4000 characters).
3. **Build and upload, on this Mac:** the EAS cloud queue (free plan) often waits an hour or more, so
   builds run locally (`--local`, still with the credentials and build number from EAS). Needs Xcode,
   fastlane (`brew install fastlane`) and `LANG=en_US.UTF-8`, which CocoaPods needs. Set
   `EAS_LOCAL_BUILD_WORKINGDIR` to a folder whose path has no symlink in it, e.g.
   `~/Library/Caches/eas-fnnzhrn`: EAS's default temp folder (`/var/folders`) and `/tmp` are symlinks to
   `/private/...`, and then the widget step (expo-widgets' layout registry) can't resolve
   `src/widgets/*.tsx` and the archive fails.

   ```bash
   EAS_LOCAL_BUILD_WORKINGDIR=~/Library/Caches/eas-fnnzhrn npx eas-cli@latest build --platform ios --profile production --local --output /tmp/fnnzhrn.ipa
   infisical run --env=prod --path=/app-store -- sh -c 'K=$(mktemp); chmod 600 "$K"; printf "%s\n" "$ASC_PRIVATE_KEY" > "$K"; xcrun altool --upload-app -f /tmp/fnnzhrn.ipa -t ios --apiKey "$ASC_KEY_ID" --apiIssuer "$ASC_ISSUER_ID" --p8-file-path "$K"; rm -f "$K"'
   ```

4. **Submit for review:** EAS stops at the upload. The script creates the version in App Store Connect,
   waits until Apple has processed the build, picks it, sets "What's new" and submits it for review. After
   approval it goes live by itself.

   ```bash
   infisical run --env=prod --path=/app-store -- node scripts/submit-review.mjs
   ```

   `--dry-run` shows what it would do. It needs an App Store Connect team key (Users and Access →
   Integrations → App Store Connect API, role **App Manager**) in Infisical, project fnnzhrn, environment
   `prod`, folder `/app-store`: `ASC_KEY_ID`, `ASC_ISSUER_ID` and `ASC_PRIVATE_KEY` (the contents of the
   `.p8` file). The folder keeps it out of the sync to Vercel. The review details (demo account, notes) carry
   over from the previous version; see `store/app-store.md`.

5. **Android test build** for people outside the Play Store: an APK, built locally as well and handed
   over as a file. Java comes from Android Studio.

   ```bash
   EAS_LOCAL_BUILD_WORKINGDIR=~/Library/Caches/eas-fnnzhrn JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ANDROID_HOME="$HOME/Library/Android/sdk" \
     npx eas-cli@latest build --platform android --profile preview --local --output ~/Downloads/fnnzhrn-<version>.apk
   ```

The app is meant for the members only, so either keep it on TestFlight or apply for [unlisted distribution](https://developer.apple.com/support/unlisted-app-distribution/). For review, Apple needs a demo account that is marked `authorized`.

The bundle id and Android package are `ch.fnnzhrn.app`.
