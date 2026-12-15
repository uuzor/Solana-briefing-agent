"use client";

import { type KeyboardEvent, type ReactNode, useRef, useState } from "react";

import { ArrowLeft, CornerDownLeft, Sparkle } from "@keyline-icons/react";
import { cn } from "cn";

import { Face, focusRing, popup, StatusIcon } from "@/app/(main)/dashboard/_components/page-chrome";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DEMO_NOW } from "@/lib/demo-clock";

import { type AgendaItem, type Deal, FOLLOW_UPS, money, STAGE } from "./overview-data";

/** Questions the assistant answers from the page itself, so every answer is true for what's on screen. */
export const QUESTIONS = [
  { id: "stalled", label: "Which deals stall this week?" },
  { id: "quiet", label: "Who hasn’t been contacted in 30 days?" },
  { id: "today", label: "What’s on my plate today?" },
  { id: "closing", label: "How much closes this month?" },
] as const;
export type QuestionId = (typeof QUESTIONS)[number]["id"];

/** A row in an answer: a deal or agenda item on this page (by `id`), or a contact on its own screen (`href`). */
type Hit = { id: string; title: string; meta: string; glyph: ReactNode; href?: string };

const dealHit = (d: Deal): Hit => ({
  id: d.id,
  title: `${d.company} · ${d.title}`,
  meta: money(d.amount),
  glyph: <StatusIcon status={STAGE[d.stage].glyph} />,
});
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const names = (list: readonly string[]) =>
  list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;

function answer(id: QuestionId, deals: readonly Deal[], agenda: readonly AgendaItem[]): { text: string; hits: Hit[] } {
  const open = deals.filter((d) => d.stage !== "won");
  if (id === "stalled") {
    const quiet = open.filter((d) => d.idle >= 7).sort((a, b) => b.idle - a.idle);
    return {
      text: quiet.length
        ? `${plural(quiet.length, "open deal has", "open deals have")} gone a week or more without a touch: ${names(quiet.map((d) => d.company))}, ${money(quiet.reduce((s, d) => s + d.amount, 0))} between them.`
        : "No open deal has gone a week without a touch.",
      hits: quiet.map((d) => ({ ...dealHit(d), meta: `${d.idle} days quiet` })),
    };
  }
  if (id === "quiet") {
    const due = FOLLOW_UPS.filter((c) => c.days >= 30);
    return {
      text: due.length
        ? `${plural(due.length, "contact hasn’t", "contacts haven’t")} heard from anyone in 30 days: ${names(due.map((c) => c.name))}.`
        : "Everyone has been contacted in the last 30 days.",
      hits: due.map((c) => ({
        id: c.id,
        title: c.name,
        meta: `${c.company} · ${c.days} days`,
        glyph: <Face person={c} />,
        href: `/dashboard/contacts?contact=${c.id}`,
      })),
    };
  }
  if (id === "today") {
    const left = agenda.filter((a) => a.day === "Today" && a.status !== "done" && a.status !== "canceled");
    return {
      text: left.length
        ? `${plural(left.length, "item is", "items are")} still open on today’s agenda, starting with ${left[0].title} at ${left[0].start}.`
        : "Today’s agenda is clear.",
      hits: left.map((a) => ({
        id: a.id,
        title: a.title,
        meta: `${a.start} – ${a.end}`,
        glyph: <StatusIcon status={a.status} />,
      })),
    };
  }
  const closing = open.filter(
    (d) => d.close.getMonth() === DEMO_NOW.getMonth() && d.close.getFullYear() === DEMO_NOW.getFullYear(),
  );
  return {
    text: closing.length
      ? `${money(closing.reduce((s, d) => s + d.amount, 0))} is set to close this month across ${plural(closing.length, "deal", "deals")}.`
      : "No open deal is set to close this month.",
    hits: closing.map(dealHit),
  };
}

/** A row you can pick: 6px radius inside the 1.5 (6px) inset of a 12px dialog; press scales, never the hover. */
const pick = cn(
  "flex min-h-9 w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-start text-[13.5px] transition-[background-color,scale] duration-150 ease-out hover:bg-foreground/[0.04] focus-visible:bg-foreground/[0.04] active:scale-[0.99] motion-reduce:transition-none",
  focusRing,
);
const quiet = cn(
  "flex h-8 w-fit items-center gap-1.5 rounded-md px-2 text-[12.5px] text-muted-foreground transition-[color,scale] duration-150 ease-out hover:text-foreground active:scale-[0.97] motion-reduce:transition-none",
  focusRing,
);

/** Up/Down (and Home/End) walk the input and every pickable row; the input stays the way back. */
function walk(e: KeyboardEvent<HTMLElement>) {
  const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
  if (!keys.includes(e.key)) return;
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>("input, [data-pick]")];
  const at = items.indexOf(document.activeElement as HTMLElement);
  // Home/End move the caret while typing; only take them over in the list.
  if ((e.key === "Home" || e.key === "End") && at <= 0) return;
  const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 1, End: items.length - 1 }[e.key] ?? at;
  const target = items[Math.max(0, Math.min(items.length - 1, next))];
  if (!target) return;
  e.preventDefault();
  target.focus();
}

