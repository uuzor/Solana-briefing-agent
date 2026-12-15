import Link from "next/link";

import { ArrowUpRight } from "@keyline-icons/react";
import { cn } from "cn";

import { focusRing, statCard } from "@/app/(main)/dashboard/_components/page-chrome";

import { STATS, type Stat } from "./overview-data";

/** Thin bars, oldest to newest; the last (now) is ink, the rest a quiet grey (Pro stat card sparkline). */
function Trend({ bars }: { readonly bars: readonly number[] }) {
  return (
    <span aria-hidden="true" className="@md:flex hidden h-8 shrink-0 select-none items-end gap-[3px]">
      {bars.map((h, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed series, position is the identity.
          key={i}
          className={cn("w-[2.5px] rounded-[2px]", i === bars.length - 1 ? "bg-foreground" : "bg-foreground/15")}
          style={{ height: `${h}%` }}
        />
      ))}
    </span>
  );
}

/** A 32px ring split into the parts of the total, in their tone; hover or a screen reader gives the split. */
function Meter({ parts }: { readonly parts: NonNullable<Stat["parts"]> }) {
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  const c = 2 * Math.PI * 12;
  const split = parts.map((p) => `${p.value} ${p.label}`).join(", ");
  let at = 0;
  return (
    <svg viewBox="0 0 32 32" role="img" aria-label={split} className="size-8 shrink-0 -rotate-90 select-none">
      <title>{split}</title>
      <circle cx="16" cy="16" r="12" fill="none" strokeWidth="4" className="stroke-foreground/[0.06]" />
      {parts.map((p) => {
        const len = (p.value / total) * c;
        const arc = (
          <circle
            key={p.label}
            cx="16"
            cy="16"
            r="12"
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
            strokeDasharray={`${Math.max(len - 1.5, 0.5)} ${c}`}
            strokeDashoffset={-at}
            className={p.ink}
          />
        );
        at += len;
        return arc;
      })}
    </svg>
  );
}

/** Four headline numbers; each card opens the screen behind it. */
export function StatCards() {
  return (
    <section data-stats aria-label="Key figures" className="grid @4xl:grid-cols-4 grid-cols-2 gap-3">
      {STATS.map((s) => (
        <Link
          key={s.label}
          href={s.href}
          className={cn(
            statCard,
            "group flex min-w-0 flex-col gap-3 transition-[box-shadow,scale] duration-150 ease-out hover:ring-border active:scale-[0.97] motion-reduce:transition-none",
            focusRing,
          )}
        >
          <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <s.icon className="size-4 shrink-0 text-foreground/60" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{s.label}</span>
            <ArrowUpRight
              className="@md:block hidden size-4 shrink-0 opacity-0 transition-opacity duration-150 group-focus-visible:opacity-100 motion-reduce:transition-none rtl:-scale-x-100 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100"
              aria-hidden="true"
            />
          </span>
          <span className="flex items-end justify-between gap-3">
            <span className="min-w-0 truncate font-semibold text-[26px] tabular-nums leading-8 tracking-tight">
              {s.value}
            </span>
            {/* Phones keep the number whole; the bars come back from @md. */}
            {s.trend ? <Trend bars={s.trend} /> : null}
            {s.parts ? <Meter parts={s.parts} /> : null}
          </span>
          <span className="truncate text-[12.5px] text-muted-foreground">
            <span className="font-medium text-tone-green-fg tabular-nums">{s.delta}</span> {s.since}
          </span>
        </Link>
      ))}
    </section>
  );
}
