import {
  type Budget,
  budgetDate,
  type BudgetMonth,
  type BudgetSnapshot,
  type Category,
  categoryTotals,
  monthCategoryTotals,
  snapshotBudget,
  snapshotFree,
} from "@core/budget";
import { useState } from "react";
import { Pressable, StyleSheet, Text, useColorScheme, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { Card, Segmented } from "@/components/ui";
import { useDiscreet } from "@/lib/discreet";
import { formatMoney } from "@/lib/format";
import type { Palette } from "@/lib/theme";

/**
 * The statistics of the website's Finanzen (src/components/BudgetPlanner.tsx) for the app, read-only: the plan's
 * expenses per category as a donut, the month's fixed costs and spending per category, and the years side by
 * side (Verlauf). Categories are renamed and the plan changed on the website.
 */

type Period = "month" | "year";

// The chart series of globals.css (--series-1 … 8, --series-other).
const SERIES = {
  light: ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#4a3aa7", "#e34948"],
  dark: ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#008300", "#9085e9", "#e66767"],
};

/** The palette has eight hues; categories past that and expenses without a category stay grey. */
function useCategoryColor(colors: Palette) {
  const series = SERIES[useColorScheme() === "dark" ? "dark" : "light"];
  return (index: number) => (index >= 0 && index < series.length ? series[index] : colors.other);
}

const percent = (v: number) => `${(v * 100).toFixed(1)}%`;
const whole = (v: number) => new Intl.NumberFormat("de-CH", { maximumFractionDigits: 0 }).format(v);

/** A donut of `slices`; the selected one's share stands in the middle, else `center`. */
function Donut({
  slices,
  selected,
  center,
  colors,
}: {
  slices: { key: string; value: number; color: string }[];
  selected: number | null;
  center: { label: string; value: string };
  colors: Palette;
}) {
  const size = 150;
  const stroke = 24;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const total = slices.reduce((s, x) => s + x.value, 0);
  const gap = slices.length > 1 ? 2 : 0;
  let offset = 0;
  const current = selected !== null ? slices[selected] : null;
  return (
    <View style={{ width: size, height: size, alignSelf: "center" }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: "-90deg" }] }}>
        {slices.map((s, i) => {
          const length = (s.value / total) * circumference;
          const dash = Math.max(0, length - gap);
          const el = (
            <Circle
              key={s.key}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={selected === i ? stroke + 4 : stroke}
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-offset}
              opacity={selected === null || selected === i ? 1 : 0.35}
            />
          );
          offset += length;
          return el;
        })}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
        <Text style={[styles.small, { color: colors.muted }]} numberOfLines={1}>
          {current ? current.key : center.label}
        </Text>
        <Text style={[styles.centerValue, { color: colors.fg }]}>{current ? percent(current.value / total) : center.value}</Text>
      </View>
    </View>
  );
}

