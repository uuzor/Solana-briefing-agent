"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useSearchParams } from "next/navigation";

import { Plus } from "@keyline-icons/react";
import { cn } from "cn";

import { PAGE, PageTitle, primaryButton, sidePanel } from "@/app/(main)/dashboard/_components/page-chrome";
import { type ContactStage, ME } from "@/data/crm";

import type { ActivityEvent, Happening } from "./activity";
import { ContactDetail } from "./contact-detail";
import { ContactList, type Draft } from "./contact-list";
import {
  COMPANIES,
  CONTACTS,
  type Contact,
  emailFrom,
  type Filters,
  initialsOf,
  isCompany,
  isStage,
  matches,
  NO_FILTERS,
  phoneFrom,
  slugOf,
} from "./contacts-data";
import { FilterBar } from "./filters";

const edgeMask = "[mask-image:linear-gradient(to_bottom,black,transparent)]";
// ui-audit-ignore: the scroll-edge fade under the toolbar, not a surface.
const edgeFade = "absolute inset-x-0 top-0 h-6 bg-linear-to-b from-background to-transparent opacity-0";

/** Rewrites the query string in place; Next keeps useSearchParams in step with replaceState. */
function writeParams(patch: Record<string, string | null>) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(patch)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (url.href !== window.location.href) window.history.replaceState(null, "", url);
}

/** The URL holds a stage or company only while exactly one is picked, so the sidebar's links stay in step. */
const single = <T,>(values: readonly T[]) => (values.length === 1 ? String(values[0]) : null);

/** Applies a `?stage=` / `?company=` change from navigation; a value that already matches is left alone. */
function fromParam<K extends "stage" | "company">(f: Filters, key: K, value: Filters[K][number] | null): Filters {
  const now = f[key];
  if (value) return now.length === 1 && now[0] === value ? f : { ...f, [key]: [value] };
  return now.length === 1 ? { ...f, [key]: [] } : f;
}

function initialFilters(stage: string | null, company: string | null): Filters {
  return { ...NO_FILTERS, stage: isStage(stage) ? [stage] : [], company: isCompany(company) ? [company] : [] };
}

/**
 * Contacts in the Issue Tracker's shape: a title with the count and Add contact, the filter
 * bar, contacts grouped by stage, and the open contact in a side panel that slides in from
 * the end edge (beside the list from xl, over it below). The URL carries `?stage=`,
 * `?company=` and `?contact=`; `?new=1` opens the create row at the top of Leads.
 */
export function ContactsScreen() {
  return <ContactsBody params={useSearchParams()} />;
}

/** The screen itself; `params` is empty in the static shell and the real query once the URL is read. */
const EMPTY_QUERY = new URLSearchParams();

