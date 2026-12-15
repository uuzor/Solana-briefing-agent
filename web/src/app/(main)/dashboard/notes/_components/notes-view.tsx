"use client";

import { useEffect, useRef, useState } from "react";

import { useSearchParams } from "next/navigation";

import { Plus } from "@keyline-icons/react";
import { cn } from "cn";
import { toast } from "sonner";

import {
  DRAWER,
  EmptyState,
  outlineButton,
  PageTitle,
  primaryButton,
} from "@/app/(main)/dashboard/_components/page-chrome";
import { DEMO_NOW } from "@/lib/demo-clock";

import { NoteList, NotesToolbar } from "./note-list";
import { type Draft, NO_DRAFT, NoteReader } from "./note-reader";
import {
  blankNote,
  type Filters,
  matches,
  NO_FILTERS,
  NOTES,
  type Note,
  SECTIONS,
  type SortId,
  sectionOf,
  sortNotes,
} from "./notes-data";
import { FadeScroll } from "./notes-ui";

/** Point the URL at a note (or none) without a server round trip; useSearchParams follows. */
function go(id: string | null) {
  const url = new URL(window.location.href);
  url.searchParams.delete("new");
  if (id) url.searchParams.set("note", id);
  else url.searchParams.delete("note");
  window.history.replaceState(null, "", `${url.pathname}${url.search}`);
}

const desktop = () => window.matchMedia("(min-width: 64rem)").matches;
const rowOf = (id: string) => document.querySelector<HTMLElement>(`[data-note-row="${id}"]`);

/**
 * Notes, two panes: the grouped list on the left and the open note as a document on the
 * right from lg. Below lg the reader replaces the list and slides in from the end edge.
 * `?note=<id>` opens a note; `?new=1` (the top bar's New → New note) creates one and
 * focuses its title. All edits live in client state, so drafts survive switching notes.
 */
export function NotesView() {
  return <NotesBody params={useSearchParams()} />;
}

/** The screen itself; `params` is empty in the static shell and the real query once the URL is read. */
const EMPTY_QUERY = new URLSearchParams();

