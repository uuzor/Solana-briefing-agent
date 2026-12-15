"use client";

import { type KeyboardEvent, type ReactNode, useState } from "react";

import {
  ArrowUpDown,
  ChevronDown,
  CircleUser,
  FileText,
  MessageSquare,
  Search,
  SquareCheck,
  Tag,
  X,
} from "@keyline-icons/react";
import { cn } from "cn";

import {
  arrive,
  Face,
  Fold,
  focusRing,
  LabelChip,
  menuCheck,
  tag,
} from "@/app/(main)/dashboard/_components/page-chrome";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDate } from "@/lib/utils";

import {
  AUTHORS,
  authorOf,
  daysAgo,
  excerptOf,
  type Filters,
  NOTE_TAGS,
  type Note,
  SECTION,
  SECTIONS,
  type Section,
  SORTS,
  type SortId,
  sectionOf,
  tagOf,
  titleOf,
} from "./notes-data";
import { Checkmark, menuRow, menuSurface, sectionIcon } from "./notes-ui";

/* ------------------------------------------------------------------ Toolbar */

type Facet = "tags" | "authors";
type Option = { readonly value: string; readonly label: string; readonly icon: ReactNode };

const glyph = "size-3.5 shrink-0 text-foreground/80";
const FACETS: Record<Facet, { label: string; plural: string; icon: ReactNode; options: readonly Option[] }> = {
  tags: {
    label: "Tag",
    plural: "tags",
    icon: <Tag className={glyph} aria-hidden="true" />,
    options: NOTE_TAGS.map((t) => ({
      value: t.id,
      label: t.name,
      icon: <span className={cn("mx-[5px] size-1.5 rounded-full", t.dot)} aria-hidden="true" />,
    })),
  },
  authors: {
    label: "Author",
    plural: "people",
    icon: <CircleUser className={glyph} aria-hidden="true" />,
    options: AUTHORS.map((p) => ({ value: p.id, label: p.name, icon: <Face person={p} /> })),
  },
};

/** One segment of a filter chip; segments join on hairlines of the sheet's own white. */
const seg = "flex items-center gap-1.5 bg-foreground/[0.055] px-2";
/** Multi-pick rows: our Checkmark leads, the stock indicator hides. */
const pickRow = cn(menuRow, "gap-2.5 py-1.5 ps-2 pe-3 text-[13.5px] [&>span:first-child]:hidden");

/**
 * A filter as the Issue Tracker draws it: a plain chip until something is picked, then a
 * segmented capsule (field │ operator │ value │ ×). The trigger never unmounts, so the
 * menu stays open while you tick several values.
 */
