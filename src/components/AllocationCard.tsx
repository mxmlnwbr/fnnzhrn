"use client";

import { useMemo, useState } from "react";
import { Pie, PieChart, ResponsiveContainer } from "recharts";
import { allocation, ASSET_CLASSES, defaultClass, foldSmall, industries, positionSlices, rebalance, type Slice, topSlices } from "@/lib/allocation";
import { formatMoney } from "@/lib/currency";
import { useDiscreet } from "@/lib/discreet";
import { HELP } from "@/lib/metric-help";
import type { Holding, Quote } from "@/lib/types";
import { useProfiles } from "@/lib/useProfiles";
import { InfoHint } from "./InfoHint";
import { buttonClass, Card, inputClass, segmentClass } from "./ui";

/** Each asset class keeps its colour in every view, so the colour follows the class, not its rank. */
const CLASS_COLORS: Record<string, string> = {
  Stocks: "var(--series-1)",
  Funds: "var(--series-7)",
  "Real estate": "var(--series-2)",
  Bonds: "var(--series-3)",
  Commodities: "var(--series-4)",
  Crypto: "var(--series-5)",
  Cash: "var(--series-6)",
  Other: "var(--series-other)",
};
/**
 * The eight most common sectors each keep a colour; rarer ones, funds, crypto and cash stay grey
 * (the palette has no ninth hue that stays distinguishable), told apart by their labels.
 */
const SECTOR_COLORS: Record<string, string> = {
  Technology: "var(--series-1)",
  Industrials: "var(--series-2)",
  Healthcare: "var(--series-3)",
  "Consumer Defensive": "var(--series-4)",
  "Consumer Cyclical": "var(--series-5)",
  Energy: "var(--series-6)",
  "Financial Services": "var(--series-7)",
  "Communication Services": "var(--series-8)",
};
const GREY = "var(--series-other)";
/** Most currency slices a chart shows; smaller ones fold into "Other". */
const MAX_SLICES = 7;
/** Positions below this share fold into "Other" in the position view. */
const MIN_POSITION_SHARE = 0.005;

/**
 * German names of the asset classes, Yahoo's sectors and the catch-all slices. The keys stay English (they
 * are stored in settings and come from Yahoo); only what's shown is translated. Industries stay as Yahoo
 * names them.
 */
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
  Fund: "Fonds",
};
const label = (key: string) => LABELS[key] ?? key;

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const whole = (v: number) => new Intl.NumberFormat("de-CH", { maximumFractionDigits: 0 }).format(v);

