import type { Brief } from "./tailbrief";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "https://tail-brief-api.vercel.app";

export type AlertProposalPayload = {
  network: string;
  address: string;
  type: string;
  threshold?: number;
  symbol?: string;
  name?: string;
  addToWatchlist?: boolean;
};

export type BriefProposalPayload = {
  walletId?: string;
  kind?: string;
  asOf?: string;
  narrate?: boolean;
};

export type WatchlistProposalPayload = {
  network: string;
  address?: string;
  coinId?: string;
  symbol?: string;
  name?: string;
  note?: string;
};

export type Proposal = {
  id: string;
  kind: "create_alert" | "create_brief" | "add_to_watchlist";
  title: string;
  rationale: string;
  evidence: { resultId: string; citationIds: string[] };
  payload: AlertProposalPayload | BriefProposalPayload | WatchlistProposalPayload;
  expiresAt: string;
};

type ApiError = { error?: { message?: string } };

async function request<T>(path: string, init: RequestInit, apiKey: string): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("accept", "application/json");
  if (init.body) headers.set("content-type", "application/json");
  headers.set("x-api-key", apiKey);
  const response = await fetch(`${API_URL}${path}`, { ...init, headers, cache: "no-store" });
  const text = await response.text();
  const body = text ? (JSON.parse(text) as unknown) : null;
  if (!response.ok) {
    const error = (body as ApiError | null)?.error;
    throw new Error(error?.message ?? `Request failed (${response.status})`);
  }
  return body as T;
}

export async function approveProposal(
  proposal: Proposal,
  apiKey: string,
): Promise<{ label: string; href?: string }> {
  if (proposal.kind === "create_alert") {
    const alert = await request<{ id: string; symbol?: string }>(
      "/alerts",
      { method: "POST", body: JSON.stringify(proposal.payload) },
      apiKey,
    );
    return { label: `Alert created${alert.symbol ? ` for ${alert.symbol}` : ""}`, href: "/dashboard/alerts" };
  }
  if (proposal.kind === "add_to_watchlist") {
    const created = await request<{ item: { id: string; symbol?: string } }>(
      "/watchlist",
      { method: "POST", body: JSON.stringify(proposal.payload) },
      apiKey,
    );
    return {
      label: `${created.item.symbol ?? "Token"} added to watchlist`,
      href: "/dashboard/watchlist",
    };
  }
  const brief = await request<Brief>("/briefs", { method: "POST", body: JSON.stringify(proposal.payload) }, apiKey);
  try {
    await fetch(`/api/briefs/${brief.id}/narrate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ apiKey }),
    });
  } catch {
    // The cited brief is already useful without the optional narrative layer.
  }
  return { label: "Brief created", href: `/dashboard/briefs` };
}

export type AgentStep = {
  at: string;
  type: "tool" | "decision" | "error";
  name: string;
  ok: boolean;
  resultId?: string;
  summary?: string;
};

export type AgentUINode =
  | { type: "artifact"; kind: "window_comparison" | "cross_window" | "strategy" | "brief"; resultId: string; result: unknown }
  | { type: "proposal"; proposal: Proposal }
  | { type: "text"; text: string }
  | { type: "trace"; tools: string[]; cached: number };

export type AgentUI = { version: "coindaytime.ui.v1"; nodes: AgentUINode[] };

export type AgentRun = {
  id: string;
  prompt: string;
  status: "running" | "succeeded" | "failed";
  prose: string;
  ui: AgentUI;
  proposals: Proposal[];
  steps: AgentStep[];
  toolCalls: number;
  cached: number;
  error: string | null;
  createdAt: string;
  updatedAt: string;
};

export async function listAgentRuns(apiKey: string): Promise<{ items: AgentRun[] }> {
  return request<{ items: AgentRun[] }>("/agent/runs?limit=20", {}, apiKey);
}

export async function getAgentRun(id: string, apiKey: string): Promise<AgentRun> {
  return request<AgentRun>(`/agent/runs/${encodeURIComponent(id)}`, {}, apiKey);
}
