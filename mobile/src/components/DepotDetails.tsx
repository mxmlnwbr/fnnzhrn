import { allocation, foldSmall, type Slice, topSlices } from "@core/allocation";
import { CUSTODY_KEY, type HistoryPoint, type IncomeOverview, type IncomeRow, returnSeries } from "@core/portfolio";
import type { CashAccount, Holding, Profile, Quote } from "@core/types";
import { useEffect, useMemo, useState } from "react";
import { type GestureResponderEvent, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Line, Path, Stop } from "react-native-svg";

import { Donut } from "@/components/Donut";
import { Card, Segmented } from "@/components/ui";
import { getJson } from "@/lib/api";
import { formatMoney, formatPercent } from "@/lib/format";
import { type Palette, signColor, useSeries } from "@/lib/theme";

/**
 * The Depot's details as on the website (src/components/PerformanceChart.tsx, AllocationCard.tsx,
 * IncomeCards.tsx, CashAccounts.tsx), read-only and with the same calculations: how the depot developed,
 * how it's split up (a donut by asset class, sector, currency or position), dividends and fees, and the accounts.
 * In discreet mode amounts give way to shares and percentages.
 */

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const whole = (v: number) => new Intl.NumberFormat("de-CH", { maximumFractionDigits: 0 }).format(v);
const swiss = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("de-CH", { day: "numeric", month: "short", year: "numeric" });

function Title({ children, colors }: { children: string; colors: Palette }) {
  return <Text style={[styles.cardTitle, { color: colors.fg }]}>{children}</Text>;
}

/* ---------- Entwicklung ---------- */

const RANGES = ["1M", "3M", "YTD", "1Y", "All"] as const;
type Range = (typeof RANGES)[number];
const RANGE_LABEL: Record<Range, string> = { "1M": "1M", "3M": "3M", YTD: "YTD", "1Y": "1J", All: "Alle" };
// Enough points for a phone's width; more only cost time.
const MAX_POINTS = 240;
const CHART_HEIGHT = 170;

function rangeStart(range: Range, last: string): string {
  if (range === "All") return "";
  const d = new Date(last);
  if (range === "YTD") return `${d.getFullYear()}-01-01`;
  d.setMonth(d.getMonth() - { "1M": 1, "3M": 3, "1Y": 12 }[range]);
  return d.toISOString().slice(0, 10);
}

/**
 * The depot's market value against the money put in, per day, with the gain in the range net of new money
 * (simple Dietz, as on the website). Drag across the chart to read a day.
 */