export function NotesBody({
  params = EMPTY_QUERY,
}: {
  readonly params?: Pick<URLSearchParams, "get" | "has" | "toString">;
}) {
  const openParam = params.get("note");
  const wantsNew = params.get("new") === "1";

  const [notes, setNotes] = useState<readonly Note[]>(NOTES);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<SortId>("updated");
  // Notes you just made stay listed even if the filters would hide them, until the filters change.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  const [drafts, setDrafts] = useState<Readonly<Record<string, Draft>>>({});
  const [focusTitle, setFocusTitle] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  // Motion answers input: nothing fades or slides in on first paint, only after it.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const visible = sortNotes(
    notes.filter((n) => fresh.has(n.id) || matches(n, filters)),
    sort,
  );
  const ordered = SECTIONS.flatMap((s) => visible.filter((n) => sectionOf(n) === s));
  const open = notes.find((n) => n.id === openParam);
  const shown = open ?? ordered[0];

  // ?new=1 creates exactly once per visit to that URL (the ref survives Strict Mode's re-run).
  const created = useRef(false);
  useEffect(() => {
    if (!wantsNew) {
      created.current = false;
      return;
    }
    // biome-ignore lint/suspicious/noUnnecessaryConditions: the ref flips across Strict Mode's second run.
    if (created.current) return;
    created.current = true;
    const id = `note-${Date.now().toString(36)}`;
    setNotes((all) => [blankNote(id), ...all]);
    setFresh((f) => new Set(f).add(id));
    setFocusTitle(id);
    go(id);
  }, [wantsNew]);

  // The moved row's tint fades back after a beat.
  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), 900);
    return () => window.clearTimeout(id);
  }, [flash]);

  const filter = (next: Filters) => {
    setFresh(new Set());
    setFilters(next);
  };

  const openNote = (id: string) => {
    setFocusTitle(null);
    setLeaving(false);
    go(id);
    // Below lg the row disappears under the reader, so focus moves into it.
    if (!desktop()) requestAnimationFrame(() => document.getElementById("note-back")?.focus());
  };

  // The reader slides back out the way it came, then the list returns with focus on the note's row.
  const back = () => {
    const id = shown?.id;
    setLeaving(true);
    window.setTimeout(() => {
      setLeaving(false);
      go(null);
      if (id) requestAnimationFrame(() => rowOf(id)?.focus());
    }, 200);
  };

  const update = (id: string, patch: Partial<Note>, touch = true) => {
    setNotes((all) =>
      all.map((n) => (n.id === id ? { ...n, ...patch, ...(touch ? { updated: new Date(DEMO_NOW) } : {}) } : n)),
    );
    if (patch.pinned !== undefined) setFlash(id);
  };

  const remove = (note: Note) => {
    const at = notes.findIndex((n) => n.id === note.id);
    setNotes((all) => all.filter((n) => n.id !== note.id));
    if (openParam === note.id) go(null);
    // The dialog's trigger left with the note, so focus lands on the list's current row.
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-note-row][tabindex="0"]')?.focus());
    toast("Note deleted", {
      action: {
        label: "Undo",
        onClick: () => {
          setNotes((all) => [...all.slice(0, at), note, ...all.slice(at)]);
          setFlash(note.id);
          go(note.id);
        },
      },
    });
  };

  const newNote = (
    <button
      type="button"
      onClick={() => {
        const url = new URL(window.location.href);
        url.searchParams.set("new", "1");
        window.history.replaceState(null, "", `${url.pathname}${url.search}`);
      }}
      // In the narrow lg pane it folds to its glyph so it can share the title's line.
      className={cn(primaryButton, "@max-[19rem]/head:w-8 @max-[19rem]/head:justify-center @max-[19rem]/head:px-0")}
    >
      <Plus aria-hidden="true" />
      <span className="@max-[19rem]/head:sr-only">New note</span>
    </button>
  );

  const query = filters.query.trim();
  const listEmpty = notes.length ? (
    <EmptyState
      title={query ? `No notes match “${query}”` : "No notes match these filters"}
      description="Try another word, or clear the search and filters to see every note."
      className="wrap-break-word text-balance"
      action={
        <button type="button" onClick={() => filter(NO_FILTERS)} className={outlineButton}>
          {filters.tags.length || filters.authors.length ? "Clear filters" : "Clear search"}
        </button>
      }
    />
  ) : (
    <EmptyState
      title="No notes yet"
      description="Capture an agenda, a meeting summary or a checklist for the team."
      action={newNote}
    />
  );

  return (
    <div className="flex h-full min-h-0">
      <section
        aria-label="All notes"
        className={cn(
          "flex min-h-0 w-full flex-col lg:w-[20rem] lg:shrink-0 lg:border-border/60 lg:border-e xl:w-[24rem] 2xl:w-[26rem]",
          open && "max-lg:hidden",
        )}
      >
        <div className="@container/head shrink-0 px-4 pt-7 pb-2 sm:px-6">
          <PageTitle title="Notes" description="Agendas and checklists." actions={newNote} />
          <div className="mt-5">
            <NotesToolbar filters={filters} onFilters={filter} sort={sort} onSort={setSort} />
          </div>
        </div>
        <FadeScroll>
          {visible.length ? (
            <NoteList
              notes={visible}
              openId={open?.id ?? null}
              fallbackId={shown?.id}
              flashId={flash}
              animate={ready}
              onOpen={openNote}
            />
          ) : (
            listEmpty
          )}
        </FadeScroll>
      </section>

      <section
        aria-label="Note"
        className={cn(
          "min-w-0 flex-1 flex-col",
          open ? "flex" : "hidden lg:flex",
          ready &&
            "motion-reduce:transition-none max-lg:starting:translate-x-6 max-lg:starting:opacity-0 max-lg:transition-[translate,opacity] max-lg:duration-300 rtl:max-lg:starting:-translate-x-6",
          DRAWER,
          leaving &&
            "max-lg:translate-x-6 max-lg:opacity-0 max-lg:duration-200 max-lg:ease-out rtl:max-lg:-translate-x-6",
        )}
      >
        {shown ? (
          <NoteReader
            key={shown.id}
            note={shown}
            draft={drafts[shown.id] ?? NO_DRAFT}
            focusTitle={focusTitle === shown.id}
            onBack={back}
            onEscape={() => (desktop() ? rowOf(shown.id)?.focus() : back())}
            onDraft={(patch) =>
              setDrafts((all) => ({ ...all, [shown.id]: { ...(all[shown.id] ?? NO_DRAFT), ...patch } }))
            }
            onUpdate={(patch, touch) => update(shown.id, patch, touch)}
            onDelete={() => remove(shown)}
          />
        ) : (
          <EmptyState
            className="m-auto"
            title={notes.length ? "No note open" : "Nothing to read yet"}
            description={notes.length ? "Pick a note from the list, or start a new one." : "New notes open here."}
          />
        )}
      </section>
    </div>
  );
}
