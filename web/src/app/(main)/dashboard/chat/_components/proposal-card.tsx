"use client";

import { useState } from "react";

import { Check, X } from "@keyline-icons/react";

import { primaryButton, tag } from "@/app/(main)/dashboard/_components/page-chrome";
import { approveProposal, type Proposal } from "@/lib/agent";
import { ensureUser } from "@/lib/tailbrief";

const LABEL: Record<Proposal["kind"], string> = {
  create_alert: "Create alert",
  create_brief: "Create brief",
  add_to_watchlist: "Add to watchlist",
};

function payloadPreview(proposal: Proposal): string {
  return JSON.stringify(proposal.payload, null, 2);
}

export function ProposalCard({ proposal }: { readonly proposal: Proposal }) {
  const [state, setState] = useState<"idle" | "approving" | "approved" | "dismissed" | "error">("idle");
  const [result, setResult] = useState<{ label: string; href?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const expired = Date.parse(proposal.expiresAt) <= Date.now();

  const approve = async () => {
    setState("approving");
    setError(null);
    try {
      const key = await ensureUser();
      const created = await approveProposal(proposal, key);
      setResult(created);
      setState("approved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approval failed");
      setState("error");
    }
  };

  if (state === "dismissed") {
    return (
      <div className="rounded-xl bg-card p-3 text-[12.5px] text-muted-foreground ring-1 ring-border/70">
        Proposal dismissed. Nothing was created.
      </div>
    );
  }

  return (
    <section className="rounded-xl bg-card p-4 ring-1 ring-border/70">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={tag}>Proposal</span>
          <span className="font-medium text-[12.5px]">{LABEL[proposal.kind]}</span>
        </div>
        <span className="text-[11.5px] text-muted-foreground">
          {expired ? "Expired" : `Expires ${new Date(proposal.expiresAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}`}
        </span>
      </div>
      <h3 className="mt-2 font-semibold text-[15px] tracking-tight">{proposal.title}</h3>
      <p className="mt-1 text-[13px] text-foreground/70 leading-5">{proposal.rationale}</p>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground">
        <span className={tag}>evidence</span>
        <span className="font-mono">{proposal.evidence.resultId.slice(0, 12)}…</span>
        <span className={tag}>{proposal.evidence.citationIds.length} citations</span>
      </div>

      <details className="mt-3">
        <summary className="cursor-pointer text-[12px] text-muted-foreground hover:text-foreground">
          Exact request body
        </summary>
        <pre className="mt-2 max-h-48 overflow-auto rounded-lg bg-foreground/[0.035] p-3 text-[11.5px] leading-5">
          {payloadPreview(proposal)}
        </pre>
      </details>

      {state === "approved" && result ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px]">
          <span className="inline-flex items-center gap-1 text-tone-green-fg">
            <Check className="size-3.5" /> {result.label}
          </span>
          {result.href ? (
            <a href={result.href} className="font-medium underline underline-offset-4">
              Open
            </a>
          ) : null}
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={primaryButton}
            disabled={expired || state === "approving"}
            onClick={() => void approve()}
          >
            <Check className="size-3.5" />
            {state === "approving" ? "Approving…" : "Approve"}
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12.5px] text-muted-foreground hover:text-foreground"
            disabled={state === "approving"}
            onClick={() => setState("dismissed")}
          >
            <X className="size-3.5" /> Dismiss
          </button>
        </div>
      )}

      {error ? <p className="mt-2 text-[12px] text-tone-red-fg">{error}</p> : null}
      <p className="mt-3 text-[11px] text-muted-foreground">
        Nothing changes until you approve. Approval replays the same endpoint the form uses.
      </p>
    </section>
  );
}
