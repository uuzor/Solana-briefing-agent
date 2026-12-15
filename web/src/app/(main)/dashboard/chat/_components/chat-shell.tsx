"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { useChat } from "@ai-sdk/react";
import { ArrowUp, Sparkle } from "@keyline-icons/react";
import { DefaultChatTransport } from "ai";
import { cn } from "cn";

import { focusRing, tag } from "@/app/(main)/dashboard/_components/page-chrome";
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

function textOf(message: { parts?: Array<{ type: string; text?: string }> }): string {
  return (message.parts ?? [])
    .filter((part) => part.type === "text")
    .map((part) => part.text ?? "")
    .join("");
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

function AgentAvatar({ className }: { readonly className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-xl bg-foreground text-background shadow-sm",
        className,
      )}
    >
      <Sparkle className="size-4" />
    </span>
  );
}

function Suggestion({
  children,
  onClick,
  disabled,
}: {
  readonly children: string;
  readonly onClick: () => void;
  readonly disabled: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "max-w-full rounded-full border border-border/70 bg-card px-3 py-1.5 text-[11.5px] text-foreground/70 shadow-[0_1px_1px_rgb(0_0_0/0.03)] transition-[background-color,border-color,color,translate] duration-150 hover:-translate-y-0.5 hover:border-border hover:bg-foreground/[0.035] hover:text-foreground disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none",
        focusRing,
      )}
    >
      {children}
    </button>
  );
}

