"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import Link from "next/link";

import { Check, Copy, Link as LinkIcon, X } from "@keyline-icons/react";
import { cn } from "cn";

import { Face, focusRing, propertyRow, StatusIcon } from "@/app/(main)/dashboard/_components/page-chrome";
import { CONTACT_STAGE, personOf } from "@/data/crm";
import { formatDate } from "@/lib/utils";

import { Activity, type ActivityEvent } from "./activity";
import { OwnerMenu, StageMenu, Tag, TagsMenu, type Update } from "./contact-list";
import { type Contact, companyOf, daysAhead, TASKS } from "./contacts-data";
import { CompanyTile, Dot } from "./filters";

const label = "text-[12.5px] text-muted-foreground";
const headerButton = cn(
  "grid size-7 place-items-center rounded-md text-muted-foreground transition-[background-color,color,scale] duration-150 hover:bg-foreground/[0.05] hover:text-foreground active:scale-[0.92] motion-reduce:transition-none",
  focusRing,
);
const link = cn("min-w-0 truncate rounded-sm underline-offset-2 hover:underline", focusRing);

function Property({ name, children }: { readonly name: string; readonly children: ReactNode }) {
  return (
    <div className={propertyRow}>
      <dt className={label}>{name}</dt>
      <dd className="flex min-w-0 flex-wrap items-center gap-1.5">{children}</dd>
    </div>
  );
}

/** Copies text and shows a check for a moment, so the press has an answer. */
function CopyButton({
  text,
  label: name,
  icon,
}: {
  readonly text: () => string;
  readonly label: string;
  readonly icon: ReactNode;
}) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const id = window.setTimeout(() => setDone(false), 1200);
    return () => window.clearTimeout(id);
  }, [done]);
  return (
    <button
      type="button"
      aria-label={done ? "Copied" : name}
      title={name}
      onClick={() => {
        navigator.clipboard?.writeText(text()).then(
          () => setDone(true),
          () => undefined,
        );
      }}
      className={headerButton}
    >
      {done ? <Check className="size-3.5 text-tone-green-solid" aria-hidden="true" /> : icon}
    </button>
  );
}

/**
 * One contact beside the list, the Issue Tracker's side panel: who they are, the properties
 * (stage, owner and tags change in place with the same menus as the rows), their open tasks,
 * and the activity feed with a note box.
 */
export function ContactDetail({
  contact,
  log,
  draft,
  onDraft,
  onUpdate,
  onNote,
  onClose,
}: {
  readonly contact: Contact;
  readonly log: readonly ActivityEvent[];
  readonly draft: string;
  readonly onDraft: (text: string) => void;
  readonly onUpdate: Update;
  readonly onNote: (text: string) => void;
  readonly onClose: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  // Focus moves into the panel when it opens or shows someone else; closing hands it back to their row.
  // biome-ignore lint/correctness/useExhaustiveDependencies: refocus only when the contact changes.
  useEffect(() => panel.current?.focus({ preventScroll: true }), [contact.id]);
  const owner = personOf(contact.owner);
  const company = companyOf(contact.company);
  const tasks = contact.tasks.flatMap((id) => {
    const task = TASKS[id];
    return task ? [{ id, ...task }] : [];
  });

  return (
    <article ref={panel} tabIndex={-1} aria-labelledby="contact-title" className="flex h-full flex-col outline-none">
      <header className="flex h-12 shrink-0 items-center gap-1 border-border/60 border-b ps-5 pe-2">
        <span className={cn(label, "flex items-center gap-1.5")}>
          <Dot className={CONTACT_STAGE[contact.stage].dot} />
          {CONTACT_STAGE[contact.stage].label}
        </span>
        <span className="ms-auto" />
        <CopyButton
          text={() => contact.email}
          label="Copy email"
          icon={<Copy className="size-3.5" aria-hidden="true" />}
        />
        <CopyButton
          text={() => window.location.href}
          label="Copy link"
          icon={<LinkIcon className="size-3.5" aria-hidden="true" />}
        />
        <button type="button" aria-label="Close contact" onClick={onClose} className={headerButton}>
          <X className="size-4" aria-hidden="true" />
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 py-5">
        <div className="flex items-center gap-3">
          <Face person={contact} className="size-12 rounded-[10px] text-[15px]" />
          <div className="min-w-0">
            <h2 id="contact-title" className="truncate font-medium text-[18px] leading-6 tracking-[-0.015em]">
              {contact.name}
            </h2>
            <p className="truncate text-[13.5px] text-muted-foreground">
              {contact.title} at {company.name}
            </p>
          </div>
        </div>

        <dl className="flex flex-col gap-0.5 border-border/60 border-y py-3">
          <Property name="Stage">
            <StageMenu contact={contact} onChange={(stage) => onUpdate(contact.id, { stage })} />
            {CONTACT_STAGE[contact.stage].label.replace(/s$/, "")}
          </Property>
          <Property name="Owner">
            <OwnerMenu contact={contact} onChange={(next) => onUpdate(contact.id, { owner: next })} />
            <span className="truncate">{owner?.name}</span>
          </Property>
          <Property name="Email">
            <a href={`mailto:${contact.email}`} className={link}>
              {contact.email}
            </a>
          </Property>
          <Property name="Phone">
            <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className={cn(link, "tabular-nums")}>
              {contact.phone}
            </a>
          </Property>
          <Property name="Location">
            <span className="truncate">{contact.location}</span>
          </Property>
          <Property name="Company">
            <CompanyTile name={company.name} />
            <span className="truncate">{company.name}</span>
          </Property>
          <Property name="Tags">
            {contact.labels.map((l) => (
              <Tag key={l} id={l} />
            ))}
            {contact.labels.length ? null : <span className="text-muted-foreground">None</span>}
            <TagsMenu contact={contact} onChange={(labels) => onUpdate(contact.id, { labels })} />
          </Property>
        </dl>

        <section aria-labelledby="open-tasks" className="flex flex-col gap-1">
          <h3 id="open-tasks" className={cn(label, "flex items-baseline justify-between px-1.5")}>
            Open tasks
            <span className="font-mono text-[11px] tabular-nums">{tasks.length}</span>
          </h3>
          {tasks.length ? (
            tasks.map((t) => (
              <Link
                key={t.id}
                href={`/dashboard/tasks?task=${t.id}`}
                className={cn(
                  "flex h-8 w-full items-center gap-2 rounded-md px-1.5 text-[13px] transition-[background-color,scale] duration-150 ease-out hover:bg-foreground/[0.04] active:scale-[0.98] motion-reduce:transition-none",
                  focusRing,
                )}
              >
                <StatusIcon status={t.status} />
                <span className="min-w-0 flex-1 truncate">{t.title}</span>
                <span className="whitespace-nowrap font-mono text-[11px] text-muted-foreground tabular-nums">
                  {t.due === 0 ? "Today" : formatDate(daysAhead(t.due))}
                </span>
              </Link>
            ))
          ) : (
            <p className="truncate px-1.5 text-[13px] text-muted-foreground">
              Nothing open with {contact.name.split(" ")[0]}.
            </p>
          )}
        </section>

        <Activity contact={contact} log={log} draft={draft} onDraft={onDraft} onNote={onNote} />
      </div>
    </article>
  );
}
