import Link from "next/link";

import { ArrowUpRight, FileText, Search, Sparkle } from "@keyline-icons/react";

import { PAGE, PageTitle, primaryButton, statCard, tag } from "@/app/(main)/dashboard/_components/page-chrome";
import { SearchPanel } from "@/app/(main)/dashboard/_components/tail-brief/search-panel";

const STATS = [
  { label: "Data", value: "OHLCV", note: "CoinGecko hourly candles" },
  { label: "Engine", value: "Deterministic", note: "backend math, not model math" },
  { label: "Baselines", value: "3", note: "buy & hold, random window, random entry" },
  { label: "Output", value: "Cited", note: "every card links its API call" },
] as const;

const SECTIONS = [
  ["Window compare", "04:00–09:00 vs 18:00–21:00 on the same token, paired by day."],
  ["Cross-window", "When a session is down 2%, what does the next session do?"],
  ["Strategy backtest", "3x long at 16:00 when 16:00 < 09:00, with fees and slippage."],
  ["Honesty layer", "Confidence interval, data-quality badge, and a baseline for every result."],
] as const;

export default function Page() {
  return (
    <div className={PAGE}>
      <PageTitle
        title="CoinDayTime"
        description="Ask what time does to price. Compare sessions, test conditional rules, and get a cited card with a confidence range and a baseline."
        actions={
          <Link href="/dashboard/chat" className={primaryButton}>
            <Sparkle className="size-4" aria-hidden="true" />
            Open CoinDayTime
          </Link>
        }
      />

      <section aria-label="Key figures" className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {STATS.map((stat) => (
          <div key={stat.label} className={statCard}>
            <p className="text-[13px] text-muted-foreground">{stat.label}</p>
            <p className="mt-2 font-semibold text-[24px] leading-8 tracking-tight">{stat.value}</p>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">{stat.note}</p>
          </div>
        ))}
      </section>

      <div className="mt-8 grid gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="font-medium text-[15px]">Start with a token</h2>
            <span className={tag}>live search</span>
          </div>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Ticker or name. CoinDayTime resolves the Solana mint, then runs time-of-day math on hourly candles.
          </p>
          <div className="mt-4">
            <SearchPanel compact />
          </div>

          <div className="mt-8 rounded-xl bg-card p-4 ring-1 ring-border/70">
            <div className="flex items-center gap-2">
              <Sparkle className="size-4 text-muted-foreground" aria-hidden="true" />
              <h2 className="font-medium text-[14px]">What you can ask</h2>
            </div>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {SECTIONS.map(([title, body]) => (
                <li key={title} className="rounded-lg bg-foreground/[0.025] p-3">
                  <p className="font-medium text-[13px]">{title}</p>
                  <p className="mt-0.5 text-[12.5px] leading-5 text-muted-foreground">{body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <aside className="flex min-w-0 flex-col gap-3">
          <div className="rounded-xl bg-card p-4 ring-1 ring-border/70">
            <div className="flex items-center gap-2">
              <Search className="size-4 text-muted-foreground" aria-hidden="true" />
              <h2 className="font-medium text-[14px]">Chat-first, not chart-first</h2>
            </div>
            <p className="mt-1.5 text-[12.5px] leading-5 text-muted-foreground">
              The agent picks the analysis. The backend computes it. The interface renders the card, so the model
              never has to carry a number in prose.
            </p>
            <Link
              href="/dashboard/chat"
              className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-medium underline-offset-4 hover:underline"
            >
              Ask a question <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="rounded-xl bg-card p-4 ring-1 ring-border/70">
            <div className="flex items-center gap-2">
              <FileText className="size-4 text-muted-foreground" aria-hidden="true" />
              <h2 className="font-medium text-[14px]">Audit-ready output</h2>
            </div>
            <p className="mt-1.5 text-[12.5px] leading-5 text-muted-foreground">
              Every card carries the CoinGecko OHLCV call, a cache state, a confidence interval, and a data-quality
              badge. Days with incomplete candles are excluded and counted.
            </p>
            <Link
              href="/dashboard/chat"
              className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-medium underline-offset-4 hover:underline"
            >
              Run an analysis <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
