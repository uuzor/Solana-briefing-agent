"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

import { CornerDownLeft, Search } from "@keyline-icons/react";
import { cn } from "cn";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { NavIcon } from "@/navigation/sidebar/sidebar-items";

import { popup } from "../page-chrome";

export type CommandAction = {
  id: string;
  group: string;
  label: string;
  icon: NavIcon;
  /** Tile fill class for accounts (`bg-tone-*-solid`); plain icons otherwise. */
  tile?: string;
  hint?: string;
  shortcut?: string;
  run: () => void;
};

/**
 * The command menu (Pro App Sidebar): type to filter, arrows to move, Enter to run.
 * Opened from the sidebar's Command row, the rail's search, ⌘K and "/".
 */
export function CommandMenu({
  open,
  onOpenChange,
  actions,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly actions: readonly CommandAction[];
}) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => {
    if (open) {
      setQuery("");
      setIndex(0);
    }
  }, [open]);

  const q = query.trim().toLowerCase();
  const results = useMemo(
    () => actions.filter((a) => !q || `${a.label} ${a.group} ${a.hint ?? ""}`.toLowerCase().includes(q)),
    [actions, q],
  );
  const current = Math.min(index, Math.max(0, results.length - 1));

  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-index="${current}"]`)?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const run = (action: CommandAction) => {
    onOpenChange(false);
    action.run();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        // Focus the input on open without autoFocus, so focus still returns to the trigger on close.
        initialFocus={field}
        className={cn(
          // Opened by ⌘K many times a day: no zoom or fade, it is simply there (checklist 9).
          "top-[14vh] translate-y-0 gap-0 overflow-hidden rounded-xl p-0 ring-1 ring-foreground/[0.08] duration-0 data-closed:animate-none data-open:animate-none sm:max-w-[520px]",
          popup,
        )}
      >
        <DialogTitle className="sr-only">Command menu</DialogTitle>
        <div className="flex h-12 items-center gap-2.5 border-border/70 border-b px-4">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            ref={field}
            data-command-input
            value={query}
            onChange={(e) => {
              setQuery(e.currentTarget.value);
              setIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setIndex((i) => Math.min(results.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setIndex((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter" && results[current]) {
                e.preventDefault();
                run(results[current]);
              }
            }}
            role="combobox"
            aria-expanded="true"
            aria-controls={`${id}-list`}
            aria-activedescendant={results[current] ? `${id}-${current}` : undefined}
            placeholder="Search or jump to…"
            aria-label="Search commands"
            className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-[14px]"
          />
          <kbd className="rounded-[5px] px-1.5 py-0.5 text-[11px] text-muted-foreground ring-1 ring-border">Esc</kbd>
        </div>
        <div
          ref={list}
          id={`${id}-list`}
          role="listbox"
          aria-label="Commands"
          className="max-h-[360px] overflow-y-auto p-1.5"
        >
          {results.map((action, i) => {
            const heading = i === 0 || results[i - 1].group !== action.group ? action.group : null;
            return (
              <div key={action.id} role="presentation">
                {heading ? (
                  <p className="px-2.5 pt-2 pb-1 font-medium text-[11px] text-muted-foreground uppercase tracking-[0.04em]">
                    {heading}
                  </p>
                ) : null}
                {/* biome-ignore lint/a11y/useKeyWithClickEvents: keys are handled by the combobox input above. */}
                <div
                  id={`${id}-${i}`}
                  role="option"
                  tabIndex={-1}
                  aria-selected={i === current}
                  data-index={i}
                  onPointerMove={() => setIndex(i)}
                  onClick={() => run(action)}
                  className={cn(
                    "flex h-9 cursor-pointer items-center gap-2.5 rounded-[8px] px-2.5 text-[13.5px]",
                    i === current && "bg-foreground/[0.06]",
                  )}
                >
                  {action.tile ? (
                    <span
                      aria-hidden="true"
                      className={cn("grid size-5 place-items-center rounded-[5px] text-white", action.tile)}
                    >
                      <action.icon className="size-3" />
                    </span>
                  ) : (
                    <action.icon className="size-4 text-muted-foreground" aria-hidden="true" />
                  )}
                  <span className="min-w-0 flex-1 truncate">{action.label}</span>
                  {action.hint ? (
                    <span className="hidden truncate text-[12px] text-muted-foreground sm:block">{action.hint}</span>
                  ) : null}
                  {action.shortcut ? (
                    <kbd className="text-[11.5px] text-muted-foreground">{action.shortcut}</kbd>
                  ) : null}
                  {i === current ? (
                    <CornerDownLeft className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  ) : null}
                </div>
              </div>
            );
          })}
          {!results.length ? (
            <div role="presentation" className="px-3 py-6 text-center text-[13px] text-muted-foreground">
              Nothing matches “{query.trim()}”.
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
