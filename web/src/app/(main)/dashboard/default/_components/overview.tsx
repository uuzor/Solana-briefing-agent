"use client";

import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";

import { Sparkle, X } from "@keyline-icons/react";
import { cn } from "cn";

import { focusRing } from "@/app/(main)/dashboard/_components/page-chrome";

import { Activity } from "./activity";
import { Agenda } from "./agenda";
import { AGENDA, type AgendaItem, DEALS, type Deal, type Stage } from "./overview-data";
import { Palette, QUESTIONS, type QuestionId } from "./palette";
import { Pipeline } from "./pipeline";
import { StatCards } from "./stat-cards";

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

/**
 * Everything under the greeting (Task Board overview): the Panelo AI strip, four stats,
 * then the agenda and pipeline beside the team's activity. Agenda and deal state live
 * here so the rows, their menus and the assistant's answers always agree.
 */
export function Overview() {
  const router = useRouter();
  const [announce, setAnnounce] = useState(true);
  const [palette, setPalette] = useState<{ question: QuestionId | null } | null>(null);
  const [agenda, setAgenda] = useState<readonly AgendaItem[]>(AGENDA);
  const [deals, setDeals] = useState<readonly Deal[]>(DEALS);
  const [folded, setFolded] = useState<ReadonlySet<Stage>>(() => new Set<Stage>(["won"]));
  const [flash, setFlash] = useState<string | null>(null);

  // "K" asks, from anywhere that isn't a text field; ⌘K and "/" belong to the shell's command menu.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette({ question: null });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), 900);
    return () => window.clearTimeout(id);
  }, [flash]);

  const ask = (question: QuestionId | null) => setPalette({ question });

  /** From an answer: a contact opens its screen; a row here unfolds, scrolls into view and tints. */
  const open = ({ id, href }: { id: string; href?: string }) => {
    setPalette(null);
    if (href) {
      router.push(href);
      return;
    }
    const deal = deals.find((d) => d.id === id);
    if (deal) setFolded((prev) => new Set([...prev].filter((s) => s !== deal.stage)));
    setFlash(id);
    window.setTimeout(() => {
      const row = document.querySelector<HTMLElement>(`[data-row="${id}"]`);
      row?.scrollIntoView({ block: "center", behavior: "smooth" });
      row?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    }, 60);
  };

  const fold = (stage: Stage) =>
    setFolded((prev) => {
      const next = new Set(prev);
      if (next.has(stage)) next.delete(stage);
      else next.add(stage);
      return next;
    });

  const moveDeal = (id: string, stage: Stage) => {
    setDeals((list) => list.map((d) => (d.id === id ? { ...d, stage } : d)));
    setFolded((prev) => new Set([...prev].filter((s) => s !== stage)));
    setFlash(id);
    // The row remounts in its new group, so its menu trigger is new too; keep focus on it.
    window.setTimeout(() => document.querySelector<HTMLElement>(`[data-row="${id}"] button`)?.focus(), 0);
  };

  return (
    <>
      {/* What the AI is for, one real question to try, and a way to dismiss it. */}
      {announce ? (
        // One row at every width: the example question only shows where it fits on the line (@4xl),
        // the copy shortens on phones, and the shortcut hint goes where there's no keyboard.
        <div className="@container mt-7 rounded-[14px] bg-card p-2 shadow-xs ring-1 ring-border/70">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md bg-tone-violet-bg px-1.5 font-medium text-[11.5px] text-tone-violet-fg">
              <Sparkle className="size-3.5" aria-hidden="true" />
              New
            </span>
            <p className="min-w-0 flex-1 text-pretty text-[13px] leading-5">
              <span className="font-medium">Panelo AI</span>
              <span className="text-muted-foreground">
                {" "}
                answers <span className="@lg:hidden">pipeline questions.</span>
                <span className="@lg:inline hidden">questions about your pipeline and contacts.</span>
              </span>
              <span className="@4xl:inline hidden">
                <span className="text-muted-foreground"> Try </span>
                <button
                  type="button"
                  onClick={() => ask("stalled")}
                  className={cn(
                    "relative rounded-md bg-foreground/[0.05] px-1.5 py-0.5 text-[12.5px] text-foreground transition-[background-color,scale] duration-150 ease-out before:absolute before:inset-x-0 before:-inset-y-1.5 hover:bg-foreground/[0.09] active:scale-[0.97] motion-reduce:transition-none",
                    focusRing,
                  )}
                >
                  “{QUESTIONS[0].label}”
                </button>
              </span>
            </p>
            <button
              type="button"
              onClick={() => ask(null)}
              aria-keyshortcuts="K"
              className={cn(
                "flex h-8 shrink-0 items-center gap-2 rounded-md bg-foreground px-3 font-medium text-[13px] text-background transition-[opacity,scale] duration-150 hover:opacity-85 active:scale-[0.97] motion-reduce:transition-none",
                focusRing,
              )}
            >
              Ask AI
              <kbd className="@lg:grid hidden h-[18px] min-w-[18px] place-items-center rounded-[5px] bg-background/15 px-1 font-sans text-[10.5px]">
                K
              </kbd>
            </button>
            <button
              type="button"
              aria-label="Dismiss Panelo AI announcement"
              onClick={() => {
                setAnnounce(false);
                // The button goes with the strip; hand focus to the next thing on the page.
                document.querySelector<HTMLElement>("[data-stats] a")?.focus();
              }}
              className={cn(
                "grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-[background-color,color,scale] duration-150 ease-out hover:bg-foreground/[0.05] hover:text-foreground active:scale-[0.94] motion-reduce:transition-none",
                focusRing,
              )}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      <div className="@container mt-7">
        <StatCards />

        <div className="mt-10 grid @4xl:grid-cols-[minmax(0,1fr)_18rem] grid-cols-1 gap-x-10 gap-y-10">
          <div className="flex min-w-0 flex-col gap-10">
            <Agenda
              items={agenda}
              flash={flash}
              onStatus={(id, status) => {
                setAgenda((list) => list.map((a) => (a.id === id ? { ...a, status } : a)));
                setFlash(id);
              }}
            />
            <Pipeline deals={deals} folded={folded} flash={flash} onFold={fold} onStage={moveDeal} />
          </div>
          <div className="@4xl:sticky @4xl:top-6 min-w-0 @4xl:self-start">
            <Activity />
          </div>
        </div>
      </div>

      <Palette
        open={palette !== null}
        question={palette?.question ?? null}
        deals={deals}
        agenda={agenda}
        onClose={() => setPalette(null)}
        onAsk={ask}
        onOpen={open}
      />
    </>
  );
}
