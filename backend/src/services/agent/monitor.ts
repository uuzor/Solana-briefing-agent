import crypto from 'node:crypto';
import { AgentRunSchema, AgentUISchema, ProposalSchema, type AgentRun } from '@tail-brief/shared';
import type { AppContext } from '../../context';
import type { Alert, Snapshot } from '../../store/types';

export async function recordMonitorRun(
  ctx: AppContext,
  alert: Alert,
  snapshot: Snapshot,
  message: { title?: string; body?: string },
): Promise<AgentRun> {
  const now = new Date().toISOString();
  const evidenceId = `alert:${alert.id}`;
  const proposal = ProposalSchema.parse({
    id: crypto.randomUUID(),
    kind: 'create_brief',
    title: `Refresh the cited brief for ${alert.symbol ?? 'this token'}`,
    rationale: (message.body ?? 'An alert condition crossed.').slice(0, 280),
    evidence: { resultId: evidenceId, citationIds: [evidenceId] },
    payload: { kind: 'on_demand', narrate: false },
    expiresAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
  });
  const prose = `${message.title ?? 'Alert triggered'}. I prepared a cited brief proposal so you can review what changed.`;
  const run: AgentRun = AgentRunSchema.parse({
    id: crypto.randomUUID(),
    userId: alert.userId,
    prompt: `Monitor ${alert.symbol ?? alert.address}: ${alert.type}`,
    status: 'succeeded',
    prose,
    ui: AgentUISchema.parse({
      version: 'coindaytime.ui.v1',
      nodes: [
        { type: 'text', text: prose },
        { type: 'proposal', proposal },
        {
          type: 'trace',
          tools: ['evaluate_alert'],
          cached: 0,
        },
      ],
    }),
    proposals: [proposal],
    steps: [
      {
        at: now,
        type: 'decision',
        name: 'evaluate_alert',
        ok: true,
        resultId: evidenceId,
        summary: `price ${snapshot.priceUsd}, liquidity ${snapshot.liquidityUsd}`,
      },
    ],
    citations: [],
    toolCalls: 1,
    cached: 0,
    inputTokens: null,
    outputTokens: null,
    costUsd: 0,
    error: null,
    createdAt: now,
    updatedAt: now,
  });
  await ctx.analytics.saveAgentRun(run);
  return run;
}
