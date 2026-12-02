import type { Budget } from "@core/budget";
import { dailyBudget } from "@core/daily";
import { Platform } from "react-native";

import type { TagesbudgetProps } from "@/widgets/Tagesbudget";
import { formatMoney } from "./format";

const PLACEHOLDER: TagesbudgetProps = { amount: "–", caption: "Öffne fnnzhrn", negative: false };
// The widget moves on by itself for this many days after the app last sent it the budget.
const DAYS_AHEAD = 7;

function props(budget: Budget, at: Date): TagesbudgetProps {
  const d = dailyBudget(budget, at);
  return { amount: formatMoney(d.available, budget.currency), caption: `Tag ${d.day} von ${d.cycle.days}`, negative: d.available < 0 };
}

/**
 * Sends the owner's Tagesbudget to the home-screen widget: today's amount now, and each following midnight
 * the next day's share on top (and a fresh start when a cycle ends), so it keeps counting while the app is
 * closed. Anyone else, or no budget (signed out), gets the placeholder.
 */
export function updateTagesbudgetWidget(budget: Budget | null, owner: boolean) {
  if (Platform.OS !== "ios") return;
  try {
    // Loaded here: in a build without the widget extension (e.g. Expo Go) there's no native module for it.
    const Tagesbudget: typeof import("@/widgets/Tagesbudget").default = require("@/widgets/Tagesbudget").default;
    if (!budget || !owner) {
      Tagesbudget.updateSnapshot(PLACEHOLDER);
      return;
    }
    const now = new Date();
    const entries = [{ date: now, props: props(budget, now) }];
    for (let k = 1; k <= DAYS_AHEAD; k++) {
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k);
      // Noon of that day, so the day in Switzerland is the same whatever the phone's time zone.
      const noon = new Date(midnight.getTime() + 12 * 3600_000);
      entries.push({ date: midnight, props: props(budget, noon) });
    }
    Tagesbudget.updateTimeline(entries);
  } catch {}
}
