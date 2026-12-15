"use client";

import { Artifact } from "@/app/(main)/dashboard/chat/_components/artifacts";
import { ProposalCard } from "@/app/(main)/dashboard/chat/_components/proposal-card";
import { tag } from "@/app/(main)/dashboard/_components/page-chrome";
import type { AgentUI } from "@/lib/agent";

export function AgentUIRenderer({ ui }: { readonly ui: AgentUI }) {
  return (
    <div className="space-y-3">
      {ui.nodes.map((node, index) => {
        if (node.type === "artifact") {
          return (
            <Artifact
              key={`${node.resultId}-${index}`}
              output={{
                kind: node.kind,
                result: node.result,
                brief: node.kind === "brief" ? (node.result as never) : undefined,
              }}
            />
          );
        }
        if (node.type === "proposal") {
          return <ProposalCard key={`${node.proposal.id}-${index}`} proposal={node.proposal} />;
        }
        if (node.type === "text") {
          return (
            <p key={index} className="max-w-3xl whitespace-pre-wrap text-[13.5px] leading-6">
              {node.text}
            </p>
          );
        }
        return (
          <div key={index} className="flex flex-wrap items-center gap-1.5">
            <span className={tag}>run trace</span>
            {node.tools.map((tool) => (
              <span key={tool} className={tag}>
                {tool}
              </span>
            ))}
            <span className={tag}>{node.cached} cached</span>
          </div>
        );
      })}
    </div>
  );
}
