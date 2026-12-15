import Link from "next/link";
import { notFound } from "next/navigation";

import { Artifact } from "@/app/(main)/dashboard/chat/_components/artifacts";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "https://tail-brief-api.vercel.app";

type SharePayload = {
  analysis?: { name: string; kind: string; createdAt: string };
  strategy?: { name: string; createdAt: string };
  result?: unknown;
};

const KIND: Record<string, string> = {
  window_compare: "window_comparison",
  cross: "cross_window",
  strategy: "strategy",
};

export const dynamic = "force-dynamic";

export default async function SharePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const response = await fetch(`${API_URL}/analytics/share/${encodeURIComponent(slug)}`, { cache: "no-store" });
  if (!response.ok) notFound();
  const payload = (await response.json()) as SharePayload;
  const title = payload.analysis?.name ?? payload.strategy?.name ?? "Shared analysis";
  const kind = payload.analysis ? KIND[payload.analysis.kind] : "strategy";

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3 border-border/70 border-b pb-4">
        <div>
          <Link href="/dashboard/chat" className="font-medium text-[12px] text-muted-foreground hover:text-foreground">
            CoinDayTime
          </Link>
          <h1 className="mt-1 font-semibold text-[22px] tracking-tight">{title}</h1>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            Public, read-only result · Data by CoinGecko API
          </p>
        </div>
        <Link
          href="/dashboard/chat"
          className="rounded-[8px] bg-foreground px-3 py-2 font-medium text-[12.5px] text-background"
        >
          Ask your own question
        </Link>
      </header>
      <div className="mt-6">
        {payload.result ? (
          <Artifact output={{ kind, result: payload.result }} />
        ) : (
          <div className="rounded-xl bg-card p-5 text-[13px] text-muted-foreground ring-1 ring-border/70">
            This saved item has no cached result yet. Run it again from the CoinDayTime chat to populate the card.
          </div>
        )}
      </div>
    </main>
  );
}
