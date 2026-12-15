"use client";

import { type ReactNode, useId, useRef, useState } from "react";

import {
  Building,
  Check,
  CircleUser,
  ClipboardCheck,
  Clock,
  ListFilter,
  Search,
  Sparkle,
  Tag,
  X,
} from "@keyline-icons/react";
import { cn } from "cn";

import { Face, focusRing, outlineButton, popup } from "@/app/(main)/dashboard/_components/page-chrome";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CONTACT_STAGE, CONTACT_STAGES, LABELS, TEAM } from "@/data/crm";

import { COMPANIES, type Filters, QUIET_DAYS } from "./contacts-data";

/*
 * The Issue Tracker's filter bar, for contacts: Filter opens a two-step picker (fields, then
 * that field's values as checkboxes), owner faces filter in one press, and the bar holds each
 * filter as a segmented chip [field │ operator │ value │ ×] beside a free-text search.
 */

type Facet = "stage" | "owner" | "company" | "label";
type Toggle = "tasks" | "quiet";
type Option = { value: string; label: string; icon: ReactNode };

const glyph = "size-4 shrink-0 text-foreground/80";

/** A 6–8px dot centred in a 16px box, so dots line up with the glyphs beside them. */
export function Dot({ className }: { readonly className: string }) {
  return (
    <span aria-hidden="true" className="grid size-4 shrink-0 place-items-center">
      <span className={cn("size-2 rounded-full", className)} />
    </span>
  );
}

/** An account as a neutral 16px tile with its initial; only people, stages and labels carry colour. */
export function CompanyTile({ name, className }: { readonly name: string; readonly className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-4 shrink-0 place-items-center rounded-[4px] bg-foreground/[0.08] font-semibold text-[9px] text-foreground/75",
        className,
      )}
    >
      {name[0]}
    </span>
  );
}

const FACETS: Record<Facet, { label: string; plural: string; icon: ReactNode; options: Option[] }> = {
  stage: {
    label: "Stage",
    plural: "stages",
    icon: <Dot className="bg-foreground/50" />,
    options: CONTACT_STAGES.map((s) => ({
      value: s,
      label: CONTACT_STAGE[s].label,
      icon: <Dot className={CONTACT_STAGE[s].dot} />,
    })),
  },
  owner: {
    label: "Owner",
    plural: "people",
    icon: <CircleUser className={glyph} aria-hidden="true" />,
    options: TEAM.map((p) => ({ value: p.id, label: p.name, icon: <Face person={p} /> })),
  },
  company: {
    label: "Company",
    plural: "companies",
    icon: <Building className={glyph} aria-hidden="true" />,
    options: COMPANIES.map((c) => ({ value: c.id, label: c.name, icon: <CompanyTile name={c.name} /> })),
  },
  label: {
    label: "Label",
    plural: "labels",
    icon: <Tag className={glyph} aria-hidden="true" />,
    options: LABELS.map((l) => ({ value: l.id, label: l.name, icon: <Dot className={cn("size-1.5", l.dot)} /> })),
  },
};
const ORDER: Facet[] = ["stage", "owner", "company", "label"];

const TOGGLES: Record<Toggle, { label: string; chip: string; icon: ReactNode }> = {
  tasks: {
    label: "Has open tasks",
    chip: "Has open tasks",
    icon: <ClipboardCheck className="size-4 shrink-0 text-foreground" aria-hidden="true" />,
  },
  quiet: {
    label: `Quiet for ${QUIET_DAYS}+ days`,
    chip: `Quiet ${QUIET_DAYS}+ days`,
    icon: <Clock className="size-4 shrink-0 text-foreground" aria-hidden="true" />,
  },
};
const TOGGLE_ORDER: Toggle[] = ["tasks", "quiet"];

/** The checklist box in multi-pick menus: blue and checked, or an empty ring. */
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
          on ? "scale-100 opacity-100" : "scale-50 opacity-0",
        )}
        strokeWidth={3}
      />
    </span>
  );
}

type Row = { key: string; label: string; icon: ReactNode; checked?: boolean; run: () => void; divide?: boolean };

