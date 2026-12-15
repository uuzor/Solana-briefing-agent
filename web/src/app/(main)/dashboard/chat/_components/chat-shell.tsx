"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { useChat } from "@ai-sdk/react";
import { ArrowUp, Sparkle } from "@keyline-icons/react";
import { DefaultChatTransport } from "ai";

import { primaryButton, tag } from "@/app/(main)/dashboard/_components/page-chrome";
import AnimatedContent from "@/components/AnimatedContent";
import AnimatedList, { AnimatedItem } from "@/components/AnimatedList";
import BlurText from "@/components/BlurText";
import ShinyText from "@/components/ShinyText";
import { ensureUser } from "@/lib/tailbrief";

import { Artifact, type ArtifactOutput } from "./artifacts";

type ToolPart = {
  type: string;
  state?: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
};

const EXAMPLES = [
  "Compare JUP 04:00–09:00 vs 18:00–21:00 over the last 90 days",
  "3x long 1h every 16:00 on JUP when 16:00 price < 09:00 price with $1000",
  "When BONK is down 2% in 04:00–09:00, what does 18:00–21:00 do?",
  "Show my latest cited brief",
];

function toolPart(part: unknown): ToolPart | null {
  if (!part || typeof part !== "object") return null;
  const candidate = part as ToolPart;
  return typeof candidate.type === "string" && candidate.type.startsWith("tool-") ? candidate : null;
}

function toolName(part: ToolPart): string {
  return part.type.slice(5);
}

function ToolTrace({ parts }: { readonly parts: ToolPart[] }) {
  if (parts.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {parts.map((part, index) => {
        const output = part.output as { result?: { cache?: { state?: string } } } | undefined;
        const cache = output?.result?.cache?.state;
        return (
          <span key={`${part.type}-${index}`} className={tag}>
            {toolName(part)}
            {cache ? ` · ${cache}` : part.state === "output-available" ? " · done" : " · running"}
          </span>
        );
      })}
    </div>
  );
}

export function ChatShell() {
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [setupError, setSetupError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    ensureUser()
      .then((key) => {
        if (active) setApiKey(key);
      })
      .catch((err: unknown) => {
        if (active) setSetupError(err instanceof Error ? err.message : "Could not create demo user");
      });
    return () => {
      active = false;
    };
  }, []);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        headers: () => ({ "x-api-key": apiKey ?? "" }),
      }),
    [apiKey],
  );

  const { messages, sendMessage, status, error } = useChat({ transport });
  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, []);

  const send = async (text: string) => {
    const value = text.trim();
    if (!value || busy || !apiKey) return;
    setInput("");
    await sendMessage({ text: value });
  };

  return (
    <div className="flex min-h-[calc(100dvh-9rem)] flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
          <span className={tag}>CoinDayTime</span>
          <span>time-of-day analytics on CoinGecko OHLCV</span>
        </div>
        <span className="text-[11.5px] text-muted-foreground">Data by CoinGecko API</span>
      </div>

      <div className="flex-1 space-y-4">
        {messages.length === 0 ? (
          <section className="rounded-xl bg-card p-6 ring-1 ring-border/70">
            <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
              <Sparkle className="size-3.5" />
              <span>Ask a time question</span>
            </div>
            <h2 className="mt-3 max-w-2xl font-semibold text-[26px] leading-8 tracking-tight">
              <BlurText text="See what time does to price." />
            </h2>
            <p className="mt-2 max-w-2xl text-[14px] text-foreground/70 leading-6">
              Compare two time-of-day windows, test a conditional rule, and get a cited card with a confidence range,
              a baseline, and an honest data-quality badge. The model picks the analysis; the backend does the math.
            </p>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => void send(example)}
                  disabled={!apiKey || busy}
                  className="rounded-lg bg-foreground/[0.035] px-3 py-2.5 text-left text-[13px] text-foreground/80 transition-[background-color,color] hover:bg-foreground/[0.06] hover:text-foreground disabled:opacity-50"
                >
                  {example}
                </button>
              ))}
            </div>
            {setupError ? <p className="mt-4 text-[12px] text-tone-red-fg">{setupError}</p> : null}
            {!apiKey && !setupError ? (
              <p className="mt-4 text-[12px] text-muted-foreground">Connecting demo wallet…</p>
            ) : null}
          </section>
        ) : null}

        <AnimatedList className="space-y-4">
        {messages.map((message) => {
          const parts = message.parts ?? [];
          const tools = parts.map(toolPart).filter((part): part is ToolPart => part !== null);
          return (
            <AnimatedItem key={message.id} className="space-y-2">
              {message.role === "user" ? (
                <div className="ms-auto max-w-[85%] rounded-xl bg-foreground px-3.5 py-2.5 text-[13px] text-background">
                  {parts.map((part, index) => (part.type === "text" ? <p key={index}>{part.text}</p> : null))}
                </div>
              ) : (
                <div className="space-y-2">
                  {parts.map((part, index) => {
                    if (part.type === "text") {
                      return (
                        <p key={index} className="max-w-3xl whitespace-pre-wrap text-[13.5px] leading-6">
                          {part.text}
                        </p>
                      );
                    }
                    const tool = toolPart(part);
                    if (!tool) return null;
                    if (tool.state !== "output-available" || !tool.output) {
                      return (
                        <div key={index} className="rounded-xl bg-card p-3 ring-1 ring-border/70">
                          <ShinyText text={`Running ${toolName(tool)}…`} speed={2} className="text-[12px]" />
                        </div>
                      );
                    }
                    return (
                      <AnimatedContent key={index}>
                        <Artifact output={tool.output as ArtifactOutput} />
                      </AnimatedContent>
                    );
                  })}
                  <ToolTrace parts={tools} />
                </div>
              )}
            </AnimatedItem>
          );
        })}
        </AnimatedList>

        {busy ? (
          <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
            <ShinyText text="Analyzing candles…" speed={2} />
            <span>the card will carry every number</span>
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl bg-card p-3 text-[12.5px] text-tone-red-fg ring-1 ring-border/70">
            {error.message}
          </div>
        ) : null}
        <div ref={bottomRef} />
      </div>

      <form
        className="sticky bottom-0 flex items-end gap-2 rounded-xl bg-card p-2 ring-1 ring-border/70"
        onSubmit={(event) => {
          event.preventDefault();
          void send(input);
        }}
      >
        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void send(input);
            }
          }}
          rows={2}
          placeholder={apiKey ? "Ask about a token, a window, or a rule…" : "Connecting demo wallet…"}
          disabled={!apiKey}
          className="min-h-11 flex-1 resize-none bg-transparent px-2 py-1.5 text-[13.5px] outline-none placeholder:text-muted-foreground disabled:opacity-50"
        />
        <button type="submit" className={primaryButton} disabled={!apiKey || busy || !input.trim()}>
          <ArrowUp className="size-4" />
          Send
        </button>
      </form>
      <p className="text-center text-[11px] text-muted-foreground">
        Simulated on spot candles. Funding is ignored. Past performance is not predictive.
      </p>
    </div>
  );
}