function Tabs<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1">
      {options.map(([v, label]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          aria-pressed={v === value}
          className={`rounded-full px-2.5 py-0.5 text-xs transition-colors ${segmentClass(v === value)}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Donut of the slices; hovering a slice (or its row in the list) shows it in the middle. */
function Donut({
  slices,
  color,
  active,
  onActive,
  center,
}: {
  slices: Slice[];
  color: (slice: Slice, i: number) => string;
  active: number | null;
  onActive: (i: number | null) => void;
  center: { label: string; value: string };
}) {
  const data = slices
    .map((s, i) => ({ key: s.key, value: s.value, fill: color(s, i) }))
    .filter((d) => d.value > 0);
  const current = active !== null ? slices[active] : null;
  return (
    <div className="relative mx-auto h-48 w-48 shrink-0" onMouseLeave={() => onActive(null)}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="key"
            innerRadius="62%"
            outerRadius="100%"
            startAngle={90}
            endAngle={-270}
            stroke="var(--chart-surface)"
            strokeWidth={2}
            isAnimationActive={false}
            onMouseEnter={(_, i) => onActive(slices.findIndex((s) => s.key === data[i].key))}
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="max-w-24 truncate text-xs text-zinc-500">{current ? label(current.key) : center.label}</span>
        <span className="text-lg font-semibold tabular-nums">{current ? pct(current.share) : center.value}</span>
      </div>
    </div>
  );
}

export function AllocationCard({
  holdings,
  quotes,
  cashByCurrency,
  currency,
  categories,
  targets,
  onCategoriesChange,
  onTargetsChange,
}: {
  holdings: Holding[];
  quotes: Record<string, Quote>;
  /** Cash in the base currency, per account currency. */
  cashByCurrency: Record<string, number>;
  currency: string;
  categories: Record<string, string>;
  targets: Record<string, number>;
  onCategoriesChange: (c: Record<string, string>) => void;
  onTargetsChange: (t: Record<string, number>) => void;
}) {
  const discreet = useDiscreet();
  const [tab, setTab] = useState<"allocation" | "rebalance">("allocation");
  const [by, setBy] = useState<"class" | "sector" | "currency" | "position">("class");
  const [active, setActive] = useState<number | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [mode, setMode] = useState<"full" | "buy">("buy");
  const [newMoney, setNewMoney] = useState("");
  const m = (v: number) => formatMoney(v, currency);

  const classes = useMemo(
    () => allocation(holdings, quotes, cashByCurrency, categories, "class"),
    [holdings, quotes, cashByCurrency, categories],
  );
  const symbols = useMemo(() => holdings.map((h) => h.symbol), [holdings]);
  const profiles = useProfiles(symbols, by === "sector" || by === "position");
  const slices = useMemo(() => {
    if (by === "class") return classes;
    const split = allocation(holdings, quotes, cashByCurrency, categories, by, profiles);
    if (by === "currency") return topSlices(split, MAX_SLICES);
    if (by === "position") return foldSmall(split, MIN_POSITION_SHARE);
    return split;
  }, [by, classes, holdings, quotes, cashByCurrency, categories, profiles]);
  // Classes and sectors keep fixed colours; a position takes its sector's; currencies the palette in order.
  const color = (s: Slice, i: number) => {
    if (by === "class") return CLASS_COLORS[s.key] ?? GREY;
    if (by === "sector") return SECTOR_COLORS[s.key] ?? GREY;
    if (by === "position") return s.key === "Other" ? GREY : SECTOR_COLORS[s.positions[0]?.sector ?? ""] ?? GREY;
    return s.key === "Other" || i >= MAX_SLICES ? GREY : `var(--series-${i + 1})`;
  };
  const legend = by === "position" ? [...new Set(slices.flatMap((s) => (s.key === "Other" ? [] : [s.positions[0]?.sector ?? "Cash"])))] : [];
  const total = classes.reduce((s, c) => s + c.value, 0);

  // Rebalancing happens between the stock and equity-fund positions; the other classes stay as they are.
  const stocks = useMemo(
    () => positionSlices(classes.find((c) => c.key === "Stocks"), classes.find((c) => c.key === "Funds")),
    [classes],
  );
  // Targets of positions no longer held (or older per-class targets) don't count.
  const stockTargets = useMemo(
    () => Object.fromEntries(stocks.filter((s) => (targets[s.key] ?? 0) > 0).map((s) => [s.key, targets[s.key]])),
    [stocks, targets],
  );
  const money = Number(newMoney) || 0;
  const plan = useMemo(
    () => rebalance(stocks, stockTargets, mode === "full" ? { kind: "full" } : { kind: "buy", newMoney: money }),
    [stocks, stockTargets, mode, money],
  );
  const targetSum = Object.values(stockTargets).reduce((a, b) => a + b, 0);
  const hasTargets = targetSum > 0;
  // Exact, so equal weights add up to 100%; the inputs show them rounded.
  const equalWeight = stocks.length ? 100 / stocks.length : 0;

  function setTarget(symbol: string, value: string) {
    const next = { ...stockTargets };
    const n = Number(value);
    if (value.trim() === "" || !Number.isFinite(n) || n <= 0) delete next[symbol];
    else next[symbol] = Math.min(100, n);
    onTargetsChange(next);
  }

  function setCategory(symbol: string, value: string) {
    const next = { ...categories };
    if (!value) delete next[symbol];
    else next[symbol] = value;
    onCategoriesChange(next);
  }

  if (total <= 0) {
    return (
      <Card title="Aufteilung" hint={HELP.allocation}>
        <p className="text-sm text-zinc-500">Erfasse Positionen oder Konten, um zu sehen, wie dein Geld verteilt ist.</p>
      </Card>
    );
  }

  return (
    <Card
      title="Aufteilung"
      hint={HELP.allocation}
      action={
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            ["allocation", "Aufteilung"],
            ["rebalance", "Umschichten"],
          ]}
        />
      }
    >
      {tab === "allocation" ? (
        <>
          <div className="mb-3 flex items-center justify-between gap-2">
            <Tabs
              value={by}
              onChange={(v) => {
                setBy(v);
                setOpen(null);
                setActive(null);
              }}
              options={[
                ["class", "Anlageklasse"],
                ["sector", "Sektor"],
                ["currency", "Währung"],
                ["position", "Titel"],
              ]}
            />
          </div>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="shrink-0">
              <Donut
                slices={slices}
                color={color}
                active={active}
                onActive={setActive}
                center={discreet ? { label: "Total", value: "100%" } : { label: `Total ${currency}`, value: whole(total) }}
              />
              {legend.length > 0 && (
                <ul className="mx-auto mt-3 flex max-w-60 flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                  {legend.map((sector) => (
                    <li key={sector} className="flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: SECTOR_COLORS[sector] ?? GREY }} />
                      {label(sector)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <ul className="min-w-0 flex-1 divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
              {slices.map((s, i) => {
                // In the position view only the folded "Other" slice has positions worth listing.
                const expandable = by === "position" ? s.key === "Other" : s.positions.length > 0;
                const isOpen = open === s.key;
                const name = by === "position" ? s.positions[0]?.name : undefined;
                // Funds, crypto and unknowns have no industry; those list their positions instead.
                const byIndustry = by === "sector" && s.positions.some((p) => p.industry);
                return (
                  <li
                    key={s.key}
                    className={`-mx-1.5 rounded px-1.5 py-2 ${active === i ? "bg-zinc-50 dark:bg-zinc-800/60" : ""}`}
                    onMouseEnter={() => setActive(i)}
                    onMouseLeave={() => setActive(null)}
                  >
                    <button
                      className="flex w-full items-center gap-3 text-left disabled:cursor-default"
                      onClick={() => setOpen(isOpen ? null : s.key)}
                      disabled={!expandable}
                      aria-expanded={expandable ? isOpen : undefined}
                    >
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color(s, i) }} />
                      <span className="min-w-0 flex-1 truncate font-medium">
                        {label(s.key)}
                        {name && s.key !== "Other" && <span className="ml-1.5 text-xs font-normal text-zinc-500">{name}</span>}
                        {expandable && (
                          <span className="ml-1.5 text-xs font-normal text-zinc-500">
                            {byIndustry ? plural(industries(s, total).length, "Branche", "Branchen") : plural(s.positions.length, "Titel", "Titel")}{" "}
                            {isOpen ? "▴" : "▾"}
                          </span>
                        )}
                      </span>
                      {!discreet && <span className="hidden text-xs text-zinc-500 tabular-nums sm:inline">{m(s.value)}</span>}
                      <span className="w-14 text-right tabular-nums">{pct(s.share)}</span>
                    </button>
                    {isOpen && byIndustry && (
                      <ul className="mt-2 space-y-1.5 pl-5.5">
                        {industries(s, total).map((ind) => (
                          <li key={ind.industry} className="text-xs">
                            <div className="flex items-center gap-2">
                              <span className="min-w-0 flex-1 truncate font-medium">{label(ind.industry)}</span>
                              <span className="tabular-nums text-zinc-500">{pct(ind.share)}</span>
                            </div>
                            <div className="truncate text-zinc-500">{ind.positions.map((p) => p.symbol).join(" · ")}</div>
                          </li>
                        ))}
                      </ul>
                    )}
                    {isOpen && !byIndustry && (
                      <ul className="mt-2 space-y-1.5 pl-5.5">
                        {s.positions.map((p) => (
                          <li key={p.symbol} className="flex items-center gap-2 text-xs">
                            <span className="min-w-0 flex-1 truncate">
                              <span className="font-medium">{p.symbol}</span> <span className="text-zinc-500">{p.name}</span>
                            </span>
                            <span className="tabular-nums text-zinc-500">{pct(total ? p.value / total : 0)}</span>
                            {by === "class" && (
                              <select
                                className="rounded border border-zinc-300 bg-white px-1 py-0.5 dark:border-zinc-700 dark:bg-zinc-950"
                                value={categories[p.symbol] ?? ""}
                                onChange={(e) => setCategory(p.symbol, e.target.value)}
                                aria-label={`Anlageklasse von ${p.symbol}`}
                              >
                                <option value="">Automatisch ({label(defaultClass(quotes[p.symbol]))})</option>
                                {ASSET_CLASSES.filter((c) => c !== "Cash").map((c) => (
                                  <option key={c} value={c}>
                                    {label(c)}
                                  </option>
                                ))}
                              </select>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
          {by === "class" && <p className="mt-2 text-xs text-zinc-500">Öffne eine Klasse, um einen Titel einer anderen zuzuordnen.</p>}
        </>
      ) : stocks.length === 0 ? (
        <p className="text-sm text-zinc-500">Erfasse Aktien- oder ETF-Positionen, um zwischen ihnen umzuschichten.</p>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Tabs
              value={mode}
              onChange={setMode}
              options={[
                ["buy", "Nur kaufen"],
                ["full", "Ganz umschichten"],
              ]}
            />
            {mode === "buy" && (
              <label className="flex items-center gap-1.5 text-xs whitespace-nowrap text-zinc-500">
                Neues Geld
                <input
                  type="number"
                  min={0}
                  step="any"
                  className={`${inputClass} w-28 py-0.5 text-right tabular-nums`}
                  value={newMoney}
                  onChange={(e) => setNewMoney(e.target.value)}
                  placeholder="0"
                />
                {currency}
              </label>
            )}
          </div>

          <table className="w-full text-sm tabular-nums">
            <thead className="text-left text-xs text-zinc-500">
              <tr>
                <th className="py-1.5 font-medium">{plural(stocks.length, "Titel", "Titel")}</th>
                <th className="py-1.5 text-right font-medium">
                  <span className="inline-flex items-center gap-1">
                    Jetzt <InfoHint title="Jetzt">{HELP.rebalanceNow}</InfoHint>
                  </span>
                </th>
                <th className="py-1.5 pl-3 text-right font-medium">
                  <span className="inline-flex items-center gap-1">
                    Ziel <InfoHint title="Ziel">{HELP.rebalanceTarget}</InfoHint>
                  </span>
                </th>
                <th className="py-1.5 pl-3 text-right font-medium">
                  <span className="inline-flex items-center gap-1">
                    {mode === "full" ? "Kauf / Verkauf" : "Kauf"}{" "}
                    <InfoHint title={mode === "full" ? "Kauf / Verkauf" : "Kauf"}>{HELP.rebalanceTrade}</InfoHint>
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {stocks.map((s) => {
                const sym = s.key;
                const row = plan.rows.find((r) => r.key === sym);
                const delta = hasTargets ? row?.delta ?? 0 : 0;
                return (
                  <tr key={sym} className="border-t border-zinc-100 dark:border-zinc-800">
                    <td className="max-w-0 truncate py-1.5">
                      <span className="font-medium">{sym}</span> <span className="text-xs text-zinc-500">{s.positions[0]?.name}</span>
                    </td>
                    <td className="py-1.5 text-right">{pct(s.share)}</td>
                    <td className="py-1.5 pl-3 text-right">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="any"
                        className="w-16 rounded border border-zinc-300 bg-white px-1.5 py-0.5 text-right dark:border-zinc-700 dark:bg-zinc-950"
                        value={stockTargets[sym] !== undefined ? Math.round(stockTargets[sym] * 100) / 100 : ""}
                        placeholder="–"
                        onChange={(e) => setTarget(sym, e.target.value)}
                        aria-label={`Ziel für ${sym} in Prozent`}
                      />
                      <span className="ml-0.5 text-xs text-zinc-500">%</span>
                    </td>
                    <td className={`py-1.5 pl-3 text-right ${delta > 0.5 ? "text-emerald-600 dark:text-emerald-400" : delta < -0.5 ? "text-red-600 dark:text-red-400" : "text-zinc-400"}`}>
                      {Math.abs(delta) < 0.5 ? "–" : discreet ? `${delta > 0 ? "+" : "−"}${pct(Math.abs(delta) / plan.total)}` : `${delta > 0 ? "+" : "−"}${m(Math.abs(delta))}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className={Math.abs(targetSum - 100) < 0.01 || !hasTargets ? "text-zinc-500" : "text-amber-600 dark:text-amber-400"}>
              Ziele ergeben zusammen {+targetSum.toFixed(2)}%{hasTargets && Math.abs(targetSum - 100) >= 0.01 && " (sollten 100% sein)"}
            </span>
            <span className="flex gap-2">
              <button
                className={`${buttonClass} py-0.5 text-xs`}
                onClick={() =>
                  onTargetsChange(Object.fromEntries(stocks.filter((s) => s.share > 0).map((s) => [s.key, Math.round(s.share * 1000) / 10])))
                }
              >
                Aktuelle Aufteilung übernehmen
              </button>
              <button
                className={`${buttonClass} py-0.5 text-xs`}
                onClick={() => onTargetsChange(Object.fromEntries(stocks.map((s) => [s.key, equalWeight])))}
                title={`Allen ${plural(stocks.length, "Titel", "Titel")} das gleiche Gewicht geben`}
              >
                Gleich gewichtet · je {+equalWeight.toFixed(2)}%
              </button>
              {hasTargets && (
                <button className={`${buttonClass} py-0.5 text-xs`} onClick={() => onTargetsChange({})}>
                  Zurücksetzen
                </button>
              )}
            </span>
          </div>

          {hasTargets && (
            <div className="mt-4">
              <h3 className="mb-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">Vorgeschlagene Trades</h3>
              {mode === "buy" && money <= 0 ? (
                <p className="text-xs text-zinc-500">Gib ein, wie viel neues Geld du investieren willst.</p>
              ) : plan.trades.filter((t) => Math.abs(t.amount) >= 1).length === 0 ? (
                <p className="text-xs text-zinc-500">Du bist auf Kurs. Nichts zu tun.</p>
              ) : (
                <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
                  {plan.trades
                    .filter((t) => Math.abs(t.amount) >= 1)
                    .map((t) => (
                      <li key={t.symbol} className="flex items-center gap-2 py-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                            t.amount > 0
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                              : "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300"
                          }`}
                        >
                          {t.amount > 0 ? "Kauf" : "Verkauf"}
                        </span>
                        <span className="min-w-0 flex-1 truncate">
                          <span className="font-medium">{t.symbol}</span> <span className="text-xs text-zinc-500">{t.name}</span>
                        </span>
                        <span className="text-right text-xs tabular-nums">
                          {discreet ? (
                            pct(Math.abs(t.amount) / plan.total)
                          ) : (
                            <>
                              {t.shares !== 0 ? `${Math.abs(t.shares).toLocaleString("de-CH")} × ` : "< 1 Aktie · "}
                              <span className="text-zinc-500">≈ {m(Math.abs(t.amount))}</span>
                            </>
                          )}
                        </span>
                      </li>
                    ))}
                </ul>
              )}
              <p className="mt-2 text-xs text-zinc-500">
                Die Ziele sind Anteile an deinen Aktien und Aktien-ETFs; Konten und andere Klassen bleiben, wie sie sind. Stückzahlen sind abgerundet,
                Gebühren und Steuern nicht eingerechnet.
              </p>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