export function PerformanceCard({
  history,
  base,
  loading,
  discreet,
  colors,
}: {
  history: HistoryPoint[];
  base: string;
  loading: boolean;
  discreet: boolean;
  colors: Palette;
}) {
  const [range, setRange] = useState<Range>("All");
  const [width, setWidth] = useState(0);
  const [touched, setTouched] = useState<number | null>(null);
  const data = useMemo(() => {
    if (history.length === 0) return [];
    const start = rangeStart(range, history[history.length - 1].date);
    const points = history.filter((p) => p.date >= start);
    const returns = returnSeries(points);
    const all = points.map((p, i) => ({ ...p, return: returns[i] }));
    if (all.length <= MAX_POINTS) return all;
    const step = (all.length - 1) / (MAX_POINTS - 1);
    return Array.from({ length: MAX_POINTS }, (_, i) => all[Math.round(i * step)]);
  }, [history, range]);

  const first = data[0];
  const last = data.at(-1);
  const flows = first && last ? last.invested - first.invested : 0;
  const gain = first && last ? last.value - first.value - flows : 0;
  const denominator = first ? first.value + flows / 2 : 0;

  const { value, invested, x, y } = useMemo(() => {
    if (data.length < 2 || !width) return { value: "", invested: "", x: () => 0, y: () => 0 };
    // In discreet mode the chart shows the return instead, so no amounts can be read off it.
    const series = discreet ? data.map((p) => p.return) : data.map((p) => p.value);
    const others = discreet ? [] : data.map((p) => p.invested);
    const min = Math.min(...series, ...others);
    const max = Math.max(...series, ...others);
    const pad = (max - min) * 0.08 || 1;
    const lo = min - pad;
    const hi = max + pad;
    const x = (i: number) => (i / (data.length - 1)) * width;
    const y = (v: number) => CHART_HEIGHT - ((v - lo) / (hi - lo)) * CHART_HEIGHT;
    const line = (values: number[]) => values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
    return { value: line(series), invested: others.length ? line(others) : "", x, y };
  }, [data, width, discreet]);

  const pick = (e: GestureResponderEvent) => {
    if (data.length < 2 || !width) return;
    const i = Math.round((Math.min(Math.max(e.nativeEvent.locationX, 0), width) / width) * (data.length - 1));
    setTouched(i);
  };
  const shown = touched !== null ? data[touched] : null;
  const valueColor = colors.invest;

  return (
    <Card>
      <Title colors={colors}>Entwicklung</Title>
      <Segmented options={RANGES.map((r) => ({ value: r, label: RANGE_LABEL[r] }))} value={range} onChange={setRange} />
      {data.length < 2 ? (
        <Text style={[styles.empty, { color: colors.muted }]}>{loading ? "Kursverlauf wird geladen …" : "Erfasse Transaktionen, um die Entwicklung zu sehen."}</Text>
      ) : (
        <>
          <View style={styles.chartHead}>
            {shown ? (
              <Text style={[styles.small, { color: colors.muted }]}>
                {swiss(shown.date)} ·{" "}
                {discreet ? (
                  <Text style={{ color: signColor(colors, shown.return) }}>{formatPercent(shown.return)}</Text>
                ) : (
                  <>
                    <Text style={{ color: colors.fg }}>{formatMoney(shown.value, base)}</Text> · investiert {formatMoney(shown.invested, base)}
                  </>
                )}
              </Text>
            ) : discreet ? (
              <Text style={[styles.small, { color: signColor(colors, last!.return) }]}>
                {formatPercent(last!.return)} <Text style={{ color: colors.muted }}>zeitgewichtet im Zeitraum</Text>
              </Text>
            ) : (
              <Text style={[styles.small, { color: signColor(colors, gain) }]}>
                {formatMoney(gain, base)} {denominator > 0 ? `(${formatPercent(gain / denominator)})` : ""}{" "}
                <Text style={{ color: colors.muted }}>im Zeitraum, ohne Einzahlungen</Text>
              </Text>
            )}
          </View>
          <View
            style={{ height: CHART_HEIGHT }}
            onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={pick}
            onResponderMove={pick}
            onResponderRelease={() => setTouched(null)}
            onResponderTerminate={() => setTouched(null)}>
            {width > 0 && (
              <Svg width={width} height={CHART_HEIGHT}>
                <Defs>
                  <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={valueColor} stopOpacity={0.25} />
                    <Stop offset="1" stopColor={valueColor} stopOpacity={0} />
                  </LinearGradient>
                </Defs>
                <Path d={`${value}L${width},${CHART_HEIGHT}L0,${CHART_HEIGHT}Z`} fill="url(#fill)" />
                {invested ? <Path d={invested} stroke={colors.muted} strokeWidth={1.5} strokeDasharray="4 4" fill="none" /> : null}
                <Path d={value} stroke={valueColor} strokeWidth={2} fill="none" />
                {touched !== null && <Line x1={x(touched)} x2={x(touched)} y1={0} y2={CHART_HEIGHT} stroke={colors.muted} strokeWidth={1} />}
                {touched !== null && !discreet && (
                  <Circle cx={x(touched)} cy={y(data[touched].value)} r={4} fill={valueColor} />
                )}
              </Svg>
            )}
          </View>
          <View style={styles.legendRow}>
            <Legend color={valueColor} label={discreet ? "Rendite" : "Marktwert"} colors={colors} />
            {!discreet && <Legend color={colors.muted} label="Investiert" dashed colors={colors} />}
            <Text style={[styles.small, { color: colors.muted, marginLeft: "auto" }]}>
              {swiss(first!.date)} – {swiss(last!.date)}
            </Text>
          </View>
        </>
      )}
    </Card>
  );
}

function Legend({ color, label, dashed, colors }: { color: string; label: string; dashed?: boolean; colors: Palette }) {
  return (
    <View style={styles.legend}>
      <View style={[styles.legendLine, dashed ? { borderColor: color, borderTopWidth: 2, borderStyle: "dashed" } : { backgroundColor: color, height: 2 }]} />
      <Text style={[styles.small, { color: colors.muted }]}>{label}</Text>
    </View>
  );
}

