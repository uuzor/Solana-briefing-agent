"use client";

import Link from "next/link";

import { ArrowDown, ArrowRight, ArrowUp, DollarSign, Layers, Trophy, Wallet } from "@keyline-icons/react";
import { cn } from "cn";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { EmptyState, Face, outlineButton, tag } from "@/app/(main)/dashboard/_components/page-chrome";
import { SimpleIcon } from "@/components/simple-icon";
import { type ChartConfig, ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { personOf } from "@/data/crm";

import { type Company, type CompanyLogo, type Period, type Point, periodOf, rangeOf, salesOf } from "./analytics-data";
import {
  ChartTip,
  change,
  chartFrame,
  count,
  Key,
  MeterRow,
  metaLink,
  money,
  moneyTick,
  percent,
  SectionHead,
  StatCard,
} from "./analytics-parts";

const config = {
  current: { label: "Revenue", color: "var(--primary)" },
  previous: { label: "Previous period", color: "var(--muted-foreground)" },
} satisfies ChartConfig;

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Sales: four KPIs, revenue against the period before, the pipeline by stage and the top accounts. */
export function SalesView({ period }: { readonly period: Period }) {
  const sales = salesOf(period);
  const vs = periodOf(period).previous;
  const { revenue, winRate, avgDeal, pipeline } = sales.kpis;

  return (
    <div className="flex flex-col gap-9">
      <section aria-label="Sales figures" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={DollarSign} label="Revenue" value={money(revenue[0])} delta={change(...revenue)} vs={vs} />
        <StatCard
          icon={Trophy}
          label="Win rate"
          value={percent.format(winRate[0])}
          delta={winRate[0] - winRate[1]}
          points
          vs={vs}
        />
        <StatCard icon={Wallet} label="Avg. deal size" value={money(avgDeal[0])} delta={change(...avgDeal)} vs={vs} />
        <StatCard icon={Layers} label="Pipeline value" value={money(pipeline[0])} delta={change(...pipeline)} vs={vs} />
      </section>

      <RevenueChart points={sales.revenue} period={period} />

      <div className="grid gap-9 lg:grid-cols-2 lg:gap-8">
        <Pipeline stages={sales.stages} leadToWon={sales.leadToWon} />
        <TopCompanies companies={sales.companies} />
      </div>
    </div>
  );
}

function RevenueChart({ points, period }: { readonly points: Point[]; readonly period: Period }) {
  const { label, previous } = periodOf(period);
  const peak = points.reduce((best, p) => (p.current > best.current ? p : best));
  const sum = points.reduce((t, p) => t + p.current, 0);

  return (
    <section aria-labelledby="revenue-heading">
      <SectionHead id="revenue-heading" title="Revenue">
        <span className="flex items-center gap-1.5">
          <Key />
          {label}
        </span>
        <span className="flex items-center gap-1.5">
          <Key dashed />
          {sentence(previous)}
        </span>
      </SectionHead>
      <figure className="mt-4">
        <ChartContainer config={config} className={cn(chartFrame, "h-56 sm:h-64")}>
          <AreaChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 4" stroke="var(--border)" />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tickMargin={10}
              minTickGap={28}
              interval="equidistantPreserveStart"
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tickMargin={6}
              width={46}
              tickCount={5}
              tickFormatter={moneyTick}
            />
            <ChartTooltip
              isAnimationActive={false}
              cursor={{ stroke: "var(--foreground)", strokeOpacity: 0.2, strokeDasharray: "3 3" }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as Point | undefined;
                return active && p ? (
                  <ChartTip
                    title={p.title}
                    rows={[
                      { label: "Revenue", value: money(p.current) },
                      { label: sentence(previous), value: money(p.previous), dashed: true },
                    ]}
                  />
                ) : null;
              }}
            />
            <Area
              dataKey="previous"
              type="monotone"
              stroke="var(--color-previous)"
              strokeOpacity={0.7}
              strokeWidth={1.25}
              strokeDasharray="4 4"
              fill="none"
              dot={false}
              activeDot={false}
              isAnimationActive={false}
            />
            {/* Charts draw in place: nothing animates on first paint or when the period changes. */}
            <Area
              dataKey="current"
              type="monotone"
              stroke="var(--color-current)"
              strokeWidth={1.5}
              fill="var(--color-current)"
              fillOpacity={0.08}
              isAnimationActive={false}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--background)", fill: "var(--color-current)" }}
            />
          </AreaChart>
        </ChartContainer>
        <figcaption className="sr-only">
          Revenue by {period === "quarter" ? "week" : "day"}, {rangeOf(period)}: {money(sum)} in total, highest on{" "}
          {peak.title} at {money(peak.current)}. The dashed line is {previous}.
        </figcaption>
      </figure>
    </section>
  );
}