function Composer({
  value,
  onChange,
  onSend,
  disabled,
  busy,
  placeholder,
}: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onSend: () => void;
  readonly disabled: boolean;
  readonly busy: boolean;
  readonly placeholder: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);

  return (
    <form
      className="rounded-2xl bg-card p-2 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_16px_40px_-24px_rgb(0_0_0/0.24)] ring-1 ring-border/80 transition-shadow focus-within:shadow-[0_1px_2px_rgb(0_0_0/0.04),0_20px_50px_-24px_rgb(0_0_0/0.3)] focus-within:ring-2 focus-within:ring-ring/50"
      onSubmit={(event) => {
        event.preventDefault();
        onSend();
      }}
    >
      <textarea
        ref={ref}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            onSend();
          }
        }}
        rows={1}
        placeholder={placeholder}
        disabled={disabled}
        className="max-h-40 min-h-[52px] w-full resize-none bg-transparent px-3 pt-2 text-[14px] leading-6 outline-none placeholder:text-muted-foreground/70 disabled:opacity-50"
      />
      <div className="flex items-center justify-between gap-2 px-1 pb-0.5">
        <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="hidden sm:inline">Enter to send</span>
          <span aria-hidden="true" className="hidden text-muted-foreground/40 sm:inline">
            ·
          </span>
          <span className="hidden sm:inline">Shift+Enter for a new line</span>
          <span className="sm:hidden">CoinGecko OHLCV</span>
        </div>
        <button
          type="submit"
          disabled={disabled || busy || !value.trim()}
          aria-label="Send message"
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-xl bg-foreground text-background transition-[opacity,scale] duration-150 hover:opacity-85 active:scale-[0.94] disabled:opacity-25 motion-reduce:transition-none",
            focusRing,
          )}
        >
          <ArrowUp className="size-4" />
        </button>
      </div>
    </form>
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
  const empty = messages.length === 0;

  useEffect(() => {
    if (messages.length === 0) return;
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, busy]);

  const send = async (text: string) => {
    const value = text.trim();
    if (!value || busy || !apiKey) return;
    setInput("");
    await sendMessage({ text: value });
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-border/60 border-b px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <AgentAvatar />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[13.5px]">CoinDayTime</span>
              <span className="rounded-full bg-foreground/[0.055] px-1.5 py-0.5 font-medium text-[10px] text-tone-green-fg">
                Live
              </span>
            </div>
            <p className="truncate text-[11px] text-muted-foreground">Time-of-day analytics on CoinGecko OHLCV</p>
          </div>
        </div>
        <span className={cn(tag, "hidden sm:inline-flex")}>Data by CoinGecko API</span>
      </header>

      <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {empty ? (
          <div className="relative flex min-h-full flex-col items-center justify-center px-4 py-10 text-center">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_15%,var(--accent),transparent_58%)] opacity-60"
            />
            <div className="relative">
              <div className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/80 px-3 py-1 text-[11px] text-muted-foreground shadow-[0_1px_1px_rgb(0_0_0/0.03)] backdrop-blur">
                <span className="relative flex size-1.5">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-tone-green-solid opacity-50 motion-reduce:animate-none" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-tone-green-solid" />
                </span>
                Agent online · cited CoinGecko data
              </div>
              <h1 className="mt-5 max-w-2xl text-balance font-semibold text-[32px] leading-[1.08] tracking-[-0.035em] sm:text-[44px]">
                <BlurText text="See what time does to price." />
              </h1>
              <p className="mx-auto mt-4 max-w-xl text-balance text-[13.5px] text-foreground/60 leading-6 sm:text-[14px]">
                Ask about a token, a time window, or a rule. CoinDayTime resolves the Solana mint, runs the math on
                CoinGecko candles, and answers with a cited card — not an opinion.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-1.5">
                <span className={tag}>Window compare</span>
                <span className={tag}>Strategy backtest</span>
                <span className={tag}>Cross-window</span>
                <span className={tag}>Wallet brief</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
            <AnimatedList className="space-y-7" aria-live="polite">
              {messages.map((message) => {
                const parts = message.parts ?? [];
                const tools = parts.map(toolPart).filter((part): part is ToolPart => part !== null);
                if (message.role === "user") {
                  return (
                    <AnimatedItem key={message.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl rounded-br-md bg-foreground px-4 py-2.5 text-[13.5px] text-background shadow-sm">
                        <p className="whitespace-pre-wrap">{textOf(message)}</p>
                      </div>
                    </AnimatedItem>
                  );
                }
                return (
                  <AnimatedItem key={message.id} className="flex gap-3">
                    <AgentAvatar className="mt-0.5" />
                    <div className="min-w-0 flex-1 space-y-3">
                      <div className="flex items-center gap-2 text-[11.5px] text-muted-foreground">
                        <span className="font-medium text-foreground">CoinDayTime</span>
                        <span aria-hidden="true">·</span>
                        <span>cited analysis</span>
                      </div>
                      {parts.map((part, index) => {
                        if (part.type === "text") {
                          return (
                            <p key={index} className="max-w-3xl whitespace-pre-wrap text-[14px] text-foreground/85 leading-7">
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
                  </AnimatedItem>
                );
              })}
            </AnimatedList>

            {busy ? (
              <div className="mt-6 flex items-center gap-3">
                <AgentAvatar />
                <div className="flex items-center gap-2 rounded-2xl bg-foreground/[0.035] px-3.5 py-2.5 text-[12px] text-muted-foreground">
                  <ShinyText text="Reading candles…" speed={2} />
                  <span>every number will carry its citation</span>
                </div>
              </div>
            ) : null}

            {error ? (
              <div className="mt-6 rounded-xl bg-card p-3 text-[12.5px] text-tone-red-fg ring-1 ring-border/70">
                {error.message}
              </div>
            ) : null}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <div className="shrink-0 border-border/60 border-t bg-background/90 px-4 py-3 backdrop-blur sm:px-6">
        <div className="mx-auto w-full max-w-3xl">
          {empty ? (
            <>
              <div className="mb-2 flex flex-wrap justify-center gap-1.5">
                {EXAMPLES.slice(0, 2).map((example) => (
                  <Suggestion key={example} onClick={() => void send(example)} disabled={!apiKey || busy}>
                    {example}
                  </Suggestion>
                ))}
              </div>
              <Composer
                value={input}
                onChange={setInput}
                onSend={() => void send(input)}
                disabled={!apiKey}
                busy={busy}
                placeholder={apiKey ? "Ask about a token, a window, or a rule…" : "Connecting demo wallet…"}
              />
              <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                {EXAMPLES.slice(2).map((example) => (
                  <Suggestion key={example} onClick={() => void send(example)} disabled={!apiKey || busy}>
                    {example}
                  </Suggestion>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="mb-2 flex gap-1.5 overflow-x-auto scrollbar-none">
                {EXAMPLES.slice(0, 3).map((example) => (
                  <Suggestion key={example} onClick={() => void send(example)} disabled={!apiKey || busy}>
                    {example}
                  </Suggestion>
                ))}
              </div>
              <Composer
                value={input}
                onChange={setInput}
                onSend={() => void send(input)}
                disabled={!apiKey}
                busy={busy}
                placeholder={apiKey ? "Ask a follow-up…" : "Connecting demo wallet…"}
              />
            </>
          )}
          <p className="mt-2 text-center text-[10.5px] text-muted-foreground">
            Simulated on spot candles. Funding is ignored. Past performance is not predictive.
          </p>
          {setupError ? <p className="mt-2 text-center text-[11px] text-tone-red-fg">{setupError}</p> : null}
        </div>
      </div>
    </div>
  );
}