/* ---------- Aufteilung ---------- */

type By = "class" | "sector" | "currency" | "position";

/** German names of the asset classes and Yahoo's sectors; the keys stay as stored and as Yahoo names them. */
const LABELS: Record<string, string> = {
  Stocks: "Aktien",
  Funds: "ETF / Fonds",
  Bonds: "Anleihen",
  "Real estate": "Immobilien",
  Commodities: "Rohstoffe",
  Crypto: "Krypto",
  Cash: "Konten",
  Other: "Übrige",
  Unknown: "Unbekannt",
  "ETF / fund": "ETF / Fonds",
  Technology: "Technologie",
  Industrials: "Industrie",
  Healthcare: "Gesundheit",
  "Consumer Defensive": "Basiskonsum",
  "Consumer Cyclical": "Zyklischer Konsum",
  Energy: "Energie",
  "Financial Services": "Finanzen",
  "Communication Services": "Kommunikation",
  "Basic Materials": "Grundstoffe",
  Utilities: "Versorger",
  "Real Estate": "Immobilien",
};
const label = (key: string) => LABELS[key] ?? key;

// Each class and the most common sectors keep their colour in every view (index into the chart series).
const CLASS_COLOR: Record<string, number> = { Stocks: 0, Funds: 6, "Real estate": 1, Bonds: 2, Commodities: 3, Crypto: 4, Cash: 5 };
const SECTOR_COLOR: Record<string, number> = {
  Technology: 0,
  Industrials: 1,
  Healthcare: 2,
  "Consumer Defensive": 3,
  "Consumer Cyclical": 4,
  Energy: 5,
  "Financial Services": 6,
  "Communication Services": 7,
};
const MAX_SLICES = 7;
const MIN_POSITION_SHARE = 0.005;

/** Sector and industry per symbol, from /api/profile, kept while the app runs. */
const profileCache: Record<string, Profile> = {};