function Pipeline({
  stages,
  leadToWon,
}: {
  readonly stages: readonly { readonly name: string; readonly deals: number; readonly value: number }[];
  readonly leadToWon: number;
}) {
  const top = Math.max(...stages.map((s) => s.value));
  return (
    <section aria-labelledby="pipeline-heading" className="@container min-w-0">
      <SectionHead id="pipeline-heading" title="Pipeline by stage">
        <span>
          <span className="text-foreground tabular-nums">{percent.format(leadToWon)}</span> lead to won
        </span>
      </SectionHead>
      <ol>
        {stages.map((s) => (
          <MeterRow key={s.name} name={s.name} share={s.value / top}>
            <span className="@max-sm:sr-only w-[4.5rem] text-end text-[12.5px] text-muted-foreground">
              {count.format(s.deals)} {s.deals === 1 ? "deal" : "deals"}
            </span>
            <span className="w-[4.5rem] text-end">{money(s.value)}</span>
          </MeterRow>
        ))}
      </ol>
    </section>
  );
}

function TopCompanies({ companies }: { readonly companies: readonly Company[] }) {
  return (
    <section aria-labelledby="companies-heading" className="@container min-w-0">
      <SectionHead id="companies-heading" title="Top companies">
        <Link href="/dashboard/contacts?stage=customer" className={metaLink}>
          Customers
          <ArrowRight className="size-3.5 select-none" aria-hidden="true" />
        </Link>
      </SectionHead>
      {companies.length ? (
        <ol>
          {companies.map((c, i) => {
            const owner = personOf(c.owner);
            return (
              <li
                key={c.name}
                className="flex items-center gap-2.5 border-border/60 border-b py-2 text-[14px] leading-5 last:border-b-0"
              >
                <span className="w-5 shrink-0 font-mono text-[11.5px] text-muted-foreground tabular-nums">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <BrandLogo logo={c.logo} />
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                <span className={cn(tag, "@max-md:hidden tabular-nums")}>
                  {c.deals} {c.deals === 1 ? "deal" : "deals"}
                </span>
                <span className="w-[4.5rem] shrink-0 text-end text-[13.5px] tabular-nums">{money(c.revenue)}</span>
                <Move by={c.move} />
                <Face person={owner} label={owner ? `Owner: ${owner.name}` : "No owner"} />
              </li>
            );
          })}
        </ol>
      ) : (
        <EmptyState
          title="No closed deals yet"
          description="Companies rank here once they close a deal."
          action={
            <Link href="/dashboard/contacts" className={outlineButton}>
              Open contacts
            </Link>
          }
        />
      )}
    </section>
  );
}

/** Places moved in the ranking: green up, red down, a dash when it held. */
function Move({ by }: { readonly by: number }) {
  if (!by) {
    return (
      <span className="w-8 shrink-0 text-end text-[12.5px] text-muted-foreground">
        <span aria-hidden="true">–</span>
        <span className="sr-only">Same rank</span>
      </span>
    );
  }
  const up = by > 0;
  const Arrow = up ? ArrowUp : ArrowDown;
  return (
    <span
      className={cn(
        "inline-flex w-8 shrink-0 items-center justify-end gap-0.5 text-[12.5px] tabular-nums",
        up ? "text-success" : "text-destructive",
      )}
    >
      <Arrow className="size-3" aria-hidden="true" />
      <span className="sr-only">{up ? "Up" : "Down"}</span>
      {Math.abs(by)}
    </span>
  );
}

/** Perceived lightness of a brand hex, 0–255. */
const lightness = (hex: string) => {
  const n = Number.parseInt(hex, 16);
  return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
};

function BrandLogo({ logo }: { readonly logo: CompanyLogo }) {
  if (logo === "slack") return <SlackMark />;
  // Marks keep their brand colour; near-black ones take the ink so they still read in dark mode.
  const ink = lightness(logo.hex) < 64;
  return (
    <SimpleIcon
      icon={logo}
      aria-hidden="true"
      className="size-4 shrink-0 select-none"
      style={{ fill: ink ? "var(--foreground)" : `#${logo.hex}` }}
    />
  );
}

/** Slack's pinwheel (simple-icons dropped it), drawn in the nearest tone tokens. */
function SlackMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0 select-none" aria-hidden="true">
      <g className="fill-tone-cyan-solid">
        <rect x="1" y="8" width="10" height="3.5" rx="1.75" />
        <rect x="7.5" y="1" width="3.5" height="6" rx="1.75" />
      </g>
      <g className="fill-tone-green-solid">
        <rect x="12.5" y="1" width="3.5" height="10" rx="1.75" />
        <rect x="17" y="7.5" width="6" height="3.5" rx="1.75" />
      </g>
      <g className="fill-tone-yellow-solid">
        <rect x="13" y="12.5" width="10" height="3.5" rx="1.75" />
        <rect x="13" y="17" width="3.5" height="6" rx="1.75" />
      </g>
      <g className="fill-destructive">
        <rect x="8" y="13" width="3.5" height="10" rx="1.75" />
        <rect x="1" y="13" width="6" height="3.5" rx="1.75" />
      </g>
    </svg>
  );
}
