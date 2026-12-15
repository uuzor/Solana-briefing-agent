"use client";

import Link from "next/link";

import { ArrowRight, Building, Folder, SquareCheck, Target } from "@keyline-icons/react";
import { cn } from "cn";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ReferenceDot, XAxis, YAxis } from "recharts";

import { type ChartConfig, ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { DEMO_NOW } from "@/lib/demo-clock";

import { ACTIVE_PROJECTS, activityOf, type Period, type Point, PROJECTS_BY_MONTH, periodOf } from "./analytics-data";
import {
  ChartTip,
  change,
  chartFrame,
  count,
  MeterRow,
  metaLink,
  percent,
  SectionHead,
  StatCard,
} from "./analytics-parts";

const projectsConfig = { projects: { label: "Active projects", color: "var(--primary)" } } satisfies ChartConfig;
const targetConfig = { current: { label: "Target reached", color: "var(--primary)" } } satisfies ChartConfig;
const lastMonth = PROJECTS_BY_MONTH[DEMO_NOW.getMonth()];

/** Activity: tasks, projects, companies and the team's target, restyled from the old Activity tab. */
export function ActivityView({ period }: { readonly period: Period }) {
  const activity = activityOf(period);
  const vs = periodOf(period).previous;
  const [average, averageBefore] = activity.targetAverage;

  return (
    <div className="flex flex-col gap-9">
      <section aria-label="Activity figures" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          icon={SquareCheck}
          label="Completed tasks"
          value={count.format(activity.completed[0])}
          delta={change(...activity.completed)}
          vs={vs}
        />
        <StatCard
          icon={Folder}
          label="Active projects"
          value={count.format(activity.projects[0])}
          delta={change(...activity.projects)}
          vs={vs}
        />
        <StatCard
          icon={Building}
          label="Active companies"
          value={count.format(activity.companies[0])}
          delta={change(...activity.companies)}
          vs={vs}
        />
        <StatCard
          icon={Target}
          label="Target reached"
          value={`${average}%`}
          delta={(average - averageBefore) / 100}
          points
          vs={vs}
        />
      </section>

      <ProjectsChart />

      <div className="grid gap-9 lg:grid-cols-2 lg:gap-8">
        <Industries industries={activity.industries} total={activity.companies[0]} />
        <TargetChart points={activity.target} period={period} average={average} />
      </div>
    </div>
  );
}

/** The year so far, month by month; the period doesn't change it, so its heading says what it shows. */
function ProjectsChart() {
  const known = PROJECTS_BY_MONTH.filter((m) => m.projects !== null);
  return (
    <section aria-labelledby="projects-heading">
      <SectionHead id="projects-heading" title="Active projects">
        <span className="whitespace-nowrap tabular-nums">{DEMO_NOW.getFullYear()} by month</span>
        <Link href="/dashboard/tasks" className={metaLink}>
          Task board
          <ArrowRight className="size-3.5 select-none" aria-hidden="true" />
        </Link>
      </SectionHead>
      <figure className="mt-4">
        <ChartContainer config={projectsConfig} className={cn(chartFrame, "h-56 sm:h-64")}>
          <AreaChart data={PROJECTS_BY_MONTH} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 4" stroke="var(--border)" />
            <XAxis
              dataKey="month"
              axisLine={false}
              tickLine={false}
              tickMargin={10}
              interval="equidistantPreserveStart"
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tickMargin={6}
              width={32}
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
            />
            <ChartTooltip
              isAnimationActive={false}
              cursor={{ stroke: "var(--foreground)", strokeOpacity: 0.2, strokeDasharray: "3 3" }}
              content={({ active, payload }) => {
                const m = payload?.[0]?.payload as (typeof PROJECTS_BY_MONTH)[number] | undefined;
                return active && m?.projects != null ? (
                  <ChartTip title={m.title} rows={[{ label: "Active projects", value: count.format(m.projects) }]} />
                ) : null;
              }}
            />
            <Area
              dataKey="projects"
              type="monotone"
              stroke="var(--color-projects)"
              strokeWidth={1.5}
              fill="var(--color-projects)"
              fillOpacity={0.08}
              isAnimationActive={false}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--background)", fill: "var(--color-projects)" }}
            />
            {/* The end of the line is this month: marked, as the figure the stat card quotes. */}
            <ReferenceDot
              x={lastMonth.month}
              y={ACTIVE_PROJECTS}
              r={4}
              fill="var(--color-projects)"
              stroke="var(--background)"
              strokeWidth={2}
            />
          </AreaChart>
        </ChartContainer>
        <figcaption className="sr-only">
          Active projects at the end of each month in {DEMO_NOW.getFullYear()}:{" "}
          {known.map((m) => `${m.month} ${m.projects}`).join(", ")}. Later months have no data yet.
        </figcaption>
      </figure>
    </section>
  );
}

function Industries({
  industries,
  total,
}: {
  readonly industries: readonly { readonly name: string; readonly count: number }[];
  readonly total: number;
}) {
  const top = Math.max(...industries.map((i) => i.count));
  return (
    <section aria-labelledby="industries-heading" className="@container min-w-0">
      <SectionHead id="industries-heading" title="Active companies">
        <span className="whitespace-nowrap">By industry</span>
      </SectionHead>
      <ol>
        {industries.map((i) => (
          <MeterRow key={i.name} name={i.name} share={i.count / top}>
            <span className="@max-sm:sr-only w-12 text-end text-[12.5px] text-muted-foreground">
              {percent.format(i.count / total)}
            </span>
            <span className="w-9 text-end">{count.format(i.count)}</span>
          </MeterRow>
        ))}
      </ol>
    </section>
  );
}

function TargetChart({
  points,
  period,
  average,
}: {
  readonly points: Point[];
  readonly period: Period;
  readonly average: number;
}) {
  const by = period === "quarter" ? "week" : "day";
  const hit = points.filter((p) => p.current >= 100).length;
  return (
    <section aria-labelledby="target-heading" className="min-w-0">
      <SectionHead id="target-heading" title="Completed target">
        <span className="whitespace-nowrap">Share of the daily target, by {by}</span>
      </SectionHead>
      <figure className="mt-4">
        <ChartContainer config={targetConfig} className={cn(chartFrame, "h-56")}>
          <BarChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 4" stroke="var(--border)" />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tickMargin={10}
              minTickGap={16}
              interval="equidistantPreserveStart"
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tickMargin={6}
              width={44}
              domain={[0, 100]}
              ticks={[0, 50, 100]}
              tickFormatter={(v: number) => `${v}%`}
            />
            <ChartTooltip
              isAnimationActive={false}
              cursor={{ fill: "var(--foreground)", fillOpacity: 0.04 }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as Point | undefined;
                return active && p ? (
                  <ChartTip title={p.title} rows={[{ label: "Target reached", value: `${p.current}%` }]} />
                ) : null;
              }}
            />
            <Bar
              dataKey="current"
              fill="var(--color-current)"
              radius={[3, 3, 0, 0]}
              maxBarSize={16}
              isAnimationActive={false}
            />
          </BarChart>
        </ChartContainer>
        <figcaption className="sr-only">
          Share of the daily task target reached, by {by}: {average}% on average, the full target reached{" "}
          {hit === 1 ? "once" : `${hit} times`}. {points.map((p) => `${p.title} ${p.current}%`).join(", ")}.
        </figcaption>
      </figure>
    </section>
  );
}
