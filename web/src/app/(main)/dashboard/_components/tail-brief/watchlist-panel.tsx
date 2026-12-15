"use client";

import { useCallback, useEffect, useState } from "react";

import { X } from "@keyline-icons/react";

import { EmptyState } from "@/app/(main)/dashboard/_components/page-chrome";
import { Button } from "@/components/ui/button";
import { listWatchlist, removeFromWatchlist, type WatchlistItem } from "@/lib/tailbrief";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumSignificantDigits: 5,
});

const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;

export function WatchlistPanel() {
  const [items, setItems] = useState<WatchlistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await listWatchlist();
      setItems(next.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load watchlist");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const remove = async (id: string) => {
    setRemoving(id);
    setError(null);
    try {
      await removeFromWatchlist(id);
      setItems((current) => current.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove token");
    } finally {
      setRemoving(null);
    }
  };

  if (loading) {
    return (
      <div className="mt-5 flex flex-col gap-2" role="status" aria-label="Loading watchlist">
        {[0, 1, 2].map((n) => (
          <div key={n} className="h-16 animate-pulse rounded-xl bg-foreground/[0.04]" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="mt-5 rounded-xl bg-destructive/10 p-3 text-[13px] text-destructive">
        {error}{" "}
        <button type="button" onClick={() => void load()} className="underline underline-offset-2">
          Retry
        </button>
      </div>
    );
  }

  if (!items.length) {
    return (
      <EmptyState
        title="Your watchlist is empty"
        description="Search a ticker below, then tap Watch. Tail Brief will use it to build your cited daily brief."
      />
    );
  }

  return (
    <div className="mt-5 min-w-0">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12.5px] text-muted-foreground">
          {items.length} token{items.length === 1 ? "" : "s"} · prices from CoinGecko
        </p>
        <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
          Refresh
        </Button>
      </div>

      <ul className="mt-3 flex flex-col gap-2">
        {items.map((item) => (
          <li key={item.id} className="flex min-w-0 items-center gap-3 rounded-xl bg-card p-3 ring-1 ring-border/70">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-foreground/[0.06] font-semibold text-[11px]">
              {(item.symbol ?? "?").slice(0, 3).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-[13.5px]">
                {item.name ?? "Unknown token"}{" "}
                <span className="font-normal text-muted-foreground">{(item.symbol ?? "").toUpperCase()}</span>
              </p>
              <p className="truncate font-mono text-[11.5px] text-muted-foreground">
                {short(item.address)} · {item.network}
                {item.alerts ? ` · ${item.alerts} alert${item.alerts === 1 ? "" : "s"}` : ""}
              </p>
            </div>
            <div className="hidden text-right sm:block">
              <p className="font-medium text-[13.5px] tabular-nums">
                {typeof item.priceUsd === "number" ? usd.format(item.priceUsd) : "—"}
              </p>
              <p className="text-[11.5px] text-muted-foreground">live price</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove ${item.symbol ?? item.address}`}
              disabled={removing === item.id}
              onClick={() => void remove(item.id)}
            >
              <X aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>

      <p className="mt-3 text-[11.5px] text-muted-foreground">
        <a
          href="https://www.coingecko.com/"
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-2 hover:text-foreground"
        >
          Data by CoinGecko API
        </a>
        . Addresses are Solana mints; each price is fetched by address.
      </p>
    </div>
  );
}