/*
 * The picker: one popover, two steps. Fields first ("Filter…"), then the chosen field's
 * values as checkboxes. Arrow keys move, Enter picks, Backspace in an empty search steps
 * back; text that matches no field becomes a search. Each step slides in from its side.
 */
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

  const facetRows = (f: Facet): Row[] =>
    FACETS[f].options
      .filter((o) => match(o.label))
      .map((o) => {
        const picked = filters[f] as readonly string[];
        const on = picked.includes(o.value);
        return {
          key: o.value,
          label: o.label,
          icon: o.icon,
          checked: on,
          run: () => onChange({ ...filters, [f]: on ? picked.filter((v) => v !== o.value) : [...picked, o.value] }),
        };
      });

  const fieldRows: Row[] = [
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
    ...TOGGLE_ORDER.filter((t) => match(TOGGLES[t].label)).map((t, i) => ({
      key: t,
      label: TOGGLES[t].label,
      icon: TOGGLES[t].icon,
      checked: filters[t],
      divide: i === 0,
      run: () => {
        onChange({ ...filters, [t]: !filters[t] });
        close();
      },
    })),
    ...(q.trim()
      ? [
          {
            key: "text",
            label: `Search contacts for “${q.trim()}”`,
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
  const rows = facet ? facetRows(facet) : fieldRows;
  const at = Math.min(hi, rows.length - 1);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && rows.length) {
      e.preventDefault();
      setHi((h) => (Math.min(h, rows.length - 1) + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length);
    }
    if ((e.key === "Home" || e.key === "End") && rows.length) {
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
          // biome-ignore lint/a11y/noAutofocus: the picker opens to type into, as in the Issue Tracker.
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
          // biome-ignore lint/a11y/useKeyWithClickEvents: keys are handled by the combobox input (aria-activedescendant).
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
              "flex h-8 shrink-0 cursor-default select-none items-center gap-2.5 rounded-lg px-2 text-[13.5px] transition-colors duration-75",
              i === at && "bg-foreground/[0.06]",
              r.divide &&
                i > 0 &&
                "relative mt-2 before:absolute before:inset-x-1 before:-top-1 before:h-px before:bg-border/70",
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

const seg = "flex items-center bg-foreground/[0.055] px-2";
const chipIn =
  "transition-[opacity,scale] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] starting:scale-95 starting:opacity-0 motion-reduce:transition-none";
const chip = cn("inline-flex h-7 shrink-0 items-stretch gap-px overflow-hidden rounded-md text-[13.5px]", chipIn);

function Remove({ label, onRemove }: { readonly label: string; readonly onRemove: () => void }) {
  return (
    <button
      type="button"
      aria-label={`Remove ${label} filter`}
      onClick={onRemove}
      className={cn(
        "grid w-7 place-items-center bg-foreground/[0.055] text-foreground/70 transition-[background-color,color] duration-150 ease-out hover:bg-foreground/[0.1] hover:text-foreground focus-visible:ring-inset active:bg-foreground/[0.14] motion-reduce:transition-none [&>svg]:transition-transform [&>svg]:duration-100 active:[&>svg]:scale-[0.85]",
        focusRing,
      )}
    >
      <X className="size-3.5" aria-hidden="true" />
    </button>
  );
}

/**
 * The filter toolbar: Filter (opens the picker), quick filters by owner, and the bar where
 * filters live as chips and free text searches names, titles, companies and emails. Pressing
 * the empty bar (or ArrowDown in it) opens the picker under the caret; Backspace there removes the last chip.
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
  const active = ORDER.filter((f) => filters[f].length);
  const toggles = TOGGLE_ORDER.filter((t) => filters[t]);
  const owners = filters.owner;

  const show = (at: HTMLElement | null, step: Facet | null) => {
    setAnchor(at);
    setFacet(step);
    setOpen(true);
  };
  const popLast = () => {
    const t = toggles.at(-1);
    if (t) return onChange({ ...filters, [t]: false });
    const f = active.at(-1);
    if (f) onChange({ ...filters, [f]: [] });
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2.5">
        <Popover open={open} onOpenChange={(next: boolean) => setOpen(next)}>
          <PopoverTrigger
            onClick={() => {
              setAnchor(null);
              setFacet(null);
            }}
            className={outlineButton}
          >
            <ListFilter aria-hidden="true" />
            Filter
          </PopoverTrigger>
          <PopoverContent
            anchor={anchor ?? undefined}
            align="start"
            sideOffset={6}
            className={cn(
              popup,
              "w-64 gap-0 overflow-hidden rounded-xl p-0 ring-foreground/[0.08] transition-[opacity,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-ending-style:scale-[0.97] data-starting-style:scale-[0.97] data-closed:animate-none data-open:animate-none data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none",
            )}
          >
            {open ? (
              <Picker
                key={`${facet}-${anchor ? "a" : "t"}`}
                facet={facet}
                setFacet={setFacet}
                filters={filters}
                onChange={onChange}
                close={() => setOpen(false)}
              />
            ) : null}
          </PopoverContent>
        </Popover>

        {/* Quick filter: press a face to show only that person's contacts. */}
        <fieldset aria-label="Filter by owner" className="flex items-center -space-x-0.5">
          {TEAM.slice(0, 4).map((p) => {
            const pressed = owners.includes(p.id);
            return (
              <button
                type="button"
                key={p.id}
                aria-pressed={pressed}
                aria-label={p.name}
                title={p.name}
                onClick={() =>
                  onChange({ ...filters, owner: pressed ? owners.filter((o) => o !== p.id) : [...owners, p.id] })
                }
                className={cn(
                  "relative rounded-[6px] ring-2 ring-background transition-[translate,opacity,scale] duration-150 ease-out before:absolute before:-inset-1 hover:z-10 active:scale-[0.94] motion-reduce:transition-none [@media(hover:hover)_and_(pointer:fine)]:hover:-translate-y-0.5",
                  focusRing,
                  pressed && "z-10 ring-foreground",
                  owners.length && !pressed && "opacity-40 hover:opacity-100",
                )}
              >
                <Face person={p} className="size-6 rounded-[6px] text-[9.5px]" />
              </button>
            );
          })}
        </fieldset>
      </div>

      <div
        // Pressing the empty bar opens the picker under the caret. Pointer only: opening on focus
        // trapped Tab, since leaving the picker hands focus back to the bar.
        onPointerDown={(e) => {
          const onBar = e.target === e.currentTarget;
          if (!onBar && e.target !== text.current) return;
          const opening = !filters.query && !open;
          // Keep the press from moving focus itself, or it pulls focus out of the picker it opens.
          if (onBar || opening) {
            e.preventDefault();
            text.current?.focus();
          }
          if (opening) show(text.current, null);
        }}
        className="flex min-h-10 cursor-text flex-wrap items-center gap-1.5 rounded-[10px] border border-border bg-background px-2 py-1.5 transition-[border-color,box-shadow] duration-150 focus-within:border-tone-blue-solid focus-within:ring-[3px] focus-within:ring-tone-blue-solid/15 motion-reduce:transition-none"
      >
        <Sparkle className="mx-1 size-4 shrink-0 text-tone-violet-solid" aria-hidden="true" />
        {active.map((f) => {
          const picked = filters[f] as readonly string[];
          const only = FACETS[f].options.find((o) => o.value === picked[0]);
          return (
            <span key={f} className={chip}>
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
                  "gap-1.5 transition-colors duration-150 hover:bg-foreground/[0.1] focus-visible:ring-inset active:bg-foreground/[0.14] [&_svg]:size-3.5",
                  focusRing,
                )}
              >
                {picked.length > 1 ? (
                  `${picked.length} ${FACETS[f].plural}`
                ) : (
                  <>
                    {only?.icon}
                    <span className="max-w-40 truncate">{only?.label}</span>
                  </>
                )}
              </button>
              <Remove label={FACETS[f].label} onRemove={() => onChange({ ...filters, [f]: [] })} />
            </span>
          );
        })}
        {toggles.map((t) => (
          <span key={t} className={chip}>
            <span className={cn(seg, "gap-1.5 [&_svg]:size-3.5")}>
              {TOGGLES[t].icon}
              {TOGGLES[t].chip}
            </span>
            <Remove label={TOGGLES[t].chip} onRemove={() => onChange({ ...filters, [t]: false })} />
          </span>
        ))}
        <input
          ref={text}
          type="search"
          value={filters.query}
          onChange={(e) => onChange({ ...filters, query: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !filters.query) popLast();
            if (e.key === "ArrowDown" && !open) show(e.currentTarget, null);
          }}
          placeholder={active.length || toggles.length ? "" : "Search or filter contacts…"}
          aria-label="Search contacts"
          autoComplete="off"
          spellCheck={false}
          className="h-7 min-w-24 flex-1 bg-transparent px-1 text-base outline-none placeholder:text-muted-foreground md:text-[13.5px] [&::-webkit-search-cancel-button]:hidden"
        />
      </div>
    </div>
  );
}