/** The plan's fixed and flexible expenses per category, as on the website's Übersicht. Tap a row to see its share. */
export function CategoriesCard({ budget, period, money, colors }: { budget: Budget; period: Period; money: (v: number) => string; colors: Palette }) {
  const color = useCategoryColor(colors);
  const discreet = useDiscreet();
  const [active, setActive] = useState<number | null>(null);
  const rows = categoryTotals(budget).filter((r) => r.total.year !== 0);
  const indexOf = (r: (typeof rows)[number]) => (r.category ? budget.categories.indexOf(r.category) : -1);
  const name = (r: (typeof rows)[number]) => (r.category ? r.category.name || "Kategorie" : "Ohne Kategorie");
  const total = rows.reduce((s, r) => s + Math.max(0, r.total[period]), 0);
  if (total <= 0) return null;
  const slices = rows.map((r) => ({ key: name(r), value: Math.max(0, r.total[period]), color: color(indexOf(r)) }));
  const visible = slices.map((s, i) => ({ s, i })).filter(({ s }) => s.value > 0);
  const selected = active !== null ? visible.findIndex(({ i }) => i === active) : -1;

  return (
    <Card>
      <Text style={[styles.cardTitle, { color: colors.fg }]}>Kategorien</Text>
      <Donut
        slices={visible.map(({ s }) => s)}
        selected={selected >= 0 ? selected : null}
        center={{ label: `Ausgaben ${budget.currency}`, value: discreet ? "•••" : whole(total) }}
        colors={colors}
      />
      <View style={styles.rows}>
        {rows.map((r, i) => (
          <Pressable
            key={r.category?.id ?? "none"}
            onPress={() => setActive(active === i ? null : i)}
            accessibilityRole="button"
            accessibilityState={{ selected: active === i }}
            style={[styles.catRow, active === i && { backgroundColor: colors.accentSoft }, i > 0 && { borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <View style={styles.catLine}>
              <View style={[styles.dot, { backgroundColor: color(indexOf(r)) }]} />
              <Text style={[styles.catName, { color: r.category ? colors.fg : colors.muted }]} numberOfLines={1}>
                {name(r)}
              </Text>
              <Text style={[styles.amount, { color: colors.fg }]}>{money(r.total[period])}</Text>
              <Text style={[styles.share, { color: colors.muted }]}>{percent(Math.max(0, r.total[period]) / total)}</Text>
            </View>
            {r.fixed[period] !== 0 && r.variable[period] !== 0 && (
              <Text style={[styles.small, styles.indent, { color: colors.muted }]}>
                fix {money(r.fixed[period])} · flexibel {money(r.variable[period])}
              </Text>
            )}
          </Pressable>
        ))}
      </View>
    </Card>
  );
}

/** The month's fixed costs and expenses per category, each with a bar of its share, as on the website's Monate. */
export function MonthCategoriesCard({ month, categories, money, colors }: { month: BudgetMonth; categories: Category[]; money: (v: number) => string; colors: Palette }) {
  const color = useCategoryColor(colors);
  const rows = monthCategoryTotals(month, categories).filter((r) => r.fixed !== 0 || r.spent !== 0);
  const total = rows.reduce((s, r) => s + Math.max(0, r.fixed + r.spent), 0);
  if (total <= 0) return null;
  return (
    <Card>
      <Text style={[styles.cardTitle, { color: colors.fg }]}>Nach Kategorie</Text>
      <View style={styles.bars}>
        {rows.map((r) => {
          const index = r.category ? categories.indexOf(r.category) : -1;
          return (
            <View key={r.category?.id ?? "none"}>
              <View style={styles.catLine}>
                <Text style={[styles.catName, { color: r.category ? colors.fg : colors.muted }]} numberOfLines={1}>
                  {r.category ? r.category.name || "Kategorie" : "Ohne Kategorie"}
                </Text>
                <Text style={[styles.amount, { color: colors.fg }]}>{money(r.fixed + r.spent)}</Text>
              </View>
              {r.fixed !== 0 && r.spent !== 0 && (
                <Text style={[styles.small, { color: colors.muted }]}>
                  fix {money(r.fixed)} · ausgegeben {money(r.spent)}
                </Text>
              )}
              <View style={[styles.track, { backgroundColor: colors.line }]}>
                <View style={[styles.fill, { width: `${(Math.max(0, r.fixed + r.spent) / total) * 100}%`, backgroundColor: color(index) }]} />
              </View>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

const COLUMNS = [
  { key: "income", label: "Einkommen", value: (s: BudgetSnapshot) => s.income, worse: false },
  { key: "expenses", label: "Ausgaben", value: (s: BudgetSnapshot) => s.fixed + s.variable, worse: true },
  { key: "invest", label: "Investieren", value: (s: BudgetSnapshot) => s.invest, worse: false },
  { key: "free", label: "Frei", value: snapshotFree, worse: false },
] as const;

/** Each category's total now next to the one in `previous`, matched by id so renamed categories still line up. */
function categoryChanges(current: BudgetSnapshot, previous: BudgetSnapshot) {
  const key = (c: BudgetSnapshot["categories"][number]) => c.id ?? `name:${c.name}`;
  const before = new Map(previous.categories.map((c) => [key(c), c]));
  const rows = current.categories.map((c) => ({ name: c.name, now: c.total, before: before.get(key(c))?.total ?? 0 }));
  const seen = new Set(current.categories.map(key));
  for (const c of previous.categories) if (!seen.has(key(c))) rows.push({ name: c.name, now: 0, before: c.total });
  return rows.filter((r) => r.now !== 0 || r.before !== 0);
}

/** A change against the year before: green when it's good for the budget, red when it isn't. */
function Change({ value, worse, money, colors }: { value: number; worse?: boolean; money: (v: number) => string; colors: Palette }) {
  if (Math.abs(value) < 0.005) return <Text style={[styles.small, { color: colors.muted }]}>±0</Text>;
  const good = worse ? value < 0 : value > 0;
  return (
    <Text style={[styles.small, { color: good ? colors.up : colors.down }]}>
      {value > 0 ? "+" : "−"}
      {money(Math.abs(value))}
    </Text>
  );
}

/**
 * Verlauf: this year's totals next to those each earlier year had on its last day, newest first, with the change
 * against the year before, and the categories against last year. The website keeps a year's state by itself.
 */
export function HistoryView({ budget, period, onPeriod, colors }: { budget: Budget; period: Period; onPeriod: (p: Period) => void; colors: Palette }) {
  const discreet = useDiscreet();
  const thisYear = Number(budgetDate(new Date()).slice(0, 4));
  const past = budget.history.filter((h) => h.year < thisYear);
  const current = snapshotBudget(budget, thisYear, "");
  const rows = [...past, current];
  const last = past.at(-1);
  const changes = last ? categoryChanges(current, last) : [];
  const per = (v: number) => (period === "month" ? v / 12 : v);
  const money = (v: number) => (discreet ? "•••" : formatMoney(v, budget.currency));

  return (
    <>
      <Segmented
        options={[
          { value: "month", label: "Pro Monat" },
          { value: "year", label: "Pro Jahr" },
        ]}
        value={period}
        onChange={onPeriod}
      />
      {rows
        .map((r, i) => ({ r, prev: rows[i - 1] }))
        .reverse()
        .map(({ r, prev }) => {
          const live = r === current;
          const savings = r.income > 0 ? percent(r.invest / r.income) : "–";
          return (
            <Card key={r.year}>
              <View style={styles.yearHead}>
                <Text style={[styles.cardTitle, { color: colors.fg }]}>{r.year}</Text>
                <Text style={[styles.small, { color: colors.muted }]}>{live ? "laufend" : `Stand vom ${new Date(`${r.savedAt}T12:00:00`).toLocaleDateString("de-CH")}`}</Text>
              </View>
              <View style={styles.grid}>
                {COLUMNS.map((c) => (
                  <View key={c.key} style={styles.cell}>
                    <Text style={[styles.small, { color: colors.muted }]}>{c.label}</Text>
                    <Text style={[styles.cellValue, { color: c.key === "free" && c.value(r) < 0 ? colors.down : colors.fg }]}>{money(per(c.value(r)))}</Text>
                    {prev && <Change value={per(c.value(r) - c.value(prev))} worse={c.worse} money={money} colors={colors} />}
                  </View>
                ))}
              </View>
              <Text style={[styles.small, { color: colors.muted, marginTop: 8 }]}>Sparquote {savings}</Text>
            </Card>
          );
        })}
      {past.length === 0 && (
        <Text style={[styles.note, { color: colors.muted }]}>
          Der Stand {thisYear} wird laufend gespeichert. Ab {thisYear + 1} siehst du hier, wie sich Einkommen, Ausgaben und Kategorien verändern.
        </Text>
      )}
      {last && changes.length > 0 && (
        <Card>
          <Text style={[styles.cardTitle, { color: colors.fg }]}>Kategorien gegenüber {last.year}</Text>
          {changes.map((c, i) => (
            <View key={i} style={[styles.changeRow, i > 0 && { borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth }]}>
              <View style={styles.flex}>
                <Text style={[styles.catName, { color: colors.fg }]} numberOfLines={1}>
                  {c.name || "Kategorie"}
                </Text>
                <Text style={[styles.small, { color: colors.muted }]}>
                  {money(per(c.before))} → {money(per(c.now))}
                </Text>
              </View>
              <Change value={per(c.now - c.before)} worse money={money} colors={colors} />
            </View>
          ))}
        </Card>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  cardTitle: { fontSize: 17, fontWeight: "600", marginBottom: 10 },
  small: { fontSize: 13, fontVariant: ["tabular-nums"] },
  center: { alignItems: "center", justifyContent: "center", paddingHorizontal: 30 },
  centerValue: { fontSize: 20, fontWeight: "700", fontVariant: ["tabular-nums"] },
  rows: { marginTop: 12 },
  catRow: { paddingVertical: 8, paddingHorizontal: 6, marginHorizontal: -6, borderRadius: 6 },
  catLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  catName: { flex: 1, fontSize: 15 },
  amount: { fontSize: 15, fontVariant: ["tabular-nums"] },
  share: { width: 50, textAlign: "right", fontSize: 13, fontVariant: ["tabular-nums"] },
  indent: { paddingLeft: 18, marginTop: 2 },
  bars: { gap: 12 },
  track: { height: 6, borderRadius: 3, overflow: "hidden", marginTop: 4 },
  fill: { height: 6, borderRadius: 3 },
  yearHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 12 },
  cell: { width: "50%", gap: 2 },
  cellValue: { fontSize: 16, fontWeight: "600", fontVariant: ["tabular-nums"] },
  note: { fontSize: 15, lineHeight: 21, textAlign: "center" },
  changeRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
  flex: { flex: 1, gap: 2 },
});
