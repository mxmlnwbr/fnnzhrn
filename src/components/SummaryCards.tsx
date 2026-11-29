import { formatMoney, formatPercent } from "@/lib/currency";
import { useDiscreet } from "@/lib/discreet";
import type { PortfolioSummary } from "@/lib/types";
import { HELP } from "@/lib/metric-help";
import { InfoHint } from "./InfoHint";
import { pnlClass } from "./ui";

function Stat({ label, hint, value, sub, tone }: { label: string; hint: string; value: string; sub?: string; tone?: number }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center gap-1.5 text-xs text-zinc-500">
        {label}
        <InfoHint title={label}>{hint}</InfoHint>
      </div>
      <div className={`mt-1 text-xl font-semibold tabular-nums ${tone !== undefined ? pnlClass(tone) : ""}`}>{value}</div>
      {sub && <div className={`text-xs tabular-nums ${tone !== undefined ? pnlClass(tone) : "text-zinc-500"}`}>{sub}</div>}
    </div>
  );
}

export function SummaryCards({ summary, currency }: { summary: PortfolioSummary; currency: string }) {
  const m = (v: number) => formatMoney(v, currency);
  const discreet = useDiscreet();
  const unrealizedPercent = summary.costBasis ? summary.unrealizedPL / summary.costBasis : undefined;

  if (discreet) {
    const share = (v: number) => `${summary.netWorth ? ((v / summary.netWorth) * 100).toFixed(1) : "0.0"}%`;
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Aufteilung" hint={HELP.split} value={`${share(summary.marketValue)} Aktien`} sub={`${share(summary.cash)} Konten`} />
        <Stat label="Heute" hint={HELP.today} value={formatPercent(summary.dayChangePercent)} tone={summary.dayChange} />
        <Stat
          label="Gewinn/Verlust"
          hint={HELP.unrealized}
          value={unrealizedPercent !== undefined ? formatPercent(unrealizedPercent) : "–"}
          tone={summary.unrealizedPL}
        />
        <Stat label="Gesamtrendite" hint={HELP.totalReturn} value={formatPercent(summary.totalReturnPercent)} tone={summary.totalReturn} />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat
        label="Vermögen"
        hint={HELP.netWorth}
        value={m(summary.netWorth)}
        sub={`Aktien ${m(summary.marketValue)} · Konten ${m(summary.cash)}`}
      />
      <Stat
        label="Heute"
        hint={HELP.today}
        value={m(summary.dayChange)}
        sub={formatPercent(summary.dayChangePercent)}
        tone={summary.dayChange}
      />
      <Stat
        label="Gewinn/Verlust"
        hint={HELP.unrealized}
        value={m(summary.unrealizedPL)}
        sub={unrealizedPercent !== undefined ? formatPercent(unrealizedPercent) : undefined}
        tone={summary.unrealizedPL}
      />
      <Stat
        label="Gesamtrendite"
        hint={HELP.totalReturn}
        value={m(summary.totalReturn)}
        sub={`${formatPercent(summary.totalReturnPercent)} · realisiert ${m(summary.realizedPL)} · Dividenden ${m(summary.dividends)}${
          summary.custodyFees ? ` · Depotgebühren ${m(-summary.custodyFees)}` : ""
        }`}
        tone={summary.totalReturn}
      />
    </div>
  );
}
