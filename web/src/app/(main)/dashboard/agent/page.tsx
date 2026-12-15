"use client";

import { useEffect, useState } from "react";

import { Sparkle } from "@keyline-icons/react";

import { EmptyState, PAGE, PageTitle, primaryButton, tag } from "@/app/(main)/dashboard/_components/page-chrome";
import ShinyText from "@/components/ShinyText";
import { listAgentRuns, type AgentRun } from "@/lib/agent";
import { ensureUser } from "@/lib/tailbrief";

import { AgentUIRenderer } from "./_components/agent-ui";

function fmt(value: string): string {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function Page() {
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    ensureUser()
      .then((key) => listAgentRuns(key))
      .then((data) => {
        if (!active) return;
        setRuns(data.items);
        setSelected(data.items[0]?.id ?? null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load runs");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const run = runs.find((item) => item.id === selected) ?? null;

  return (
    <div className={PAGE}>
      <PageTitle
        title="Agent runs"
        description="Autonomous runs from the API and the alert monitor: the prompt, tools, citations, and proposals. Chat runs render inline in the conversation."
        actions={
          <a href="/dashboard/chat" className={primaryButton}>
            <Sparkle className="size-4" aria-hidden="true" />
            Start in chat
          </a>
        }
      />

      {loading ? (
        <div className="mt-6 rounded-xl bg-card p-5 ring-1 ring-border/70">
          <ShinyText text="Loading runs…" speed={2} className="text-[12.5px]" />
        </div>
      ) : null}
      {error ? <p className="mt-4 text-[12.5px] text-tone-red-fg">{error}</p> : null}

      {!loading && runs.length === 0 ? (
        <div className="mt-6 rounded-xl bg-card ring-1 ring-border/70">
          <EmptyState
            title="No runs yet"
            description="Ask a time question in chat. The run is recorded here with its tool trace, citations, and proposals."
            action={
              <a href="/dashboard/chat" className={primaryButton}>
                Open chat
              </a>
            }
          />
        </div>
      ) : null}

      {runs.length > 0 ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="space-y-1.5">
            {runs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelected(item.id)}
                className={`w-full rounded-lg px-3 py-2.5 text-left transition-colors ${
                  item.id === selected ? "bg-foreground text-background" : "bg-card ring-1 ring-border/70 hover:bg-muted"
                }`}
              >
                <span className="line-clamp-2 font-medium text-[12.5px]">{item.prompt}</span>
                <span
                  className={`mt-1 flex flex-wrap items-center gap-1 text-[11px] ${item.id === selected ? "text-background/70" : "text-muted-foreground"}`}
                >
                  <span>{fmt(item.createdAt)}</span>
                  <span>· {item.toolCalls} tools</span>
                  {item.proposals.length > 0 ? <span>· {item.proposals.length} proposals</span> : null}
                </span>
              </button>
            ))}
          </aside>

          {run ? (
            <article className="min-w-0 rounded-xl bg-card p-4 ring-1 ring-border/70">
              <header className="flex flex-wrap items-start justify-between gap-2 border-border/70 border-b pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={tag}>{run.status}</span>
                    <span className={tag}>{run.toolCalls} tools</span>
                    <span className={tag}>{run.cached} cached</span>
                  </div>
                  <h2 className="mt-2 font-semibold text-[15px]">{run.prompt}</h2>
                </div>
                <span className="text-[11.5px] text-muted-foreground">{fmt(run.createdAt)}</span>
              </header>

              <div className="mt-4">
                <AgentUIRenderer ui={run.ui} />
              </div>

              <details className="mt-4">
                <summary className="cursor-pointer text-[12px] text-muted-foreground hover:text-foreground">
                  Tool trace ({run.steps.length})
                </summary>
                <ul className="mt-2 space-y-1.5">
                  {run.steps.map((step, index) => (
                    <li key={`${step.name}-${index}`} className="rounded-lg bg-foreground/[0.035] px-3 py-2 text-[12px]">
                      <span className="font-medium">{step.name}</span>{" "}
                      <span className="text-muted-foreground">
                        {step.ok ? (step.summary ?? "ok") : "failed"} · {fmt(step.at)}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>

              {run.error ? <p className="mt-3 text-[12.5px] text-tone-red-fg">{run.error}</p> : null}
            </article>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