export function ContactsBody({
  params = EMPTY_QUERY,
}: {
  readonly params?: Pick<URLSearchParams, "get" | "has" | "toString">;
}) {
  const stageParam = params.get("stage");
  const companyParam = params.get("company");
  const contactParam = params.get("contact");
  const newParam = params.get("new");

  const [contacts, setContacts] = useState<Contact[]>(() => [...CONTACTS]);
  const [filters, setFilters] = useState<Filters>(() => initialFilters(stageParam, companyParam));
  const [selected, setSelected] = useState<string | null>(contactParam);
  const [leaving, setLeaving] = useState(false);
  const [adding, setAdding] = useState<ContactStage | null>(null);
  // Contacts you just added stay in view even if the filters wouldn't show them, until the filters change.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  // What you did here today (notes, moves, hand-offs), per contact, on top of their seeded history.
  const [log, setLog] = useState<Record<string, readonly ActivityEvent[]>>({});
  // Half-typed notes, per contact, so closing the panel never loses them.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [flash, setFlash] = useState<string | null>(null);
  // A panel restored from a deep link is simply there on load; it only slides when you open one.
  const [live, setLive] = useState(false);
  useEffect(() => setLive(true), []);
  const edge = useRef<HTMLDivElement>(null);
  const seq = useRef(0);

  // Navigation (the sidebar's Lists and Accounts, the top bar's New) drives the same state as the controls.
  useEffect(() => setFilters((f) => fromParam(f, "stage", isStage(stageParam) ? stageParam : null)), [stageParam]);
  useEffect(
    () => setFilters((f) => fromParam(f, "company", isCompany(companyParam) ? companyParam : null)),
    [companyParam],
  );
  useEffect(() => {
    setLeaving(false);
    setSelected(contactParam);
  }, [contactParam]);
  useEffect(() => {
    if (newParam !== "1") return;
    setAdding("lead");
    writeParams({ new: null });
  }, [newParam]);

  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), 900);
    return () => window.clearTimeout(id);
  }, [flash]);

  const open = contacts.find((c) => c.id === selected);
  const visible = contacts.filter((c) => fresh.has(c.id) || matches(c, filters));

  const filter = (next: Filters) => {
    setFresh(new Set());
    setFilters(next);
    writeParams({ stage: single(next.stage), company: single(next.company) });
  };

  const record = (id: string, what: Happening) => {
    seq.current += 1;
    const entry: ActivityEvent = { ...what, id: `mine-${seq.current}`, who: ME.id, daysAgo: 0 };
    setLog((all) => ({ ...all, [id]: [...(all[id] ?? []), entry] }));
  };

  const update = (id: string, patch: Partial<Contact>) => {
    const before = contacts.find((c) => c.id === id);
    setContacts((all) => all.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    if (patch.stage && patch.stage !== before?.stage) {
      setFlash(id);
      record(id, { kind: "stage", to: patch.stage });
    }
    if (patch.owner && patch.owner !== before?.owner) record(id, { kind: "owner", to: patch.owner });
  };

  const note = (id: string, text: string) => {
    record(id, { kind: "note", text });
    setContacts((all) => all.map((c) => (c.id === id ? { ...c, touched: 0 } : c)));
  };

  const add = (stage: ContactStage, draft: Draft) => {
    const name = draft.name.trim().replace(/\s+/g, " ");
    const base = slugOf(name) || "contact";
    let id = base;
    for (let n = 2; contacts.some((c) => c.id === id); n += 1) id = `${base}-${n}`;
    const created: Contact = {
      id,
      name,
      initials: initialsOf(name),
      tone: ME.tone,
      title: "New contact",
      company: draft.company || COMPANIES[0].id,
      email: emailFrom(draft.email) ?? `${id.replace(/-/g, "")}@example.com`,
      phone: phoneFrom(draft.phone) ?? "—",
      location: "—",
      stage,
      owner: ME.id,
      labels: [],
      touched: 0,
      since: 0,
      how: "email",
      tasks: [],
    };
    setContacts((all) => [created, ...all]);
    setFresh((f) => new Set(f).add(id));
    setFlash(id);
    record(id, { kind: "created" });
  };

  const openContact = (id: string) => {
    setLeaving(false);
    setSelected(id);
    writeParams({ contact: id });
  };

  // The panel slides out before it unmounts, so closing reads as the reverse of opening.
  // Focus that was in the panel goes back to the contact's row.
  const close = useCallback((id: string) => {
    setLeaving(true);
    window.setTimeout(() => {
      const focused = document.activeElement;
      const wasInside =
        !focused || focused === document.body || document.getElementById("contact-panel")?.contains(focused);
      setSelected(null);
      setLeaving(false);
      writeParams({ contact: null });
      if (wasInside) document.querySelector<HTMLElement>(`[data-row-link="${CSS.escape(id)}"]`)?.focus();
    }, 200);
  }, []);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      // Open menus and popovers take Escape first (they mark it handled); then it closes the panel.
      if (e.key === "Escape" && !e.defaultPrevented) close(selected);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, close]);

  // Scroll-edge softening under the toolbar: each layer fades in over the first 24px of scroll.
  const onScroll = (event: React.UIEvent<HTMLElement>) => {
    const opacity = String(Math.min(1, event.currentTarget.scrollTop / 24));
    for (const layer of edge.current?.querySelectorAll<HTMLElement>("[data-layer]") ?? [])
      layer.style.opacity = opacity;
  };

  return (
    <div className="relative flex h-full min-h-0 overflow-hidden">
      <div className="@container isolate flex min-w-0 flex-1 flex-col">
        <div className={cn(PAGE, "shrink-0 pb-1")}>
          <PageTitle
            title={
              <>
                Contacts <span className="ms-1 font-normal text-muted-foreground tabular-nums">{contacts.length}</span>
              </>
            }
            description="Everyone you sell to or with, grouped by stage."
            actions={
              <button type="button" onClick={() => setAdding("lead")} className={primaryButton}>
                <Plus aria-hidden="true" />
                Add contact
              </button>
            }
          />
          <div className="mt-6">
            <FilterBar filters={filters} onChange={filter} />
          </div>
        </div>

        <div className="relative min-h-0 flex-1">
          <section
            aria-label="Contacts by stage"
            onScroll={onScroll}
            className="h-full overflow-y-auto [scrollbar-gutter:stable]"
          >
            <ContactList
              visible={visible}
              flash={flash}
              selected={leaving ? null : selected}
              adding={adding}
              setAdding={setAdding}
              company={filters.company.length === 1 ? filters.company[0] : COMPANIES[0].id}
              query={filters.query}
              onClear={() => filter(NO_FILTERS)}
              onUpdate={update}
              onAdd={add}
              onOpen={openContact}
            />
          </section>
          <div ref={edge} aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-20 h-6">
            <div data-layer className={`absolute inset-x-0 top-0 h-6 opacity-0 backdrop-blur-[1px] ${edgeMask}`} />
            <div data-layer className={`absolute inset-x-0 top-0 h-4 opacity-0 backdrop-blur-[4px] ${edgeMask}`} />
            <div data-layer className={edgeFade} />
          </div>
        </div>
      </div>

      {open ? (
        <div
          id="contact-panel"
          className={cn(
            sidePanel,
            "z-30 shadow-[-12px_0_32px_-16px_rgb(0_0_0/0.18)] xl:shadow-none",
            !live && "transition-none",
            leaving && "translate-x-6 opacity-0 duration-200 ease-out rtl:-translate-x-6",
          )}
        >
          <ContactDetail
            contact={open}
            log={log[open.id] ?? []}
            draft={drafts[open.id] ?? ""}
            onDraft={(text) => setDrafts((all) => ({ ...all, [open.id]: text }))}
            onUpdate={update}
            onNote={(text) => note(open.id, text)}
            onClose={() => close(open.id)}
          />
        </div>
      ) : null}
    </div>
  );
}
