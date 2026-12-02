import type { Budget } from "@core/budget";
import { dailyBudget } from "@core/daily";
import { Platform } from "react-native";

import type { TagesbudgetProps } from "@/widgets/Tagesbudget.types";
import { formatMoney } from "./format";

const PLACEHOLDER: TagesbudgetProps = { amount: "–", caption: "Öffne fnnzhrn", negative: false, days: [] };
// The tallest bar in the outlook, in points (the widget leaves this much room above and below the line).
const BAR = 26;
const DAY = 86400_000;
// The widget moves on by itself for this many days after the app last sent it the budget.
const DAYS_AHEAD = 7;

/**
 * What the widget shows on the day of `at`: today's amount, and today and the next two days as they'd be if
 * nothing more is spent (a new cycle starts afresh), each with a bar scaled to the largest of the three.
 */
function props(budget: Budget, at: Date): TagesbudgetProps {
  const today = dailyBudget(budget, at);
  const outlook = [0, 1, 2].map((k) => {
    const day = new Date(at.getTime() + k * DAY);
    const value = k === 0 ? today.available : dailyBudget(budget, day).available;
    return { day, value };
  });
  const max = Math.max(...outlook.map((o) => Math.abs(o.value)), 0.01);
  const height = (v: number) => (v === 0 ? 0 : Math.max(3, Math.round((Math.abs(v) / max) * BAR)));
  return {
    amount: formatMoney(today.available, budget.currency),
    caption: `Tag ${today.day} von ${today.cycle.days}`,
    negative: today.available < 0,
    days: outlook.map(({ day, value }, k) => ({
      label: k === 0 ? "Heute" : day.toLocaleDateString("de-CH", { weekday: "short", timeZone: "Europe/Zurich" }).replace(".", ""),
      amount: formatMoney(value, budget.currency),
      negative: value < 0,
      up: value > 0 ? height(value) : 0,
      down: value < 0 ? height(value) : 0,
    })),
  };
}

/**
 * Sends the owner's Tagesbudget to the home-screen widget. On iOS: today's amount now, and each following
 * midnight the next day's share on top (and a fresh start when a cycle ends), so it keeps counting while the
 * app is closed. On Android, which has no timelines: today's values. Anyone else, or no budget (signed out),
 * gets the placeholder.
 */
export function updateTagesbudgetWidget(budget: Budget | null, owner: boolean) {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return;
  try {
    // Loaded here: in a build without the widget (e.g. Expo Go) there's no native module for it. Metro picks
    // Tagesbudget.android.tsx on Android.
    const Tagesbudget: typeof import("@/widgets/Tagesbudget").default = require("@/widgets/Tagesbudget").default;
    if (!budget || !owner) {
      Tagesbudget.updateSnapshot(PLACEHOLDER);
      return;
    }
    // Android has no timeline: today's values, until the app sends the next ones.
    if (Platform.OS === "android") {
      Tagesbudget.updateSnapshot(props(budget, new Date()));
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
