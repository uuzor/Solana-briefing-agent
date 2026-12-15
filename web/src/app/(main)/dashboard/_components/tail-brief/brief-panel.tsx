"use client";

import { useEffect, useMemo, useState } from "react";

import { Sparkle } from "@keyline-icons/react";
import { cn } from "cn";

import { EmptyState, primaryButton } from "@/app/(main)/dashboard/_components/page-chrome";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { type Brief, type Citation, createBrief, latestBrief, type Metric, narrateBrief } from "@/lib/tailbrief";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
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

function formatMetric(metric: Metric): string {
  const value = metric.value;
  if (value === null) return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string") return value;
  switch (metric.unit) {
    case "usd":
      if (value !== 0 && Math.abs(value) < 0.01) return tinyUsd.format(value);
      return Math.abs(value) >= 1_000_000 ? compactUsd.format(value) : usd.format(value);
    case "pct":
      return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
    case "bps":
      return `${value.toFixed(0)} bps`;
    case "score":
      return `${value.toFixed(0)}/100`;
    case "count":
      return value.toLocaleString("en-US");
    default:
      return Number.isInteger(value) ? value.toLocaleString("en-US") : value.toFixed(2);
  }
}

function sourceOf(citation: Citation | undefined): string {
  if (!citation) return "Citation missing";
  return citation.sourceUrl ?? citation.endpoint;
}

function MetricChip({ metric, citation }: { readonly metric: Metric; readonly citation?: Citation }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-md bg-foreground/[0.045] px-2 py-1 text-[12px]">
      <span className="text-muted-foreground">{metric.label}</span>
      <span className="font-medium tabular-nums">{formatMetric(metric)}</span>
      {citation?.sourceUrl ? (
        <a
          href={citation.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="text-muted-foreground underline decoration-dotted underline-offset-2 hover:text-foreground"
          title={sourceOf(citation)}
        >
          source
        </a>
      ) : (
        <span className="text-muted-foreground" title={sourceOf(citation)}>
          cited
        </span>
      )}
    </span>
  );
}

export function BriefPanel() {
  const [brief, setBrief] = useState<Brief | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [narrating, setNarrating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    latestBrief()
      .then((next) => {
        if (active) setBrief(next);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load brief");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const create = async () => {
    setCreating(true);
    setError(null);
    try {
      setBrief(await createBrief());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create brief");
    } finally {
      setCreating(false);
    }
  };

  const narrate = async () => {
    if (!brief) return;
    setNarrating(true);
    setError(null);
    try {
      setBrief(await narrateBrief(brief.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not narrate brief");
    } finally {
      setNarrating(false);
    }
  };

  const metrics = useMemo(() => new Map((brief?.metrics ?? []).map((metric) => [metric.id, metric])), [brief]);
  const citations = useMemo(
    () => new Map((brief?.citations ?? []).map((citation) => [citation.id, citation])),
    [brief],
  );
  const narrative = useMemo(
    () => new Map((brief?.narrative?.items ?? []).map((item) => [item.metricId, item.why])),
    [brief],
  );

  if (loading) {
    return (
      <div className="mt-6 flex flex-col gap-2" role="status" aria-label="Loading brief">
        <div className="h-24 animate-pulse rounded-xl bg-foreground/[0.04]" />
        <div className="h-40 animate-pulse rounded-xl bg-foreground/[0.04]" />
      </div>
    );
  }

  if (error && !brief) {
    return (
      <div className="mt-6 rounded-xl bg-destructive/10 p-3 text-[13px] text-destructive">
        {error}{" "}
        <button type="button" onClick={() => void create()} className="underline underline-offset-2">
          Try again
        </button>
      </div>
    );
  }

  if (!brief) {
    return (
      <div className="mt-6">
        <EmptyState
          title="No brief yet"
          description="Tail Brief reads your watchlist and wallet, then writes a cited on-demand brief. Add a token first, then create one."
          action={
            <Button type="button" className={primaryButton} onClick={() => void create()} disabled={creating}>
              <Sparkle className="size-4" aria-hidden="true" />
              {creating ? "Collecting citations…" : "Create my first brief"}
            </Button>
          }
        />
        {error ? <p className="text-center text-[12px] text-destructive">{error}</p> : null}
      </div>
    );
  }

  const sections = brief.sections.filter((section) => section.items.length > 0);

  return (
    <div className="mt-6 min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={brief.status === "ready" ? "secondary" : "outline"}>{brief.status}</Badge>
          <span className="text-[12px] text-muted-foreground">
            {brief.kind} · {new Date(brief.generatedAt).toLocaleString()}
          </span>
          <span className="text-[12px] text-muted-foreground">{brief.citations.length} citations</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void narrate()}
            disabled={narrating || creating}
          >
            <Sparkle className="size-3.5" aria-hidden="true" />
            {narrating ? "Writing…" : brief.narrative ? "Re-narrate" : "Narrate with AI"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void create()}
            disabled={creating || narrating}
          >
            <Sparkle className="size-3.5" aria-hidden="true" />
            {creating ? "Collecting…" : "New brief"}
          </Button>
        </div>
      </div>

      {brief.narrative?.summary || brief.summary ? (
        <p className="mt-4 max-w-3xl text-[15px] leading-7 text-foreground/85">
          {brief.narrative?.summary ?? brief.summary}
        </p>
      ) : null}

      {error ? <p className="mt-2 text-[12px] text-destructive">{error}</p> : null}

      <div className="mt-6 grid gap-3 xl:grid-cols-2">
        {sections.map((section) => (
          <section key={section.type} className="min-w-0 rounded-xl bg-card p-4 ring-1 ring-border/70">
            <div className="flex items-center gap-2">
              <h2 className="font-medium text-[14px]">{section.title}</h2>
              <span className="grid h-5 min-w-5 place-items-center rounded-md bg-foreground/[0.06] px-1 text-[11.5px] text-muted-foreground">
                {section.items.length}
              </span>
            </div>
            <ul className="mt-3 flex flex-col gap-3">
              {section.items.map((item) => {
                const itemMetrics = item.metricIds.map((id) => metrics.get(id)).filter((m): m is Metric => Boolean(m));
                return (
                  <li key={item.id} className="border-border/60 border-b pb-3 last:border-0 last:pb-0">
                    <p className="text-[13.5px] font-medium">
                      {item.symbol && !item.title.toLowerCase().startsWith(item.symbol.toLowerCase()) ? (
                        <span className="me-1.5 text-muted-foreground">{item.symbol}</span>
                      ) : null}
                      {item.title}
                    </p>
                    {(() => {
                      const why = item.metricIds.map((id) => narrative.get(id)).find(Boolean) ?? item.why;
                      return why ? <p className="mt-0.5 text-[12.5px] text-muted-foreground">{why}</p> : null;
                    })()}
                    {itemMetrics.length ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {itemMetrics.map((metric) => (
                          <MetricChip key={metric.id} metric={metric} citation={citations.get(metric.citationId)} />
                        ))}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <p className="mt-4 text-[11.5px] leading-5 text-muted-foreground">
        {brief.attribution}. Every number above is linked to a citation in the brief payload; labels and rankings are
        Tail Brief&apos;s own.
      </p>
    </div>
  );
}
