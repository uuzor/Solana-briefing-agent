import type { ComponentType, ReactNode } from "react";

import { ArrowDown, ArrowUp, type IconProps } from "@keyline-icons/react";
import { cn } from "cn";

import { focusRing, popup, statCard } from "@/app/(main)/dashboard/_components/page-chrome";
import { formatCurrency } from "@/lib/utils";

/* The pieces both analytics views share: figures, section heads, links and the chart tooltip. */

const compact = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 2,
});
const axis = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact" });
/** Always one decimal, so shares and changes line up in a column: 27.0%, 20.8%. */
export const percent = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
export const count = new Intl.NumberFormat("en-US");

/** Whole dollars below a million, compact above: $43,920 · $1.85M. */
export const money = (n: number) => (n >= 1e6 ? compact.format(n) : formatCurrency(n, { noDecimals: true }));
/** Axis ticks: $0, $5K, $10K. */
export const moneyTick = (n: number) => axis.format(n);
export const change = (now: number, before: number) => (before ? (now - before) / before : 0);

/**
 * Chart frame: axis labels aren't selectable, and since the chart wrapper hides the outline of
 * recharts' focusable plot, the ring is drawn around the frame so arrow-key reading shows focus.
 */
export const chartFrame =
  "aspect-auto w-full select-none rounded-md text-[11.5px] has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-4 has-focus-visible:ring-offset-background";

/** Small inline link (View all, Customers): press feedback and a 32px hit area around 12.5px text. */
export const metaLink = cn(
  "relative inline-flex items-center gap-1 whitespace-nowrap rounded-md text-[12.5px] text-muted-foreground transition-[color,scale] duration-150 ease-out before:absolute before:-inset-x-1.5 before:-inset-y-1.5 hover:text-foreground active:scale-[0.97] motion-reduce:transition-none",
  focusRing,
);

/** One KPI: label, the figure, and how it moved against the period before. */
export function StatCard({
  icon: Icon,
  label,
  value,
  delta,
  vs,
  points,
}: {
  readonly icon: ComponentType<IconProps>;
  readonly label: string;
  readonly value: string;
  /** Relative change (0.12 = 12%), or percentage points when `points` is set. */
  readonly delta: number;
  readonly vs: string;
  readonly points?: boolean;
}) {
  const up = delta >= 0;
  const Arrow = up ? ArrowUp : ArrowDown;
  return (
    <div className={cn(statCard, "flex min-w-0 flex-col gap-1.5")}>
      <p className="flex min-h-6 min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
        <Icon className="size-4 shrink-0 select-none" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </p>
      <p className="truncate font-medium text-[24px] tabular-nums leading-8 tracking-[-0.02em]">{value}</p>
      <p className="flex flex-wrap items-center gap-x-1.5 text-[12.5px] leading-5">
        <span
          className={cn(
            "inline-flex items-center gap-0.5 whitespace-nowrap tabular-nums",
            up ? "text-success" : "text-destructive",
          )}
        >
          <Arrow className="size-3 select-none" aria-hidden="true" />
          <span className="sr-only">{up ? "Up" : "Down"}</span>
          {points ? `${Math.abs(delta * 100).toFixed(1)} pts` : percent.format(Math.abs(delta))}
        </span>
        <span className="whitespace-nowrap text-muted-foreground">vs {vs}</span>
      </p>
    </div>
  );
}

/** Section title on a hairline, with meta or a legend on the right (the Task Board list heading). */
export function SectionHead({
  id,
  title,
  children,
}: {
  readonly id: string;
  readonly title: ReactNode;
  readonly children?: ReactNode;
}) {
  return (
    <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-border/70 border-b pb-2">
      <h2 id={id} className="font-medium text-[14px] leading-5">
        {title}
      </h2>
      {children ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted-foreground">
          {children}
        </div>
      ) : null}
    </div>
  );
}

/** Legend key: a solid swatch for the series, a dashed rule for the comparison. */
export function Key({ dashed, className }: { readonly dashed?: boolean; readonly className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "shrink-0 select-none",
        dashed ? "w-3 border-foreground/45 border-t-[1.5px] border-dashed" : "size-2 rounded-[2px] bg-primary",
        className,
      )}
    />
  );
}

/**
 * Chart tooltip: the bucket on top, one row per series, on the `popup` shadow. It mounts when the
 * pointer or the arrow keys reach the plot and fades in after a short delay; moving on to the next
 * point keeps it mounted, so adjacent readings are instant.
 */
export function ChartTip({
  title,
  rows,
}: {
  readonly title: string;
  readonly rows: readonly { readonly label: string; readonly value: string; readonly dashed?: boolean }[];
}) {
  return (
    <div
      className={cn(
        "grid min-w-44 gap-1.5 rounded-lg bg-popover px-3 py-2.5 text-[12.5px] text-popover-foreground starting:opacity-0 ring-1 ring-foreground/[0.08] transition-opacity delay-150 duration-150 ease-out",
        popup,
      )}
    >
      <p className="whitespace-nowrap font-medium">{title}</p>
      {rows.map((row) => (
        <p key={row.label} className="flex items-center gap-2">
          <Key dashed={row.dashed} />
          <span className="text-muted-foreground">{row.label}</span>
          <span className="ms-auto ps-3 tabular-nums">{row.value}</span>
        </p>
      ))}
    </div>
  );
}

/** A labelled share bar in a hairline row: name, the bar, then the figures. */
export function MeterRow({
  name,
  share,
  children,
}: {
  readonly name: string;
  /** 0–1 of the longest bar. */
  readonly share: number;
  readonly children: ReactNode;
}) {
  return (
    <li className="grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_auto] items-center gap-x-3 border-border/60 border-b py-2.5 text-[13.5px] leading-5 last:border-b-0">
      <span className="truncate">{name}</span>
      {/* No width transition: the period control is keyboard-driven and used often, so bars just redraw. */}
      <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-[2px] bg-foreground/[0.06]">
        <span className="block h-full rounded-[2px] bg-primary" style={{ width: `${Math.max(2, share * 100)}%` }} />
      </span>
      <span className="flex items-center justify-end gap-3 whitespace-nowrap tabular-nums">{children}</span>
    </li>
  );
}
