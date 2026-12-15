"use client";

import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from "react";

import { ArrowUpRight, Check, CircleUser, Copy, ListFilter, Search, Sparkle, Tag, X } from "@keyline-icons/react";
import { cn } from "cn";

import { Face, focusRing, PriorityIcon, popup, StatusIcon } from "@/app/(main)/dashboard/_components/page-chrome";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { LABELS, PRIORITIES, PRIORITY, TASK_STATUS, TASK_STATUSES, TEAM } from "@/data/crm";

import type { Filters } from "./tasks-data";

type Facet = "status" | "assignee" | "priority" | "label";
type Relation = "parent" | "sub";
type Option = { value: string; label: string; icon: ReactNode };

const glyph = "size-4 shrink-0 text-foreground/80";

/** Every field you can filter by: its icon, its options, and how a chip names several picks. */
const FACETS: Record<Facet, { label: string; plural: string; icon: ReactNode; options: Option[] }> = {
  status: {
    label: "Status",
    plural: "statuses",
    icon: <StatusIcon status="backlog" ink className="text-foreground/80" />,
    options: TASK_STATUSES.map((s) => ({ value: s, label: TASK_STATUS[s].label, icon: <StatusIcon status={s} /> })),
  },
  assignee: {
    label: "Assignee",
    plural: "people",
    icon: <CircleUser className={glyph} aria-hidden="true" />,
    options: [
      { value: "none", label: "No assignee", icon: <Face /> },
      ...TEAM.map((p) => ({ value: p.id, label: p.name, icon: <Face person={p} /> })),
    ],
  },
  label: {
    label: "Label",
    plural: "labels",
    icon: <Tag className={glyph} aria-hidden="true" />,
    options: LABELS.map((l) => ({
      value: l.id,
      label: l.name,
      icon: <span className={cn("mx-[5px] size-1.5 rounded-full", l.dot)} />,
    })),
  },
  priority: {
    label: "Priority",
    plural: "priorities",
    icon: <PriorityIcon priority="medium" className="text-foreground/80" />,
    options: PRIORITIES.map((p) => ({ value: p, label: PRIORITY[p], icon: <PriorityIcon priority={p} /> })),
  },
};
const ORDER: Facet[] = ["status", "assignee", "label", "priority"];

const RELATIONS: Record<Relation, { label: string; chip: string; icon: ReactNode }> = {
  parent: {
    label: "Sub-task",
    chip: "Sub-tasks only",
    icon: <ArrowUpRight className="size-4 shrink-0 text-foreground" aria-hidden="true" />,
  },
  sub: {
    label: "Has sub-tasks",
    chip: "Has sub-tasks",
    icon: <Copy className="size-4 shrink-0 text-foreground" aria-hidden="true" />,
  },
};
const RELATION_ORDER: Relation[] = ["parent", "sub"];

/** The checklist box in people and multi-pick menus. */
export function Checkmark({ on }: { readonly on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-3.5 shrink-0 place-items-center rounded-[4px] transition-colors duration-150",
        on ? "bg-tone-blue-solid text-white" : "ring-1 ring-foreground/25 ring-inset",
      )}
    >
      <Check
        className={cn(
          "size-2.5 transition-[scale,opacity] duration-150 ease-out motion-reduce:transition-none",
          on ? "scale-100 opacity-100" : "scale-95 opacity-0",
        )}
        strokeWidth={3}
      />
    </span>
  );
}

/* ------------------------------------------------------------------------- */
/*  The picker: one popover, two steps. Fields first ("Filter…"), then the    */
/*  chosen field's values as checkboxes. Arrow keys move, Enter picks,        */
/*  Backspace in an empty search steps back; text that matches no field       */
/*  becomes a title search. Each step slides in from the side it came from.   */
/* ------------------------------------------------------------------------- */

type Row = { key: string; label: string; icon: ReactNode; checked?: boolean; run: () => void; divide?: boolean };