function Result({ hit, onOpen }: { readonly hit: Hit; readonly onOpen: (hit: Hit) => void }) {
  return (
    <li>
      <button type="button" data-pick onClick={() => onOpen(hit)} className={cn(pick, "group/res gap-3")}>
        {hit.glyph}
        <span className="min-w-0 flex-1 truncate text-[13.5px]">{hit.title}</span>
        <span className="hidden shrink-0 text-[12px] text-muted-foreground tabular-nums sm:inline">{hit.meta}</span>
        <CornerDownLeft
          className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity duration-150 group-focus-visible/res:opacity-100 rtl:-scale-x-100 [@media(hover:hover)_and_(pointer:fine)]:group-hover/res:opacity-100"
          aria-hidden="true"
        />
      </button>
    </li>
  );
}

/**
 * Panelo AI (Task Board palette, ask mode only; search lives in the shell's ⌘K menu).
 * "K" opens it; typing narrows the questions and Enter asks the first. An answer lists
 * what it found: a deal or agenda item scrolls into view here, a contact opens its screen.
 */
export function Palette({
  open,
  question,
  deals,
  agenda,
  onClose,
  onAsk,
  onOpen,
}: {
  readonly open: boolean;
  readonly question: QuestionId | null;
  readonly deals: readonly Deal[];
  readonly agenda: readonly AgendaItem[];
  readonly onClose: () => void;
  readonly onAsk: (question: QuestionId | null) => void;
  readonly onOpen: (hit: { id: string; href?: string }) => void;
}) {
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  // The button that was pressed goes away with the view it lived in; keep focus in the palette.
  const ask = (q: QuestionId | null) => {
    onAsk(q);
    input.current?.focus();
  };
  const term = query.trim().toLowerCase();
  const matches = QUESTIONS.filter((q) => q.label.toLowerCase().includes(term));
  const result = question ? answer(question, deals, agenda) : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        // The dialog focuses the input (not React's autoFocus), so it still knows where to return focus on close.
        initialFocus={input}
        className={cn(
          "top-[12vh] translate-y-0 gap-0 overflow-hidden rounded-xl p-0 ring-1 ring-foreground/[0.08] data-closed:animate-none data-open:animate-none sm:max-w-xl",
          popup,
        )}
        onKeyDown={walk}
      >
        <DialogTitle className="sr-only">Ask Panelo AI</DialogTitle>
        <div className="flex items-center gap-2.5 border-border/70 border-b px-4">
          <Sparkle className="size-4 shrink-0 text-tone-violet-solid" aria-hidden="true" />
          <input
            ref={input}
            value={query}
            onChange={(e) => {
              setQuery(e.currentTarget.value);
              onAsk(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && term && matches[0]) {
                e.preventDefault();
                setQuery("");
                ask(matches[0].id);
              }
            }}
            placeholder="Ask about your pipeline…"
            aria-label="Ask Panelo AI"
            autoComplete="off"
            className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-[14px]"
          />
          <button
            type="button"
            onClick={onClose}
            className={cn(
              "relative rounded-[5px] px-1.5 font-sans text-[10.5px] text-muted-foreground ring-1 ring-border transition-[color,scale] duration-150 ease-out before:absolute before:-inset-2 hover:text-foreground active:scale-[0.94] motion-reduce:transition-none",
              focusRing,
            )}
          >
            Esc
            <span className="sr-only"> to close</span>
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-1.5">
          {result && question ? (
            <div className="flex flex-col gap-2">
              <button type="button" data-pick onClick={() => ask(null)} className={quiet}>
                <ArrowLeft className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
                {QUESTIONS.find((q) => q.id === question)?.label}
              </button>
              <p
                aria-live="polite"
                className="flex gap-2.5 text-pretty rounded-md bg-tone-violet-bg/60 px-3 py-2.5 text-[13.5px] leading-5"
              >
                <Sparkle className="mt-0.5 size-4 shrink-0 text-tone-violet-solid" aria-hidden="true" />
                {result.text}
              </p>
              {result.hits.length ? (
                <ul>
                  {result.hits.map((hit) => (
                    <Result key={hit.id} hit={hit} onOpen={onOpen} />
                  ))}
                </ul>
              ) : null}
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              {matches.length ? (
                <>
                  <p className="px-2.5 pt-1 pb-1.5 text-[12px] text-muted-foreground">Try asking</p>
                  {matches.map((q) => (
                    <button key={q.id} type="button" data-pick onClick={() => ask(q.id)} className={pick}>
                      <Sparkle className="size-4 shrink-0 text-tone-violet-solid" aria-hidden="true" />
                      {q.label}
                    </button>
                  ))}
                </>
              ) : (
                <div className="flex flex-col items-center gap-1 px-6 py-8 text-center">
                  <p className="font-medium text-[14px]">No answer for that yet</p>
                  <p className="text-balance text-[13.5px] text-muted-foreground">
                    Panelo AI answers a few pipeline questions for now.
                  </p>
                  <button
                    type="button"
                    data-pick
                    onClick={() => {
                      setQuery("");
                      input.current?.focus();
                    }}
                    className={cn(quiet, "mt-2")}
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