function FacetChip({
  facet,
  picked,
  onChange,
}: {
  readonly facet: Facet;
  readonly picked: readonly string[];
  readonly onChange: (next: string[]) => void;
}) {
  const f = FACETS[facet];
  const only = f.options.find((o) => o.value === picked[0]);
  const names = f.options.filter((o) => picked.includes(o.value)).map((o) => o.label);
  return (
    <span className="inline-flex h-7 shrink-0 items-stretch gap-px overflow-hidden rounded-md text-[13.5px]">
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={
            picked.length ? `${f.label} is ${names.join(", ")}. Change` : `Filter by ${f.label.toLowerCase()}`
          }
          className={cn(
            "group/chip flex items-stretch gap-px transition-[scale] duration-150 ease-out active:scale-[0.97] motion-reduce:transition-none [&>span]:transition-colors [&>span]:duration-150 hover:[&>span]:bg-foreground/[0.09] aria-expanded:[&>span]:bg-foreground/[0.09]",
            // The capsule clips its children, so the ring draws inside the trigger.
            focusRing,
            "focus-visible:ring-inset",
          )}
        >
          <span className={seg}>
            {f.icon}
            {f.label}
            {picked.length ? null : (
              <ChevronDown
                className="size-3.5 text-foreground/60 transition-transform duration-200 ease-out group-aria-expanded/chip:rotate-180 motion-reduce:transition-none"
                aria-hidden="true"
              />
            )}
          </span>
          {picked.length ? (
            <>
              <span className={cn(seg, "font-mono text-[12.5px] text-muted-foreground")}>
                {picked.length > 1 ? "is any of" : "is"}
              </span>
              <span className={cn(seg, "max-w-36")}>
                {picked.length > 1 ? (
                  <span className="tabular-nums">{`${picked.length} ${f.plural}`}</span>
                ) : (
                  <>
                    <span className="flex shrink-0 items-center [&>span]:size-4">{only?.icon}</span>
                    <span className="truncate">{only?.label}</span>
                  </>
                )}
              </span>
            </>
          ) : null}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className={cn(menuSurface, "w-56")}>
          {f.options.map((o) => {
            const on = picked.includes(o.value);
            return (
              <DropdownMenuCheckboxItem
                key={o.value}
                checked={on}
                onCheckedChange={(next) => onChange(next ? [...picked, o.value] : picked.filter((v) => v !== o.value))}
                className={pickRow}
              >
                <Checkmark on={on} />
                {o.icon}
                <span className="truncate">{o.label}</span>
              </DropdownMenuCheckboxItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      {picked.length ? (
        <button
          type="button"
          aria-label={`Remove ${f.label.toLowerCase()} filter`}
          onClick={() => onChange([])}
          className={cn(
            "grid w-8 place-items-center bg-foreground/[0.055] text-foreground/70 transition-colors duration-150 hover:bg-foreground/[0.1] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:bg-foreground/[0.14]",
          )}
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </span>
  );
}

/** Search, then the Tag and Author filters, with the sort at the end of the row. */
export function NotesToolbar({
  filters,
  onFilters,
  sort,
  onSort,
}: {
  readonly filters: Filters;
  readonly onFilters: (next: Filters) => void;
  readonly sort: SortId;
  readonly onSort: (next: SortId) => void;
}) {
  const sortLabel = SORTS.find((s) => s.id === sort)?.label;
  return (
    <div className="@container/bar flex flex-col gap-2.5">
      <div className="flex h-9 items-center gap-2 rounded-[10px] border border-border bg-background ps-2.5 pe-1.5 transition-[border-color,box-shadow] duration-150 focus-within:border-tone-blue-solid focus-within:ring-[3px] focus-within:ring-tone-blue-solid/15 motion-reduce:transition-none">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          type="search"
          value={filters.query}
          onChange={(e) => onFilters({ ...filters, query: e.target.value })}
          onKeyDown={(e) => {
            if (e.key !== "Escape" || !filters.query) return;
            e.preventDefault();
            onFilters({ ...filters, query: "" });
          }}
          placeholder="Search notes…"
          aria-label="Search notes"
          autoComplete="off"
          spellCheck={false}
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-[13.5px] [&::-webkit-search-cancel-button]:hidden"
        />
        {filters.query ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => onFilters({ ...filters, query: "" })}
            className={cn(
              "relative grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground transition-[background-color,color,scale] duration-150 ease-out before:absolute before:-inset-1 hover:bg-foreground/[0.06] hover:text-foreground active:scale-90 motion-reduce:transition-none",
              focusRing,
            )}
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Filters wrap among themselves; the sort holds the row's end and drops its label when the pane is narrow. */}
      <div className="flex items-start gap-1.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <FacetChip
            facet="tags"
            picked={filters.tags}
            onChange={(next) =>
              onFilters({ ...filters, tags: NOTE_TAGS.map((t) => t.id).filter((id) => next.includes(id)) })
            }
          />
          <FacetChip
            facet="authors"
            picked={filters.authors}
            onChange={(authors) => onFilters({ ...filters, authors })}
          />
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Sort by ${sortLabel?.toLowerCase()}`}
            className={cn(
              "flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[13px] text-muted-foreground transition-[background-color,color,scale] duration-150 ease-out hover:bg-foreground/[0.055] hover:text-foreground active:scale-[0.97] aria-expanded:bg-foreground/[0.055] aria-expanded:text-foreground motion-reduce:transition-none",
              focusRing,
            )}
          >
            <ArrowUpDown className="size-3.5" aria-hidden="true" />
            {/* Picked filters grow into capsules; the sort gives them its label's room. */}
            <span className={filters.tags.length || filters.authors.length ? "sr-only" : "@max-[20rem]/bar:sr-only"}>
              {sortLabel}
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className={cn(menuSurface, "w-44")}>
            <DropdownMenuRadioGroup
              value={sort}
              onValueChange={(next) => {
                const picked = SORTS.find((s) => s.id === next);
                if (picked) onSort(picked.id);
              }}
            >
              {SORTS.map((s) => (
                <DropdownMenuRadioItem key={s.id} value={s.id} closeOnClick className={cn(menuCheck, menuRow)}>
                  {s.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------------- List */

/** Today reads as a time, anything older as a date. */
const stamp = (d: Date) => (daysAgo(d) === 0 ? formatDate(d, "time") : formatDate(d));

function Row({
  note,
  open,
  fallback,
  flash,
  tabStop,
  animate,
  onOpen,
}: {
  readonly note: Note;
  readonly open: boolean;
  readonly fallback: boolean;
  readonly flash: boolean;
  readonly tabStop: boolean;
  readonly animate: boolean;
  readonly onOpen: (id: string) => void;
}) {
  const author = authorOf(note.author);
  const done = note.checklist.filter((c) => c.done).length;
  return (
    <li className={cn(animate && arrive)}>
      <a
        href={`?note=${note.id}`}
        data-note-row={note.id}
        tabIndex={tabStop ? 0 : -1}
        aria-current={open ? "true" : undefined}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault();
          onOpen(note.id);
        }}
        className={cn(
          "group/row flex items-start gap-2.5 border-border/60 border-b py-2.5 pe-4 outline-none transition-colors duration-200 hover:bg-foreground/[0.04] focus-visible:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:bg-foreground/[0.06] sm:pe-6",
          open && "bg-foreground/[0.04]",
          // With nothing in the URL the reader shows the first note from lg; mark its row there only.
          fallback && "lg:bg-foreground/[0.04]",
          // A row that just moved (pinned, unpinned, restored) tints, then fades back so the eye can follow.
          flash && "bg-tone-blue-solid/10 duration-0",
        )}
      >
        <span className="grid size-6 shrink-0 select-none place-items-center">
          <FileText className="size-4 text-muted-foreground" aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1 py-0.5">
          <span className="flex items-baseline gap-3">
            <span
              className={cn(
                "min-w-0 flex-1 truncate text-[14px] leading-5",
                !note.title.trim() && "text-muted-foreground",
              )}
            >
              {titleOf(note)}
            </span>
            <time
              dateTime={note.updated.toISOString()}
              className="shrink-0 whitespace-nowrap text-[12.5px] text-muted-foreground tabular-nums"
            >
              {stamp(note.updated)}
            </time>
          </span>
          <span className="truncate text-[13px] text-muted-foreground leading-5">{excerptOf(note)}</span>
          <span className="flex items-center gap-2 pt-1">
            {/* Tags wrap onto a hidden second line, so a narrow pane drops whole chips instead of clipping one. */}
            <span className="flex h-6 min-w-0 flex-1 flex-wrap items-center gap-1.5 overflow-hidden">
              {note.tags.map((t) => (
                <LabelChip key={t} name={tagOf(t).name} dot={tagOf(t).dot} />
              ))}
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
              {note.checklist.length ? (
                <span className={cn(tag, "bg-transparent px-0.5 text-muted-foreground tabular-nums")}>
                  <SquareCheck className="size-3.5" aria-hidden="true" />
                  <span className="sr-only">Checklist</span>
                  {done}/{note.checklist.length}
                </span>
              ) : null}
              {note.comments.length ? (
                <span className={cn(tag, "bg-transparent px-0.5 text-muted-foreground tabular-nums")}>
                  <MessageSquare className="size-3.5" aria-hidden="true" />
                  <span className="sr-only">Comments</span>
                  {note.comments.length}
                </span>
              ) : null}
            </span>
            {author ? (
              <>
                <span className="sr-only">by {author.name}</span>
                <Face person={author} />
              </>
            ) : null}
          </span>
        </span>
      </a>
    </li>
  );
}

const STEPS: Partial<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1, Home: -Infinity, End: Infinity };

/** Up/Down walk the rows and Home/End jump to the ends, so the list reads like a mailbox. */
function walkRows(e: KeyboardEvent<HTMLElement>) {
  const step = STEPS[e.key];
  if (step === undefined) return;
  const rows = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-note-row]")].filter(
    (r) => !r.closest("[inert]"),
  );
  const at = rows.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  e.preventDefault();
  rows[Math.max(0, Math.min(rows.length - 1, at + step))]?.focus();
}

/**
 * Notes grouped as Pinned, This week and Earlier. A section's pill folds it; rows sit on
 * hairlines that start at the content edge, as in the Issue Tracker. The rows are one Tab
 * stop (the open note); arrows move between them.
 */
export function NoteList({
  notes,
  openId,
  fallbackId,
  flashId,
  animate,
  onOpen,
}: {
  readonly notes: readonly Note[];
  readonly openId: string | null;
  readonly fallbackId?: string;
  readonly flashId: string | null;
  readonly animate: boolean;
  readonly onOpen: (id: string) => void;
}) {
  const [folded, setFolded] = useState<ReadonlySet<Section>>(() => new Set());
  const fold = (s: Section) =>
    setFolded((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });

  const reachable = notes.filter((n) => !folded.has(sectionOf(n)));
  const current = openId ?? fallbackId;
  const tabStop = reachable.some((n) => n.id === current)
    ? current
    : SECTIONS.flatMap((s) => reachable.filter((n) => sectionOf(n) === s))[0]?.id;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: arrow keys only move focus between the row links inside.
    <div className="flex flex-col pb-10 [--row-start:16px] sm:[--row-start:24px]" onKeyDown={walkRows}>
      {SECTIONS.map((section) => {
        const rows = notes.filter((n) => sectionOf(n) === section);
        if (!rows.length) return null;
        const isFolded = folded.has(section);
        return (
          <section
            key={section}
            aria-labelledby={`notes-${section}`}
            className={cn("flex flex-col pt-3", animate && arrive)}
          >
            <div className="flex items-center gap-2 ps-(--row-start) pe-4 pb-2">
              <button
                type="button"
                id={`notes-${section}`}
                aria-expanded={!isFolded}
                onClick={() => fold(section)}
                className={cn(
                  "flex h-8 select-none items-center gap-2 rounded-full ps-2.5 pe-3.5 font-medium text-[14px] text-foreground transition-[filter,scale] duration-150 ease-out active:scale-[0.97] motion-reduce:transition-none [@media(hover:hover)_and_(pointer:fine)]:hover:brightness-[0.97]",
                  SECTION[section].pill,
                  focusRing,
                )}
              >
                {sectionIcon(section)}
                {SECTION[section].label}
              </button>
              <span className="grid h-7 min-w-7 select-none place-items-center rounded-md bg-foreground/[0.06] px-1.5 text-[13.5px] text-muted-foreground tabular-nums">
                {rows.length}
              </span>
            </div>
            <Fold open={!isFolded}>
              <ul className="ms-(--row-start) border-border/60 border-t">
                {rows.map((note) => (
                  <Row
                    key={note.id}
                    note={note}
                    open={note.id === openId}
                    fallback={!openId && note.id === fallbackId}
                    flash={note.id === flashId}
                    tabStop={note.id === tabStop}
                    animate={animate}
                    onOpen={onOpen}
                  />
                ))}
              </ul>
            </Fold>
          </section>
        );
      })}
    </div>
  );
}
