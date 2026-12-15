"use client";

import { useState, type ReactNode } from "react";

import { ArrowUpRight, ChevronDown } from "@keyline-icons/react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";

import { tag } from "@/app/(main)/dashboard/_components/page-chrome";
import CountUp from "@/components/CountUp";
import type {
  Citation,
  Confidence,
  CrossWindowResult,
  DataQuality,
  StrategyResult,
  WindowComparisonResult,
} from "@/lib/analytics";
import type { Brief, SearchResponse } from "@/lib/tailbrief";
import type { Proposal } from "@/lib/agent";

import { ProposalCard } from "./proposal-card";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const compactUsd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function fmtPct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function fmtUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return Math.abs(value) >= 1_000_000 ? compactUsd.format(value) : usd.format(value);
}

function fmtDate(value: string): string {
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function fmtDateTime(value: string | null): string {
  if (!value) return "just now";
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function CacheBadge({
  state,
  cachedAt,
  asOf,
}: {
  readonly state: "hit" | "miss" | "replaced";
  readonly cachedAt: string | null;
  readonly asOf: string;
}) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground">
      <span className={tag}>{state === "hit" ? "cached" : state === "replaced" ? "recomputed" : "computed"}</span>
      <span>{state === "hit" ? fmtDateTime(cachedAt) : fmtDateTime(asOf)}</span>
    </span>
  );
}

export function DataQualityBadge({ quality }: { readonly quality: DataQuality }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
      <span className={tag}>{quality.candles.toLocaleString("en-US")} candles</span>
      <span className={tag}>{quality.coveragePct.toFixed(0)}% coverage</span>
      {quality.excludedDays > 0 ? <span className={tag}>{quality.excludedDays} days excluded</span> : null}
      {quality.warning ? <span className="text-tone-orange-fg">{quality.warning}</span> : null}
    </div>
  );
}

export function ConfidenceRange({ confidence }: { readonly confidence: Confidence }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
      <span className={tag}>n={confidence.n}</span>
      <span className={tag}>95% CI</span>
      <span className="tabular-nums">
        {fmtPct(confidence.ciLowPct)} to {fmtPct(confidence.ciHighPct)}
      </span>
    </div>
  );
}