function useProfiles(symbols: string[], enabled: boolean): Record<string, Profile> {
  const key = [...symbols].sort().join(",");
  const [profiles, setProfiles] = useState<Record<string, Profile>>(() => ({ ...profileCache }));
  useEffect(() => {
    if (!enabled || !key) return;
    const missing = key.split(",").filter((s) => !profileCache[s]);
    if (!missing.length) return;
    let cancelled = false;
    getJson<Record<string, Profile>>(`/api/profile?symbols=${encodeURIComponent(missing.join(","))}`)
      .then((fetched) => {
        // Symbols without a profile are remembered too, so they aren't asked for again.
        for (const s of missing) profileCache[s] = fetched[s] ?? {};
        if (!cancelled) setProfiles({ ...profileCache });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [key, enabled]);
  return profiles;
}

/**
 * Net worth split up as a donut: by asset class (with the classes set on the website), sector, currency or
 * single position, the accounts included. Tap a row to see its share and the positions in it.
 */
export function AllocationCard({
  holdings,
  quotes,
  cashByCurrency,
  overrides,
  base,
  discreet,
  colors,
}: {
  holdings: Holding[];
  quotes: Record<string, Quote>;
  /** The accounts in the base currency, per account currency. */
  cashByCurrency: Record<string, number>;
  /** Asset class per symbol, as set on the website. */
  overrides: Record<string, string>;
  base: string;
  discreet: boolean;
  colors: Palette;
}) {
  const series = useSeries();
  const [by, setBy] = useState<By>("class");
  const [active, setActive] = useState<number | null>(null);
  const symbols = useMemo(() => holdings.map((h) => h.symbol), [holdings]);
  const profiles = useProfiles(symbols, by === "sector" || by === "position");
  const slices = useMemo(() => {
    const split = allocation(holdings, quotes, cashByCurrency, overrides, by, profiles);
    if (by === "currency") return topSlices(split, MAX_SLICES);
    if (by === "position") return foldSmall(split, MIN_POSITION_SHARE);
    return split;
  }, [by, holdings, quotes, cashByCurrency, overrides, profiles]);
  const total = slices.reduce((s, x) => s + x.value, 0);
  const color = (s: Slice, i: number) => {
    const pick = (n: number | undefined) => (n === undefined ? colors.other : series[n]);
    if (s.key === "Other") return colors.other;
    if (by === "class") return pick(CLASS_COLOR[s.key]);
    if (by === "sector") return pick(SECTOR_COLOR[s.key]);
    if (by === "position") return pick(SECTOR_COLOR[s.positions[0]?.sector ?? ""]);
    return i < MAX_SLICES ? series[i] : colors.other;
  };
  // In the position view the accounts are one slice without a position.
  const name = (s: Slice) => (by === "position" && s.positions[0] ? s.positions[0].name || s.key : label(s.key));
  const money = (v: number) => (discreet ? pct(total ? v / total : 0) : formatMoney(v, base));
  if (total <= 0) return null;

  const open = active !== null ? slices[active] : null;
  return (
    <Card>
      <Title colors={colors}>Aufteilung</Title>
      <Segmented
        options={[
          { value: "class", label: "Klasse" },
          { value: "sector", label: "Sektor" },
          { value: "currency", label: "Währung" },
          { value: "position", label: "Titel" },
        ]}
        value={by}
        onChange={(v) => {
          setBy(v);
          setActive(null);
        }}
      />
      <View style={styles.donut}>
        <Donut
          size={170}
          slices={slices.map((s, i) => ({ key: s.key, value: s.value, color: color(s, i) }))}
          selected={active}
          label={(key) => {
            const s = slices.find((x) => x.key === key);
            return s ? name(s) : key;
          }}
          center={{ label: discreet ? "Vermögen" : `Vermögen ${base}`, value: discreet ? "100%" : whole(total) }}
          colors={colors}
        />
      </View>
      {slices.map((s, i) => (
        <Pressable
          key={s.key}
          onPress={() => setActive(active === i ? null : i)}
          accessibilityRole="button"
          accessibilityState={{ selected: active === i }}
          style={[styles.sliceRow, active === i && { backgroundColor: colors.accentSoft }, i > 0 && { borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth }]}>
          <View style={styles.line}>
            <View style={[styles.dot, { backgroundColor: color(s, i) }]} />
            <Text style={[styles.name, { color: colors.fg }]} numberOfLines={1}>
              {name(s)}
            </Text>
            {!discreet && <Text style={[styles.amount, { color: colors.fg }]}>{formatMoney(s.value, base)}</Text>}
            <Text style={[styles.share, { color: colors.muted }]}>{pct(s.share)}</Text>
          </View>
          {by === "position" && s.key !== "Other" && s.positions[0] && (
            <Text style={[styles.small, styles.indent, { color: colors.muted }]} numberOfLines={1}>
              {s.key} · {label(s.positions[0].sector)}
            </Text>
          )}
        </Pressable>
      ))}
      {open && by !== "position" && open.positions.length > 0 && (
        <View style={[styles.positions, { borderColor: colors.line }]}>
          <Text style={[styles.small, { color: colors.muted, marginBottom: 4 }]}>In {name(open)}</Text>
          {open.positions.map((p) => (
            <View key={p.symbol} style={styles.line}>
              <Text style={[styles.posName, { color: colors.fg }]} numberOfLines={1}>
                {p.name || p.symbol}
              </Text>
              <Text style={[styles.small, { color: colors.muted }]}>{money(p.value)}</Text>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

/* ---------- Dividenden, Gebühren ---------- */

const MAX_ROWS = 6;

/** Bars scaled to the largest row; amounts give way to shares of the total in discreet mode. */
function BarList({
  rows,
  total,
  name,
  detail,
  color,
  base,
  discreet,
  colors,
}: {
  rows: IncomeRow[];
  total: number;
  name: (r: IncomeRow) => string;
  detail?: (r: IncomeRow) => string;
  color: string;
  base: string;
  discreet: boolean;
  colors: Palette;
}) {
  const [all, setAll] = useState(false);
  const max = Math.max(...rows.map((r) => r.amount), 0);
  const shown = all ? rows : rows.slice(0, MAX_ROWS);
  return (
    <View style={styles.bars}>
      {shown.map((r) => (
        <View key={r.key}>
          <View style={styles.line}>
            <Text style={[styles.name, { color: colors.fg }]} numberOfLines={1}>
              {name(r)}
              {detail && detail(r) ? <Text style={[styles.small, { color: colors.muted }]}>{`  ${detail(r)}`}</Text> : null}
            </Text>
            <Text style={[styles.amount, { color: colors.fg }]}>{discreet ? pct(total ? r.amount / total : 0) : formatMoney(r.amount, base)}</Text>
          </View>
          <View style={[styles.track, { backgroundColor: colors.line }]}>
            <View style={[styles.fill, { backgroundColor: color, width: `${max > 0 ? (Math.max(0, r.amount) / max) * 100 : 0}%` }]} />
          </View>
        </View>
      ))}
      {rows.length > MAX_ROWS && (
        <Pressable onPress={() => setAll(!all)} accessibilityRole="button" hitSlop={8}>
          <Text style={[styles.small, { color: colors.accent }]}>{all ? "Weniger zeigen" : `Alle ${rows.length} zeigen`}</Text>
        </Pressable>
      )}
    </View>
  );
}

type IncomeView = "year" | "position";

function IncomeToggle({ view, onChange }: { view: IncomeView; onChange: (v: IncomeView) => void }) {
  return (
    <Segmented
      options={[
        { value: "year", label: "Nach Jahr" },
        { value: "position", label: "Nach Titel" },
      ]}
      value={view}
      onChange={onChange}
    />
  );
}

/** Dividends received, net of withholding tax, per year or per position. */
export function DividendCard({
  overview,
  quotes,
  base,
  discreet,
  colors,
}: {
  overview: IncomeOverview;
  quotes: Record<string, Quote>;
  base: string;
  discreet: boolean;
  colors: Palette;
}) {
  const [view, setView] = useState<IncomeView>("year");
  const d = overview.dividends;
  if (d.byYear.length === 0) return null;
  const m = (v: number) => formatMoney(v, base);
  const taxRate = d.gross ? d.tax / d.gross : 0;
  const payments = d.byYear.reduce((s, r) => s + r.count, 0);
  return (
    <Card style={styles.gap}>
      <Title colors={colors}>Dividenden</Title>
      {discreet ? (
        <Headline value={`${pct(taxRate)} einbehalten`} sub={`${payments} Zahlungen`} colors={colors} />
      ) : (
        <Headline
          value={m(d.net)}
          sub={`netto · brutto ${m(d.gross)} · Verrechnungssteuer ${m(d.tax)} (${pct(taxRate)}) · letzte 12 Monate ${m(d.last12Months)}`}
          colors={colors}
        />
      )}
      <IncomeToggle view={view} onChange={setView} />
      <BarList
        rows={view === "year" ? d.byYear : d.bySymbol}
        total={d.net}
        name={(r) => r.key}
        detail={view === "year" ? (r) => `${r.count} ${r.count === 1 ? "Zahlung" : "Zahlungen"}` : (r) => quotes[r.key]?.name ?? ""}
        color={colors.income}
        base={base}
        discreet={discreet}
        colors={colors}
      />
    </Card>
  );
}

/** Trading fees and custody fees, per year or per position. */
export function FeeCard({
  overview,
  quotes,
  base,
  discreet,
  colors,
}: {
  overview: IncomeOverview;
  quotes: Record<string, Quote>;
  base: string;
  discreet: boolean;
  colors: Palette;
}) {
  const [view, setView] = useState<IncomeView>("year");
  const f = overview.fees;
  if (f.trades === 0 && f.custody === 0) return null;
  const m = (v: number) => formatMoney(v, base);
  const rate = f.volume ? f.trading / f.volume : 0;
  const parts = [
    f.trades ? `${f.trades} ${f.trades === 1 ? "Trade" : "Trades"} · Ø ${m(f.trading / f.trades)} pro Trade · ${pct(rate)} des Volumens` : "",
    f.custody ? `Depotgebühren ${m(f.custody)}` : "",
  ].filter(Boolean);
  const detail = (r: IncomeRow) => {
    if (r.key === CUSTODY_KEY) return "";
    if (view === "position") return quotes[r.key]?.name ?? "";
    return [r.count ? `${r.count} ${r.count === 1 ? "Trade" : "Trades"}` : "", r.gross && !discreet ? `Depotgebühr ${m(r.gross)}` : ""].filter(Boolean).join(" · ");
  };
  return (
    <Card style={styles.gap}>
      <Title colors={colors}>Gebühren</Title>
      {discreet ? (
        <Headline value={`${pct(rate)} des Volumens`} sub={`${f.trades} ${f.trades === 1 ? "Trade" : "Trades"}`} colors={colors} />
      ) : (
        <Headline value={m(f.total)} sub={parts.join(" · ")} colors={colors} />
      )}
      <IncomeToggle view={view} onChange={setView} />
      <BarList
        rows={view === "year" ? f.byYear : f.bySymbol}
        total={f.total}
        name={(r) => (r.key === CUSTODY_KEY ? "Depotgebühren" : r.key)}
        detail={detail}
        color={colors.variable}
        base={base}
        discreet={discreet}
        colors={colors}
      />
    </Card>
  );
}

function Headline({ value, sub, colors }: { value: string; sub: string; colors: Palette }) {
  return (
    <View>
      <Text style={[styles.headline, { color: colors.fg }]}>{value}</Text>
      <Text style={[styles.small, { color: colors.muted }]}>{sub}</Text>
    </View>
  );
}

/* ---------- Konten ---------- */

/** The cash accounts with their balance, and in the base currency when that's another. Edited on the website. */
export function CashCard({
  accounts,
  fx,
  base,
  discreet,
  colors,
}: {
  accounts: CashAccount[];
  fx: Record<string, number>;
  base: string;
  discreet: boolean;
  colors: Palette;
}) {
  if (accounts.length === 0) return null;
  const inBase = (a: CashAccount) => a.balance * (fx[a.currency] ?? 1);
  const total = accounts.reduce((s, a) => s + inBase(a), 0);
  return (
    <Card>
      <View style={[styles.line, styles.cashHead]}>
        <Text style={[styles.cardTitle, styles.name, styles.flush, { color: colors.fg }]}>Konten</Text>
        {!discreet && <Text style={[styles.amount, { color: colors.muted }]}>{formatMoney(total, base)}</Text>}
      </View>
      {[...accounts]
        .sort((a, b) => inBase(b) - inBase(a))
        .map((a, i) => (
          <View key={a.id} style={[styles.account, i > 0 && { borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <View style={styles.line}>
              <Text style={[styles.name, { color: colors.fg }]} numberOfLines={1}>
                {a.name || a.currency}
              </Text>
              <Text style={[styles.amount, { color: colors.fg }]}>{discreet ? pct(total ? inBase(a) / total : 0) : formatMoney(a.balance, a.currency)}</Text>
            </View>
            {!discreet && a.currency !== base && <Text style={[styles.small, { color: colors.muted, textAlign: "right" }]}>{formatMoney(inBase(a), base)}</Text>}
          </View>
        ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  cardTitle: { fontSize: 17, fontWeight: "600", marginBottom: 10 },
  small: { fontSize: 13, fontVariant: ["tabular-nums"] },
  empty: { fontSize: 15, textAlign: "center", paddingVertical: 40 },
  chartHead: { minHeight: 20, marginTop: 12, marginBottom: 8 },
  legendRow: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 8 },
  legend: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendLine: { width: 16 },
  donut: { marginVertical: 16 },
  sliceRow: { paddingVertical: 8, paddingHorizontal: 6, marginHorizontal: -6, borderRadius: 6 },
  line: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  name: { flex: 1, fontSize: 15 },
  posName: { flex: 1, fontSize: 14 },
  amount: { fontSize: 15, fontVariant: ["tabular-nums"] },
  share: { width: 52, textAlign: "right", fontSize: 13, fontVariant: ["tabular-nums"] },
  indent: { paddingLeft: 18, marginTop: 2 },
  positions: { marginTop: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, gap: 4 },
  gap: { gap: 12 },
  headline: { fontSize: 24, fontWeight: "700", fontVariant: ["tabular-nums"] },
  bars: { gap: 12 },
  track: { height: 6, borderRadius: 3, overflow: "hidden", marginTop: 4 },
  fill: { height: 6, borderRadius: 3 },
  account: { paddingVertical: 8 },
  cashHead: { marginBottom: 4 },
  flush: { marginBottom: 0 },
});
