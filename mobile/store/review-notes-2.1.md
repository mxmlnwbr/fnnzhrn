Screen recording: attached (iPhone, latest iOS, build 1.0.1 (6)). It starts with launching the app, signs in with a separate test account that has the same sample data as the demo account, goes through Depot, Finanzen and Cockpit, and deletes that test account under Konto > "Konto löschen ..." (password, then a confirmation), which returns to the sign-in screen. The demo account in Sign-In Information is untouched and works.

1. Purpose and audience
fnnzhrn is a personal finance overview for a small circle of friends in Switzerland who talk about money together. It shows the user's own portfolio (positions, cost basis, value, return, allocation), a monthly budget plan (income, fixed costs, flexible spending, investing, what is left), and a markets cockpit (indices, macro data, top movers, news on the user's holdings, upcoming earnings). It solves keeping these three in one place instead of spreadsheets and several bank apps. The app is the mobile companion to https://www.fnnzhrn.ch and shows the same data. It is free, has no ads and no in-app purchases.

2. Setup and access
- Sign in with the demo account given in Sign-In Information. It is approved and has sample data, so no setup is needed.
- Depot tab: the portfolio. Tap "+" to record a buy, sell or dividend.
- Finanzen tab: the budget plan per month; switch months at the top.
- Cockpit tab: markets and news.
- Konto tab: the signed-in account, sign out, and "Konto löschen ..." to delete the account (password, then a confirmation). Deleting removes the account and all its data from our database.
- Accounts are created on https://www.fnnzhrn.ch (email and password, with email confirmation); the app itself has no sign-up. New accounts are approved by hand, as the tool is meant for this group.

3. External services
- Our own backend (Next.js on Vercel, Frankfurt) with a Postgres database (Neon, Frankfurt). Sign-in runs on our own server (Better Auth, open source).
- Yahoo Finance: prices, market data and news, fetched by our server. Only ticker symbols are sent, no user data.
- Resend: sends the email confirmation and password-reset emails.
- Enable Banking (licensed PSD2 provider): only for the developer's own account, not available to other users or the demo account. It reads the developer's own card payments into the developer's budget, read-only.
- No analytics, no tracking, no advertising SDKs, no AI services in the app.

4. Regions
The app works the same in every region. Its interface is in German, and amounts are shown in Swiss francs.

5. Regulated industry
The app does not provide financial services: it does not hold or move money, place trades, connect to brokers for trading, or give investment advice. Users enter their own transactions; market data comes from Yahoo Finance under its terms. It is an overview tool, comparable to a spreadsheet, so no licence is required.
