"use client";

import { useEffect, useState } from "react";

import { Search, Sparkle } from "@keyline-icons/react";
import { cn } from "cn";

import { EmptyState, focusRing, tag } from "@/app/(main)/dashboard/_components/page-chrome";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addToWatchlist, type SearchItem, type SearchResponse, searchCoins } from "@/lib/tailbrief";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

const tinyUsd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumSignificantDigits: 4,
});

const compactUsd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});

function price(value: number | null): string {
  if (value === null) return "—";
  if (value !== 0 && Math.abs(value) < 0.01) return tinyUsd.format(value);
  return Math.abs(value) >= 1_000_000 ? compactUsd.format(value) : usd.format(value);
}

function pct(value: number | null): string {
  if (value === null) return "—";
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function CoinRow({ item, compact }: { readonly item: SearchItem; readonly compact?: boolean }) {
  const [state, setState] = useState<"idle" | "saving" | "watching" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  const watch = async () => {
    setState("saving");
    setError(null);
    try {
      await addToWatchlist(item.symbol);
      setState("watching");
    } catch (err) {
      setState("error");
      setError(err instanceof Error ? err.message : "Could not add token");
    }
  };

  return (
    <li className="flex min-w-0 items-center gap-3 rounded-xl bg-card p-3 ring-1 ring-border/70">
      {item.image ? (
        // CoinGecko returns the canonical token logo; it is remote, so a plain img keeps config simple.
        // biome-ignore lint/performance/noImgElement: remote CoinGecko icon.
        <img src={item.image} alt="" className="size-9 shrink-0 rounded-full bg-muted object-cover" />
      ) : (
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-foreground/[0.06] font-semibold text-[11px]">
          {item.symbol.slice(0, 2)}
        </span>
      )}

      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-[13.5px]">
          {item.name} <span className="font-normal text-muted-foreground">{item.symbol}</span>
        </p>
        <p className="truncate text-[12px] text-muted-foreground">
          {item.marketCapRank ? `Rank #${item.marketCapRank}` : "Unranked"} · {item.match} match
          {compact ? null : ` · ${item.id}`}
        </p>
      </div>

      <div className="hidden text-right sm:block">
        <p className="font-medium text-[13.5px] tabular-nums">{price(item.priceUsd)}</p>
        <p
          className={cn(
            "text-[12px] tabular-nums",
            item.change24hPct === null
              ? "text-muted-foreground"
              : item.change24hPct >= 0
                ? "text-tone-green-fg"
                : "text-destructive",
          )}
        >
          {pct(item.change24hPct)}
        </p>
      </div>

      <div className="flex shrink-0 flex-col items-end gap-1">
        <Button
          type="button"
          variant={state === "watching" ? "secondary" : "outline"}
          size="sm"
          onClick={watch}
          disabled={state === "saving" || state === "watching"}
          className={focusRing}
        >
          {state === "saving" ? "Adding…" : state === "watching" ? "Watching" : "Watch"}
        </Button>
        {error ? <span className="max-w-32 truncate text-[11px] text-destructive">{error}</span> : null}
      </div>
    </li>
  );
}

export function SearchPanel({
  compact = false,
  initialQuery = "",
}: {
  readonly compact?: boolean;
  readonly initialQuery?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const needle = query.trim();
    if (needle.length < 2) {
      setResult(null);
      setError(null);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    const timer = window.setTimeout(() => {
      searchCoins(needle)
        .then((next) => {
          if (active) setResult(next);
        })
        .catch((err: unknown) => {
          if (active) setError(err instanceof Error ? err.message : "Search failed");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 280);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  const items = result?.items.slice(0, compact ? 4 : 12) ?? [];

  return (
    <section aria-label="Coin search" className="min-w-0">
      <div className="relative">
        <Search
          className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          placeholder="Search a Solana ticker or coin — BONK, JUP, USDC…"
          aria-label="Search CoinGecko"
          className="h-11 ps-9 text-[14px]"
          autoComplete="off"
        />
        <span className="pointer-events-none absolute end-3 top-1/2 hidden -translate-y-1/2 items-center gap-1 text-[11px] text-muted-foreground sm:flex">
          <Sparkle className="size-3" aria-hidden="true" />
          CoinGecko
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className={tag}>Data by CoinGecko API</span>
        {result ? <span className={tag}>{result.count} results</span> : null}
        {result?.bestMatch ? <Badge variant="secondary">Best: {result.bestMatch.symbol}</Badge> : null}
        {loading ? <span className="text-[12px] text-muted-foreground">Searching…</span> : null}
      </div>

      {error ? <div className="mt-4 rounded-xl bg-destructive/10 p-3 text-[13px] text-destructive">{error}</div> : null}

      {!loading && !error && result && items.length === 0 ? (
        <EmptyState title="No coins found" description="Try a ticker such as BONK, JUP, or USDC." />
      ) : null}

      {items.length ? (
        <ul className="mt-4 flex flex-col gap-2">
          {items.map((item) => (
            <CoinRow key={item.id} item={item} compact={compact} />
          ))}
        </ul>
      ) : null}

      {result ? (
        <p className="mt-3 text-[11.5px] leading-5 text-muted-foreground">
          Prices and ranks from{" "}
          <a
            href="https://www.coingecko.com/"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2 hover:text-foreground"
          >
            CoinGecko
          </a>
          . Every row keeps its source endpoint in the API response.
        </p>
      ) : null}
    </section>
  );
}
