import { NextResponse } from "next/server";

import { z } from "zod";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "https://tail-brief-api.vercel.app";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODEL = process.env.OPENROUTER_MODEL ?? "meta/muse-ember-1.1:free";

const NarrativeSchema = z.object({
  summary: z
    .string()
    .min(1)
    .max(240)
    .regex(/^[^\d]*$/),
  items: z
    .array(
      z.object({
        metricId: z.string().min(1).max(64),
        why: z
          .string()
          .min(1)
          .max(120)
          .regex(/^[^\d]*$/),
      }),
    )
    .min(1)
    .max(8),
});

type Metric = { id: string; label: string; value: unknown; unit?: string };
type Item = { id: string; title: string; symbol?: string; metricIds: string[] };
type Section = { title: string; items: Item[] };
type Brief = {
  id: string;
  summary: string;
  metrics: Metric[];
  sections: Section[];
  narrative?: { summary: string; items: { metricId: string; why: string }[] };
};

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status });
}

function promptFor(brief: Brief): string {
  const metrics = new Map(brief.metrics.map((metric) => [metric.id, metric]));
  const items = brief.sections.flatMap((section) =>
    section.items.map((item) => ({
      id: item.id,
      section: section.title,
      title: item.title,
      symbol: item.symbol,
      metrics: item.metricIds
        .map((id) => metrics.get(id))
        .filter((metric): metric is Metric => Boolean(metric))
        .map((metric) => ({ id: metric.id, label: metric.label, value: metric.value, unit: metric.unit })),
    })),
  );
  return [
    "You are the narrative layer of Tail Brief, a cited crypto briefing for a Solana wallet.",
    'Return JSON only: {"summary":"...","items":[{"metricId":"...","why":"..."}]}.',
    "Rules:",
    "- summary <= 240 chars, no digits anywhere.",
    "- up to 8 items; each why <= 120 chars, no digits anywhere.",
    "- metricId must be one of the ids in the brief.",
    "- Do not invent facts. Explain what the cited metric means for the wallet or the long-tail market.",
    "- Mention safety flags and long-tail/RWA moves when present.",
    "- Plain English, no hype, no financial advice.",
    "",
    JSON.stringify({ existingSummary: brief.summary, items }, null, 2),
  ].join("\n");
}

function parseJson(text: string): unknown {
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Model did not return JSON");
  return JSON.parse(trimmed.slice(start, end + 1));
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const key = process.env.OPENROUTER_API_KEY ?? process.env.OPENROUTER;
  if (!key) return json({ error: "OPENROUTER_API_KEY is not configured" }, 503);

  const body = (await request.json().catch(() => null)) as { apiKey?: string } | null;
  const apiKey = body?.apiKey;
  if (!apiKey) return json({ error: "apiKey is required" }, 401);

  const { id } = await context.params;
  const headers = { authorization: `Bearer ${apiKey}`, accept: "application/json" };

  const briefResponse = await fetch(`${API_URL}/briefs/${id}`, { headers, cache: "no-store" });
  if (!briefResponse.ok) {
    const text = await briefResponse.text();
    return json({ error: text || "Could not load brief" }, briefResponse.status);
  }
  const brief = (await briefResponse.json()) as Brief;
  const metricIds = new Set(brief.metrics.map((metric) => metric.id));
  if (metricIds.size === 0) return json({ error: "Brief has no metrics to narrate" }, 422);

  const started = Date.now();
  const aiResponse = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
      "HTTP-Referer": process.env.OPENROUTER_SITE_URL ?? "https://tail-brief-web.vercel.app",
      "X-Title": process.env.OPENROUTER_APP_NAME ?? "Tail Brief",
    },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.2,
      max_tokens: 1600,
      reasoning: { effort: "low" },
      messages: [
        { role: "system", content: "You write short, careful connective prose for a cited market brief." },
        { role: "user", content: promptFor(brief) },
      ],
    }),
    cache: "no-store",
  });

  if (!aiResponse.ok) {
    return json({ error: `OpenRouter ${aiResponse.status}: ${(await aiResponse.text()).slice(0, 300)}` }, 502);
  }

  const completion = (await aiResponse.json()) as {
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const text = completion.choices?.[0]?.message?.content ?? "";
  let parsed: unknown;
  try {
    parsed = parseJson(text);
  } catch {
    return json({ error: `Model returned invalid JSON: ${text.slice(0, 500)}` }, 422);
  }

  const result = NarrativeSchema.safeParse(parsed);
  if (!result.success) return json({ error: result.error.issues[0]?.message ?? "Narrative failed validation" }, 422);
  const unknown = result.data.items.find((item) => !metricIds.has(item.metricId));
  if (unknown) return json({ error: `Unknown metricId: ${unknown.metricId}` }, 422);

  const patch = await fetch(`${API_URL}/briefs/${id}/narrative`, {
    method: "PATCH",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({
      ...result.data,
      provider: "openrouter",
      model: MODEL,
      promptVersion: "narrative-v1",
      status: "succeeded",
      usage: {
        inputTokens: completion.usage?.prompt_tokens,
        outputTokens: completion.usage?.completion_tokens,
        latencyMs: Date.now() - started,
      },
    }),
    cache: "no-store",
  });
  const patchText = await patch.text();
  if (!patch.ok) return json({ error: patchText || "Could not persist narrative" }, patch.status);
  return json(JSON.parse(patchText) as unknown);
}
