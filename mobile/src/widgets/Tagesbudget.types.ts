/** One day in the outlook: today and the two after it. */
export interface TagesbudgetDay {
  /** "Heute", "Do", "Fr". */
  label: string;
  /** Formatted, e.g. "CHF 29.47". */
  amount: string;
  negative: boolean;
  /** The bar above (left over) or below (overspent) the line, in points; the app scales them. */
  up: number;
  down: number;
}

/** What the app sends the Tagesbudget widget, on iOS and Android alike. */
export interface TagesbudgetProps {
  /** Formatted, e.g. "CHF 43.77"; "–" until the app has sent a value. */
  amount: string;
  /** Under the amount in the small widget, e.g. "Tag 7 von 30". */
  caption: string;
  negative: boolean;
  /** Today and the next two days if nothing more is spent; empty for the placeholder. */
  days: TagesbudgetDay[];
}