function Picker({
  facet,
  setFacet,
  filters,
  onChange,
  close,
}: {
  readonly facet: Facet | null;
  readonly setFacet: (f: Facet | null) => void;
  readonly filters: Filters;
  readonly onChange: (next: Filters) => void;
  readonly close: () => void;
}) {
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const id = useId();
  const match = (s: string) => s.toLowerCase().includes(q.trim().toLowerCase());

  const rows: Row[] = facet
    ? FACETS[facet].options
        .filter((o) => match(o.label))
        .map((o) => {
          const picked = filters[facet] as readonly string[];
          const on = picked.includes(o.value);
          return {
            key: o.value,
            label: o.label,
            icon: o.icon,
            checked: on,
            run: () =>
              onChange({ ...filters, [facet]: on ? picked.filter((v) => v !== o.value) : [...picked, o.value] }),
          };
        })
    : [
        ...ORDER.filter((f) => match(FACETS[f].label)).map((f) => ({
          key: f,
          label: FACETS[f].label,
          icon: FACETS[f].icon,
          run: () => {
            setFacet(f);
            setQ("");
            setHi(0);
          },
        })),
        ...RELATION_ORDER.filter((r) => match(RELATIONS[r].label)).map((r, i) => ({
          key: r,
          label: RELATIONS[r].label,
          icon: RELATIONS[r].icon,
          checked: filters[r],
          divide: i === 0,
          run: () => {
            onChange({ ...filters, [r]: !filters[r] });
            close();
          },
        })),
        ...(q.trim()
          ? [
              {
                key: "text",
                label: `Search titles for “${q.trim()}”`,
                icon: <Search className={glyph} aria-hidden="true" />,
                divide: true,
                run: () => {
                  onChange({ ...filters, query: q.trim() });
                  close();
                },
              },
            ]
          : []),
      ];
  const at = Math.min(hi, rows.length - 1);

  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && rows.length) {
      e.preventDefault();
      setHi((h) => (Math.min(h, rows.length - 1) + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length);
    }
    // Home/End jump the highlight when the search is empty; with text they stay the caret's.
    if ((e.key === "Home" || e.key === "End") && !q && rows.length) {
      e.preventDefault();
      setHi(e.key === "Home" ? 0 : rows.length - 1);
    }
    if (e.key === "Enter" && rows[at]) {
      e.preventDefault();
      rows[at].run();
    }
    if (e.key === "Backspace" && !q && facet) {
      e.preventDefault();
      setFacet(null);
      setHi(ORDER.indexOf(facet));
    }
  };

  return (
    <div className="flex flex-col">
      <div className="flex h-9 items-center gap-2 border-border/70 border-b px-2.5">
        {facet ? (
          <span className="flex shrink-0 items-center [&_svg]:size-3.5">{FACETS[facet].icon}</span>
        ) : (
          <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        )}
        <input
          // biome-ignore lint/a11y/noAutofocus: the picker opens on purpose; typing filters it straight away.
          autoFocus
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setHi(0);
          }}
          onKeyDown={onKeyDown}
          placeholder={facet ? `${FACETS[facet].label}…` : "Filter…"}
          role="combobox"
          aria-expanded="true"
          aria-controls={`${id}-list`}
          aria-activedescendant={rows[at] ? `${id}-${rows[at].key}` : undefined}
          aria-label={facet ? `Filter by ${FACETS[facet].label.toLowerCase()}` : "Choose a filter"}
          autoComplete="off"
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-[13.5px]"
        />
      </div>
      {/* Keyed by step, so a new step slides in from where it was opened. */}
      <div
        key={facet ?? "fields"}
        id={`${id}-list`}
        role="listbox"
        aria-multiselectable={facet ? true : undefined}
        className={cn(
          "flex max-h-72 flex-col overflow-y-auto p-1 transition-[opacity,translate] duration-150 ease-out motion-reduce:transition-none",
          facet ? "starting:translate-x-2 starting:opacity-0" : "starting:-translate-x-2 starting:opacity-0",
        )}
      >
        {rows.length ? null : (
          <p className="px-2 py-3 text-center text-[12.5px] text-muted-foreground">Nothing matches</p>
        )}
        {rows.map((r, i) => (
          // biome-ignore lint/a11y/useKeyWithClickEvents: the combobox input owns the keys (aria-activedescendant).
          <div
            key={r.key}
            id={`${id}-${r.key}`}
            role="option"
            tabIndex={-1}
            aria-selected={facet ? Boolean(r.checked) : i === at}
            onPointerMove={() => setHi(i)}
            onPointerDown={(e) => e.preventDefault()}
            onClick={r.run}
            className={cn(
              "flex h-8 shrink-0 cursor-default items-center gap-2.5 rounded-lg px-2 text-[13.5px]",
              i === at && "bg-foreground/[0.06]",
              r.divide && i > 0 && "mt-1 border-border/70 border-t pt-1",
            )}
          >
            {facet ? <Checkmark on={Boolean(r.checked)} /> : null}
            <span className="flex shrink-0 items-center">{r.icon}</span>
            <span className="min-w-0 flex-1 truncate">{r.label}</span>
            {!facet && r.checked ? <Check className="size-3.5 text-foreground/70" aria-hidden="true" /> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------- */
/*  Chips: one filter as a segmented capsule (field │ operator │ value │ ×),  */
/*  the segments split by hairlines of the bar's own white. They scale in.    */
/* ------------------------------------------------------------------------- */

const seg = "flex items-center bg-foreground/[0.055] px-2";
const chipIn =
  "transition-[opacity,scale] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] starting:scale-95 starting:opacity-0 motion-reduce:transition-none";

function Remove({ label, onRemove }: { readonly label: string; readonly onRemove: () => void }) {
  return (
    <button
      type="button"
      aria-label={`Remove ${label} filter`}
      onClick={onRemove}
      className={cn(
        "grid w-7 place-items-center bg-foreground/[0.055] text-foreground/70 transition-colors duration-150 hover:bg-foreground/[0.1] hover:text-foreground active:bg-foreground/[0.14]",
        focusRing,
      )}
    >
      <X className="size-3.5" aria-hidden="true" />
    </button>
  );
}

/**
 * The filter toolbar (Issue Tracker): Filter opens the picker, faces filter by person in one
 * press, and the bar holds filters as chips while free text searches titles. Focusing the
 * empty bar opens the picker under the caret; Backspace there removes the last chip.
 */
export function FilterBar({
  filters,
  onChange,
}: {
  readonly filters: Filters;
  readonly onChange: (next: Filters) => void;
}) {
  const [open, setOpen] = useState(false);
  const [facet, setFacet] = useState<Facet | null>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const text = useRef<HTMLInputElement>(null);
  // Closing hands focus back to the bar; this keeps that focus from reopening the picker.
  const closedAt = useRef(0);
  const active = ORDER.filter((f) => filters[f].length);
  const relations = RELATION_ORDER.filter((r) => filters[r]);
  const people = filters.assignee;

  const show = (at: HTMLElement | null, step: Facet | null) => {
    setAnchor(at);
    setFacet(step);
    setOpen(true);
  };
  const popLast = () => {
    const r = relations[relations.length - 1];
    if (r) return onChange({ ...filters, [r]: false });
    const f = active[active.length - 1];
    if (f) onChange({ ...filters, [f]: [] });
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2.5">
        <Popover
          open={open}
          onOpenChange={(next: boolean) => {
            if (!next) closedAt.current = Date.now();
            setOpen(next);
          }}
        >
          <PopoverTrigger
            onClick={() => {
              setAnchor(null);
              setFacet(null);
            }}
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-lg bg-background px-2.5 text-[13.5px] shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-border/80 transition-[background-color,scale] duration-150 ease-out hover:bg-muted/60 active:scale-[0.97] aria-expanded:bg-muted/60 motion-reduce:transition-none",
              focusRing,
            )}
          >
            <ListFilter className="size-4 text-foreground/80" aria-hidden="true" />
            Filter
          </PopoverTrigger>
          <PopoverContent
            anchor={anchor ?? undefined}
            align="start"
            sideOffset={6}
            className={cn(popup, "w-64 gap-0 overflow-hidden rounded-xl p-0 ring-foreground/[0.08]")}
          >
            {open ? (
              <Picker
                key={`${facet}-${anchor ? "a" : "t"}`}
                facet={facet}
                setFacet={setFacet}
                filters={filters}
                onChange={onChange}
                close={() => {
                  closedAt.current = Date.now();
                  setOpen(false);
                }}
              />
            ) : null}
          </PopoverContent>
        </Popover>

        {/* Quick filter: press a face to show only that person's tasks. */}
        <fieldset className="m-0 flex min-w-0 items-center -space-x-0.5 border-0 p-0">
          <legend className="sr-only">Filter by assignee</legend>
          {TEAM.slice(0, 4).map((p) => {
            const pressed = people.includes(p.id);
            return (
              <button
                type="button"
                key={p.id}
                aria-pressed={pressed}
                aria-label={p.name}
                title={p.name}
                onClick={() =>
                  onChange({ ...filters, assignee: pressed ? people.filter((x) => x !== p.id) : [...people, p.id] })
                }
                className={cn(
                  "relative rounded-[6px] ring-2 ring-background transition-[translate,opacity,scale] duration-150 ease-out hover:z-10 active:scale-[0.94] motion-reduce:transition-none [@media(hover:hover)_and_(pointer:fine)]:hover:-translate-y-0.5",
                  focusRing,
                  pressed && "z-10 ring-foreground",
                  people.length && !pressed && "opacity-40 hover:opacity-100",
                )}
              >
                <Face person={p} className="size-6 rounded-[6px] text-[9.5px]" />
              </button>
            );
          })}
        </fieldset>
      </div>

      {/* A pointer convenience: pressing the bar's empty space focuses its input, the keyboard path. */}
      <div
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) {
            e.preventDefault();
            text.current?.focus();
          }
        }}
        className="flex min-h-10 cursor-text flex-wrap items-center gap-1.5 rounded-xl border border-border bg-background px-2 py-1.5 transition-[border-color,box-shadow] duration-150 focus-within:border-tone-blue-solid focus-within:ring-[3px] focus-within:ring-tone-blue-solid/15"
      >
        <Sparkle className="mx-1 size-4 shrink-0 text-tone-violet-solid" aria-hidden="true" />
        {active.map((f) => {
          const picked = filters[f] as readonly string[];
          const only = FACETS[f].options.find((o) => o.value === picked[0]);
          return (
            <span
              key={f}
              className={cn(
                "inline-flex h-7 shrink-0 items-stretch gap-px overflow-hidden rounded-md text-[13.5px]",
                chipIn,
              )}
            >
              <span className={cn(seg, "gap-1.5 [&_svg]:size-3.5")}>
                {FACETS[f].icon}
                {FACETS[f].label}
              </span>
              <span className={cn(seg, "font-mono text-[12.5px] text-muted-foreground")}>
                {picked.length > 1 ? "is any of" : "is"}
              </span>
              <button
                type="button"
                aria-label={`Change ${FACETS[f].label.toLowerCase()} filter`}
                onClick={(e) => show(e.currentTarget.parentElement, f)}
                className={cn(
                  seg,
                  "gap-1.5 transition-colors duration-150 hover:bg-foreground/[0.1] active:bg-foreground/[0.14] [&_svg]:size-3.5",
                  focusRing,
                )}
              >
                {picked.length > 1 ? (
                  `${picked.length} ${FACETS[f].plural}`
                ) : (
                  <>
                    {only?.icon}
                    {only?.label}
                  </>
                )}
              </button>
              <Remove label={FACETS[f].label} onRemove={() => onChange({ ...filters, [f]: [] })} />
            </span>
          );
        })}
        {relations.map((r) => (
          <span
            key={r}
            className={cn(
              "inline-flex h-7 shrink-0 items-stretch gap-px overflow-hidden rounded-md text-[13.5px]",
              chipIn,
            )}
          >
            <span className={cn(seg, "gap-1.5 [&_svg]:size-3.5")}>
              {RELATIONS[r].icon}
              {RELATIONS[r].chip}
            </span>
            <Remove label={RELATIONS[r].chip} onRemove={() => onChange({ ...filters, [r]: false })} />
          </span>
        ))}
        <input
          ref={text}
          value={filters.query}
          onChange={(e) => onChange({ ...filters, query: e.target.value })}
          onFocus={(e) => !filters.query && !open && Date.now() - closedAt.current > 400 && show(e.currentTarget, null)}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !filters.query) popLast();
            if (e.key === "ArrowDown" && !open) show(e.currentTarget, null);
          }}
          placeholder={active.length || relations.length ? "" : "Filter tasks…"}
          aria-label="Filter tasks by title"
          autoComplete="off"
          spellCheck={false}
          className="h-7 min-w-24 flex-1 bg-transparent px-1 text-base outline-none placeholder:text-muted-foreground md:text-[13.5px]"
        />
      </div>
    </div>
  );
}