export function Citations({ citations }: { readonly citations: Citation[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
      <span>Sources</span>
      {citations.map((citation) => (
        <a
          key={citation.id}
          href={citation.sourceUrl ?? "#"}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 underline decoration-dotted underline-offset-2 hover:text-foreground"
          title={citation.endpoint}
        >
          CoinGecko OHLCV <ArrowUpRight className="size-3" />
        </a>
      ))}
    </div>
  );
}

function Stat({ label, value, hint }: { readonly label: string; readonly value: ReactNode; readonly hint?: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-foreground/[0.035] px-3 py-2.5">
      <div className="text-[11.5px] text-muted-foreground uppercase tracking-wide">{label}</div>
      <div className="mt-1 font-semibold text-[15px] tabular-nums">{value}</div>
      {hint ? <div className="mt-0.5 text-[11.5px] text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

function SectionTitle({ children }: { readonly children: ReactNode }) {
  return <h3 className="font-medium text-[13px] text-foreground/80">{children}</h3>;
}

function WindowComparisonCard({ result }: { readonly result: WindowComparisonResult }) {
  const [showDays, setShowDays] = useState(false);
  const labelA = result.a.label;
  const labelB = result.b.label;
  const deltaTone = result.deltaPct >= 0 ? "text-tone-green-fg" : "text-tone-red-fg";

  return (
    <article className="overflow-hidden rounded-xl bg-card ring-1 ring-border/70">
      <header className="flex flex-wrap items-start justify-between gap-2 border-border/60 border-b px-4 py-3">
        <div>
          <div className="font-medium text-[14px]">
            {result.request.symbol ?? result.request.address.slice(0, 6)} · {labelA} vs {labelB}
          </div>
          <div className="mt-1 text-[12px] text-muted-foreground">
            {fmtDate(result.request.from)} to {fmtDate(result.request.to)} · {result.request.timeframe} ·{" "}
            {result.request.tz}
          </div>
        </div>
        <CacheBadge state={result.cache.state} cachedAt={result.cache.cachedAt} asOf={result.asOf} />
      </header>

      <div className="space-y-4 p-4">
        <div className="grid gap-2 sm:grid-cols-3">
          <Stat
            label={labelA}
            value={fmtPct(result.a.meanReturnPct)}
            hint={`${result.a.days} days · up ${result.a.upDayRatePct.toFixed(0)}%`}
          />
          <Stat
            label={labelB}
            value={fmtPct(result.b.meanReturnPct)}
            hint={`${result.b.days} days · up ${result.b.upDayRatePct.toFixed(0)}%`}
          />
          <Stat
            label="A minus B"
            value={fmtPct(result.deltaPct)}
            hint={`consistency ${result.a.consistencyScorePct.toFixed(0)}%`}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <ConfidenceRange confidence={result.confidence} />
          <span className={`text-[12px] tabular-nums ${deltaTone}`}>
            buy & hold {fmtPct(result.baseline.buyHoldReturnPct)}
          </span>
        </div>

        <div>
          <SectionTitle>Daily return distribution</SectionTitle>
          <div className="mt-2 h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={result.distribution} margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="bucket" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                <YAxis tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" allowDecimals={false} />
                <ChartTooltip
                  contentStyle={{
                    background: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="a" name={labelA} fill="var(--chart-1)" radius={[3, 3, 0, 0]} />
                <Bar dataKey="b" name={labelB} fill="var(--chart-2)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          <Stat label="Random window mean" value={fmtPct(result.baseline.randomWindowMeanPct)} />
          <Stat label="Random p05" value={fmtPct(result.baseline.randomWindowP05Pct)} />
          <Stat label="Random p95" value={fmtPct(result.baseline.randomWindowP95Pct)} />
        </div>

        <button
          type="button"
          onClick={() => setShowDays((value) => !value)}
          className="inline-flex items-center gap-1 text-[12.5px] text-muted-foreground hover:text-foreground"
        >
          <ChevronDown className={`size-3.5 transition-transform ${showDays ? "rotate-180" : ""}`} />
          {showDays ? "Hide" : "Show"} day-by-day table ({result.daily.length})
        </button>
        {showDays ? (
          <div className="max-h-64 overflow-auto rounded-lg ring-1 ring-border/70">
            <table className="w-full text-left text-[12px]">
              <thead className="sticky top-0 bg-card text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Date</th>
                  <th className="px-3 py-2 font-medium">{labelA}</th>
                  <th className="px-3 py-2 font-medium">{labelB}</th>
                  <th className="px-3 py-2 font-medium">Delta</th>
                </tr>
              </thead>
              <tbody>
                {result.daily.map((row) => (
                  <tr key={row.date} className="border-border/50 border-t">
                    <td className="px-3 py-1.5 text-muted-foreground">{row.date}</td>
                    <td className="px-3 py-1.5 tabular-nums">{fmtPct(row.aReturnPct)}</td>
                    <td className="px-3 py-1.5 tabular-nums">{fmtPct(row.bReturnPct)}</td>
                    <td className="px-3 py-1.5 tabular-nums">{fmtPct(row.deltaPct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        <DataQualityBadge quality={result.dataQuality} />
        <Citations citations={result.citations} />
        <p className="text-[11.5px] text-muted-foreground">
          {result.attribution}. A window return is close of the last candle over open of the first candle. Days with
          incomplete candles are excluded. Past performance is not predictive.
        </p>
      </div>
    </article>
  );
}

function CrossWindowCard({ result }: { readonly result: CrossWindowResult }) {
  return (
    <article className="overflow-hidden rounded-xl bg-card ring-1 ring-border/70">
      <header className="flex flex-wrap items-start justify-between gap-2 border-border/60 border-b px-4 py-3">
        <div>
          <div className="font-medium text-[14px]">
            When {result.request.when.label} is {result.request.condition} {result.request.thresholdPct}%, then{" "}
            {result.request.then.label}
          </div>
          <div className="mt-1 text-[12px] text-muted-foreground">
            {fmtDate(result.request.from)} to {fmtDate(result.request.to)} · {result.request.tz}
          </div>
        </div>
        <CacheBadge state={result.cache.state} cachedAt={result.cache.cachedAt} asOf={result.asOf} />
      </header>
      <div className="space-y-4 p-4">
        <div className="grid gap-2 sm:grid-cols-3">
          <Stat label="Occurrences" value={number.format(result.n)} hint="matching days" />
          <Stat label="Mean next window" value={fmtPct(result.meanThenReturnPct)} />
          <Stat label="Up rate" value={`${result.upRatePct.toFixed(0)}%`} />
        </div>
        <ConfidenceRange confidence={result.confidence} />
        <div className="max-h-56 overflow-auto rounded-lg ring-1 ring-border/70">
          <table className="w-full text-left text-[12px]">
            <thead className="sticky top-0 bg-card text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Date</th>
                <th className="px-3 py-2 font-medium">When</th>
                <th className="px-3 py-2 font-medium">Then</th>
              </tr>
            </thead>
            <tbody>
              {result.daily.map((row) => (
                <tr key={row.date} className="border-border/50 border-t">
                  <td className="px-3 py-1.5 text-muted-foreground">{row.date}</td>
                  <td className="px-3 py-1.5 tabular-nums">{fmtPct(row.whenReturnPct)}</td>
                  <td className="px-3 py-1.5 tabular-nums">{fmtPct(row.thenReturnPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <DataQualityBadge quality={result.dataQuality} />
        <Citations citations={result.citations} />
      </div>
    </article>
  );
}

function StrategyCard({ result }: { readonly result: StrategyResult }) {
  const [showTrades, setShowTrades] = useState(false);
  return (
    <article className="overflow-hidden rounded-xl bg-card ring-1 ring-border/70">
      <header className="flex flex-wrap items-start justify-between gap-2 border-border/60 border-b px-4 py-3">
        <div>
          <div className="font-medium text-[14px]">
            Strategy test · {result.rule.symbol ?? result.rule.address.slice(0, 6)}
          </div>
          <div className="mt-1 text-[12px] text-muted-foreground">
            {fmtDate(result.rule.from)} to {fmtDate(result.rule.to)} · spot candles · fees + slippage applied
          </div>
        </div>
        <CacheBadge state={result.cache.state} cachedAt={result.cache.cachedAt} asOf={result.asOf} />
      </header>
      <div className="space-y-4 p-4">
        <div className="grid gap-2 sm:grid-cols-4">
          <Stat
            label="Final equity"
            value={<CountUp to={result.summary.finalEquityUsd} prefix="$" decimals={2} />}
            hint={`${result.summary.trades} trades`}
          />
          <Stat label="Total return" value={fmtPct(result.summary.totalReturnPct)} />
          <Stat label="Win rate" value={`${result.summary.winRatePct.toFixed(0)}%`} />
          <Stat
            label="Max drawdown"
            value={fmtPct(-result.summary.maxDrawdownPct)}
            hint={`${result.summary.liquidations} liquidations`}
          />
        </div>
        <div>
          <SectionTitle>Equity curve</SectionTitle>
          <div className="mt-2 h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={result.equityCurve} margin={{ top: 4, right: 8, bottom: 0, left: -12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="t" tickFormatter={fmtDate} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                <YAxis tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" domain={["auto", "auto"]} />
                <ChartTooltip
                  labelFormatter={(value) => fmtDate(String(value))}
                  formatter={(value) => [fmtUsd(Number(value)), "Equity"]}
                  contentStyle={{
                    background: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Line type="monotone" dataKey="equityUsd" stroke="var(--chart-1)" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <Stat label="Buy & hold" value={fmtUsd(result.baselines.buyHoldUsd)} />
          <Stat label="Random entry mean" value={fmtUsd(result.baselines.randomEntryMeanUsd)} />
          <Stat label="Random p95" value={fmtUsd(result.baselines.randomEntryP95Usd)} />
        </div>
        <ConfidenceRange confidence={result.confidence} />
        {result.split ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <Stat
              label="Train return"
              value={fmtPct(result.split.train.totalReturnPct)}
              hint={`${result.split.train.trades} trades`}
            />
            <Stat
              label="Test return"
              value={fmtPct(result.split.test.totalReturnPct)}
              hint={`${result.split.test.trades} trades`}
            />
          </div>
        ) : null}
        <button
          type="button"
          onClick={() => setShowTrades((value) => !value)}
          className="inline-flex items-center gap-1 text-[12.5px] text-muted-foreground hover:text-foreground"
        >
          <ChevronDown className={`size-3.5 transition-transform ${showTrades ? "rotate-180" : ""}`} />
          {showTrades ? "Hide" : "Show"} trades ({result.trades.length})
        </button>
        {showTrades ? (
          <div className="max-h-64 overflow-auto rounded-lg ring-1 ring-border/70">
            <table className="w-full text-left text-[12px]">
              <thead className="sticky top-0 bg-card text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Entry</th>
                  <th className="px-3 py-2 font-medium">Exit</th>
                  <th className="px-3 py-2 font-medium">P&L</th>
                  <th className="px-3 py-2 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody>
                {result.trades.map((trade) => (
                  <tr key={`${trade.entryAt}-${trade.exitAt}`} className="border-border/50 border-t">
                    <td className="px-3 py-1.5 text-muted-foreground">{fmtDateTime(trade.entryAt)}</td>
                    <td className="px-3 py-1.5 text-muted-foreground">{fmtDateTime(trade.exitAt)}</td>
                    <td
                      className={`px-3 py-1.5 tabular-nums ${
                        trade.pnlUsd >= 0 ? "text-tone-green-fg" : "text-tone-red-fg"
                      }`}
                    >
                      {fmtUsd(trade.pnlUsd)}
                    </td>
                    <td className="px-3 py-1.5 text-muted-foreground">{trade.exitReason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        <DataQualityBadge quality={result.dataQuality} />
        <ul className="list-disc space-y-1 ps-4 text-[11.5px] text-muted-foreground">
          {result.caveats.map((caveat) => (
            <li key={caveat}>{caveat}</li>
          ))}
        </ul>
        <Citations citations={result.citations} />
      </div>
    </article>
  );
}

function SearchCard({ result }: { readonly result: SearchResponse }) {
  return (
    <article className="overflow-hidden rounded-xl bg-card ring-1 ring-border/70">
      <header className="border-border/60 border-b px-4 py-3">
        <div className="font-medium text-[14px]">Search · {result.query ?? result.symbol ?? "results"}</div>
        <div className="mt-1 text-[12px] text-muted-foreground">
          {result.count} matches · {result.attribution}
        </div>
      </header>
      <ul className="divide-y divide-border/50">
        {result.items.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <div className="min-w-0">
              <div className="truncate font-medium text-[13px]">
                {item.symbol} · {item.name}
              </div>
              <div className="text-[11.5px] text-muted-foreground">
                {item.id} · rank {item.marketCapRank ?? "—"}
              </div>
            </div>
            <div className="text-right text-[12px] tabular-nums">
              <div>{fmtUsd(item.priceUsd)}</div>
              <div className={item.change24hPct && item.change24hPct >= 0 ? "text-tone-green-fg" : "text-tone-red-fg"}>
                {fmtPct(item.change24hPct)}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </article>
  );
}

function BriefCard({ brief }: { readonly brief: Brief }) {
  const metrics = new Map(brief.metrics.map((metric) => [metric.id, metric]));
  return (
    <article className="overflow-hidden rounded-xl bg-card ring-1 ring-border/70">
      <header className="border-border/60 border-b px-4 py-3">
        <div className="font-medium text-[14px]">Latest brief</div>
        <div className="mt-1 text-[12px] text-muted-foreground">
          {brief.kind} · {fmtDateTime(brief.generatedAt)} · {brief.citations.length} citations
        </div>
      </header>
      <div className="space-y-3 p-4">
        <p className="text-[13px] leading-5">{brief.summary}</p>
        {brief.sections.map((section) => (
          <div key={section.type}>
            <SectionTitle>{section.title}</SectionTitle>
            <ul className="mt-1 space-y-1.5">
              {section.items.map((item) => (
                <li key={item.id} className="text-[12.5px]">
                  <span className="font-medium">{item.title}</span>
                  {item.why ? <span className="text-muted-foreground"> · {item.why}</span> : null}
                  <div className="mt-1 flex flex-wrap gap-1">
                    {item.metricIds.map((metricId) => {
                      const metric = metrics.get(metricId);
                      if (!metric) return null;
                      return (
                        <span key={metricId} className={tag}>
                          {metric.label}:{" "}
                          {typeof metric.value === "number" ? number.format(metric.value) : String(metric.value ?? "—")}
                          {metric.unit === "pct" ? "%" : ""}
                        </span>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <Citations citations={brief.citations} />
      </div>
    </article>
  );
}

function SavedCard({ title, detail, href }: { readonly title: string; readonly detail: string; readonly href?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-card p-3 text-[12.5px] ring-1 ring-border/70">
      <div className="min-w-0">
        <span className="font-medium">{title}</span> <span className="text-muted-foreground">{detail}</span>
      </div>
      {href ? (
        <a href={href} className="inline-flex shrink-0 items-center gap-1 font-medium underline-offset-4 hover:underline">
          Share <ArrowUpRight className="size-3" />
        </a>
      ) : null}
    </div>
  );
}

export type ArtifactOutput = {
  kind?: string;
  result?: unknown;
  brief?: Brief;
  saved?: { id: string; name: string; shareSlug?: string | null };
  proposal?: Proposal;
  symbol?: string;
  address?: string;
};

export function Artifact({ output }: { readonly output: ArtifactOutput }) {
  if (output.kind === "window_comparison" && output.result) {
    return <WindowComparisonCard result={output.result as WindowComparisonResult} />;
  }
  if (output.kind === "cross_window" && output.result) {
    return <CrossWindowCard result={output.result as CrossWindowResult} />;
  }
  if (output.kind === "strategy" && output.result) {
    return <StrategyCard result={output.result as StrategyResult} />;
  }
  if (output.kind === "search") {
    return <SearchCard result={output as unknown as SearchResponse} />;
  }
  if (output.kind === "brief" && output.brief) {
    return <BriefCard brief={output.brief} />;
  }
  if (output.kind === "proposal" && output.proposal) {
    return <ProposalCard proposal={output.proposal} />;
  }
  if (output.kind === "saved_analysis" && output.saved) {
    return <SavedCard title="Analysis saved" detail={output.saved.name} href={output.saved.shareSlug ? `/share/${output.saved.shareSlug}` : undefined} />;
  }
  if (output.kind === "saved_strategy" && output.saved) {
    return <SavedCard title="Strategy saved" detail={output.saved.name} href={output.saved.shareSlug ? `/share/${output.saved.shareSlug}` : undefined} />;
  }
  if (output.kind === "token" && output.symbol) {
    return (
      <SavedCard
        title={`${output.symbol} resolved`}
        detail={output.address ? `${output.address.slice(0, 8)}…${output.address.slice(-6)}` : ""}
      />
    );
  }
  return null;
}
