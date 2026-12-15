"use client";

import { useEffect, useRef, useState } from "react";

import { Briefcase, Mail, MapPin, Phone, Plus, Sprout, UserCheck } from "@keyline-icons/react";
import { cn } from "cn";
import { format } from "date-fns";

import {
  arrive,
  EmptyState,
  Face,
  Fold,
  focusRing,
  LabelChip,
  menuCheck,
  outlineButton,
  popup,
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
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import {
  CONTACT_STAGE,
  CONTACT_STAGES,
  type ContactStage,
  LABELS,
  type LabelId,
  labelOf,
  personOf,
  TEAM,
} from "@/data/crm";

import {
  COMPANIES,
  type CompanyId,
  type Contact,
  companyOf,
  daysAgo,
  emailFrom,
  phoneFrom,
  touchedLabel,
} from "./contacts-data";
import { Checkmark, Dot } from "./filters";

/*
 * Contacts grouped by stage, in the Issue Tracker's list: a tinted pill folds each group,
 * + adds a contact there, and rows sit on hairlines that start at the content edge.
 * Stage, owner and tags change in place; a stage change moves the row to its new group,
 * where it fades in with a brief tint so the eye can follow.
 */

export type Update = (id: string, patch: Partial<Contact>) => void;

/** Menus, popovers and hover cards: the one popup shadow, a 150ms scale and fade from what opened them. */
export const surface = cn(
  popup,
  "rounded-xl ring-foreground/[0.08] transition-[opacity,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-closed:animate-none data-open:animate-none data-ending-style:scale-[0.97] data-starting-style:scale-[0.97] data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none",
);
/** A 24px glyph button whose hit area reaches 32px. */
export const trigger = cn(
  "relative grid size-6 shrink-0 place-items-center rounded-md transition-[background-color,scale] duration-150 ease-out before:absolute before:-inset-1 hover:bg-foreground/[0.07] active:scale-[0.94] motion-reduce:transition-none",
  focusRing,
);
/** Menu rows inside a 12px popup with a 4px inset: 8px corners. */
const radioRow = cn(menuCheck, "rounded-lg");
const checklistRow = "gap-2.5 rounded-lg py-1.5 ps-2 pe-3 text-[13px] [&>span:first-child]:hidden";

/** The ink glyph on a stage's group pill. */
const STAGE_ICON = { lead: Sprout, customer: UserCheck, partner: Briefcase } as const;
export const singular = (stage: ContactStage) => CONTACT_STAGE[stage].label.replace(/s$/, "");

export function StageMenu({
  contact,
  onChange,
}: {
  readonly contact: Contact;
  readonly onChange: (s: ContactStage) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`Stage: ${singular(contact.stage)}. Change stage`} className={trigger}>
        <Dot className={CONTACT_STAGE[contact.stage].dot} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className={cn(surface, "w-44")}>
        <DropdownMenuRadioGroup value={contact.stage} onValueChange={(next) => onChange(next as ContactStage)}>
          {CONTACT_STAGES.map((s) => (
            <DropdownMenuRadioItem key={s} value={s} closeOnClick className={radioRow}>
              <Dot className={CONTACT_STAGE[s].dot} />
              {CONTACT_STAGE[s].label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Owner as a checklist of people: box, face, name. One owner, so picking moves the check. */
export function OwnerMenu({
  contact,
  onChange,
}: {
  readonly contact: Contact;
  readonly onChange: (owner: string) => void;
}) {
  const who = personOf(contact.owner);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Owner: ${who?.name ?? "nobody"}. Change owner`}
        className={cn(trigger, "rounded-[6px]")}
      >
        <Face person={who} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={cn(surface, "w-60")}>
        <DropdownMenuRadioGroup value={contact.owner} onValueChange={(next) => onChange(String(next))}>
          {TEAM.map((p) => (
            <DropdownMenuRadioItem key={p.id} value={p.id} closeOnClick className={checklistRow}>
              <Checkmark on={contact.owner === p.id} />
              <Face person={p} />
              <span className="min-w-0 truncate">{p.name}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Tags as a multi-pick checklist; the menu stays open so several can be set in one go. */
export function TagsMenu({
  contact,
  onChange,
}: {
  readonly contact: Contact;
  readonly onChange: (labels: LabelId[]) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label="Edit tags" className={cn(trigger, "text-foreground/70 hover:text-foreground")}>
        <Plus className="size-3.5" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className={cn(surface, "w-48")}>
        {LABELS.map((l) => {
          const on = contact.labels.includes(l.id);
          return (
            <DropdownMenuCheckboxItem
              key={l.id}
              checked={on}
              onCheckedChange={(next) =>
                onChange(next ? [...contact.labels, l.id] : contact.labels.filter((x) => x !== l.id))
              }
              className={checklistRow}
            >
              <Checkmark on={on} />
              <Dot className={cn("size-1.5", l.dot)} />
              {l.name}
            </DropdownMenuCheckboxItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Tag({ id }: { readonly id: LabelId }) {
  const l = labelOf(id);
  return <LabelChip name={l.name} dot={l.dot} />;
}

/** The contact at a glance: face, name and role, how to reach them, tags, and who owns them. */
function Preview({ contact }: { readonly contact: Contact }) {
  const owner = personOf(contact.owner);
  const line = "flex min-w-0 items-center gap-2 [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:text-muted-foreground";
  const when = touchedLabel(contact.touched);
  return (
    <div className="flex w-[264px] flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <Face person={contact} className="size-9 rounded-lg text-[12px]" />
        <div className="min-w-0">
          <p className="truncate text-[14px] leading-5">{contact.name}</p>
          <p className="truncate text-[12.5px] text-muted-foreground">
            {contact.title} · {companyOf(contact.company).name}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-1.5 text-[12.5px] text-foreground/85">
        <span className={line}>
          <Mail aria-hidden="true" />
          <span className="truncate">{contact.email}</span>
        </span>
        <span className={line}>
          <Phone aria-hidden="true" />
          <span className="truncate tabular-nums">{contact.phone}</span>
        </span>
        <span className={line}>
          <MapPin aria-hidden="true" />
          <span className="truncate">{contact.location}</span>
        </span>
      </div>
      <span className="flex flex-wrap gap-1.5">
        <span className={tag}>
          <span className={cn("size-1.5 rounded-full", CONTACT_STAGE[contact.stage].dot)} aria-hidden="true" />
          {singular(contact.stage)}
        </span>
        {contact.labels.map((l) => (
          <Tag key={l} id={l} />
        ))}
      </span>
      <div className="flex items-center justify-between gap-3 pt-0.5 text-[12.5px] text-muted-foreground">
        <span className="whitespace-nowrap">Touched {contact.touched < 2 ? when.toLowerCase() : when}</span>
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate">{owner?.name}</span>
          <Face person={owner} />
        </span>
      </div>
    </div>
  );
}

type RowProps = {
  readonly contact: Contact;
  readonly flash: boolean;
  readonly selected: boolean;
  readonly live: boolean;
  readonly onUpdate: Update;
  readonly onOpen: (id: string) => void;
};

function Row({ contact, flash, selected, live, onUpdate, onOpen }: RowProps) {
  const touched = touchedLabel(contact.touched);
  return (
    <li className={cn(live && arrive)}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: the whole row is a pointer shortcut; the name link is the keyboard path. */}
      <div
        onClick={(e) => {
          if (!(e.target as HTMLElement).closest("a, button, input, [role=menu]")) onOpen(contact.id);
        }}
        className={cn(
          "group/row flex cursor-default items-center gap-2.5 border-border/60 border-b py-2 transition-colors duration-200 hover:bg-foreground/[0.04] active:bg-foreground/[0.06] motion-reduce:transition-none",
          selected && "bg-foreground/[0.04]",
          flash && "bg-tone-blue-solid/10 duration-0",
        )}
      >
        <Face person={contact} className="size-6 rounded-[6px] text-[9.5px]" />

        <div className="flex min-w-0 flex-1 items-center gap-2">
          <HoverCard>
            <HoverCardTrigger
              delay={450}
              closeDelay={120}
              href={`?contact=${contact.id}`}
              data-row-link={contact.id}
              aria-current={selected ? "true" : undefined}
              onClick={(event: React.MouseEvent) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                event.preventDefault();
                onOpen(contact.id);
              }}
              className={cn(
                "min-w-0 max-w-full shrink truncate rounded-sm text-[14px] text-foreground leading-5",
                focusRing,
              )}
            >
              {contact.name}
            </HoverCardTrigger>
            <HoverCardContent side="bottom" align="start" sideOffset={8} className={cn(surface, "w-auto p-3")}>
              <Preview contact={contact} />
            </HoverCardContent>
          </HoverCard>
          <span className="@md:block hidden min-w-0 shrink-[2] truncate text-[14px] text-muted-foreground leading-5">
            {companyOf(contact.company).name}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {/* Revealed with opacity only, so the row never shifts; it only claims room on wide lists. */}
          <a
            href={`mailto:${contact.email}`}
            className={cn(
              "@5xl:block hidden max-w-52 truncate rounded-sm text-[12.5px] text-muted-foreground opacity-0 transition-[opacity,color] duration-150 hover:text-foreground group-focus-within/row:opacity-100 group-hover/row:opacity-100 motion-reduce:transition-none",
              focusRing,
            )}
          >
            {contact.email}
          </a>
          {/* Chips hang left of the phone column, so phones and dates line up row to row. */}
          {contact.labels.length ? (
            <span className="@3xl:flex hidden items-center gap-1.5">
              {contact.labels.slice(0, 2).map((l) => (
                <Tag key={l} id={l} />
              ))}
              {contact.labels.length > 2 ? (
                <span
                  className={cn(tag, "tabular-nums")}
                  title={contact.labels
                    .slice(2)
                    .map((l) => labelOf(l).name)
                    .join(", ")}
                >
                  +{contact.labels.length - 2}
                </span>
              ) : null}
            </span>
          ) : null}
          <span className="@2xl:block hidden w-32 truncate whitespace-nowrap text-end text-[12.5px] text-muted-foreground tabular-nums">
            {contact.phone}
          </span>
          <time
            dateTime={format(daysAgo(contact.touched), "yyyy-MM-dd")}
            title={`Last touched ${touched}`}
            className="w-[4.5rem] whitespace-nowrap text-end text-[12.5px] text-muted-foreground tabular-nums"
          >
            {touched}
          </time>
          <OwnerMenu contact={contact} onChange={(owner) => onUpdate(contact.id, { owner })} />
        </div>
      </div>
    </li>
  );
}

export type Draft = { name: string; company: CompanyId | ""; email: string; phone: string };
export const EMPTY_DRAFT: Draft = { name: "", company: "", email: "", phone: "" };

/**
 * The inline create row. Paste anything into email or phone ("Jane <jane@x.com>",
 * "+1 (555) 123-4567"): it's normalised on add, and only flagged on blur or submit.
 * The draft lives with the list, so Cancel or Escape never throws typing away.
 */
function NewContact({
  draft,
  setDraft,
  company,
  onAdd,
  onCancel,
}: {
  readonly draft: Draft;
  readonly setDraft: (d: Draft) => void;
  readonly company: CompanyId;
  readonly onAdd: (draft: Draft) => void;
  readonly onCancel: () => void;
}) {
  const [checked, setChecked] = useState(false);
  const name = useRef<HTMLInputElement>(null);
  const email = useRef<HTMLInputElement>(null);
  const phone = useRef<HTMLInputElement>(null);
  useEffect(() => name.current?.focus(), []);
  const emailBad = Boolean(draft.email.trim()) && !emailFrom(draft.email);
  const phoneBad = Boolean(draft.phone.trim()) && !phoneFrom(draft.phone);
  const field =
    "h-7 w-full min-w-0 rounded-md bg-transparent px-1.5 text-base outline-none transition-[background-color,box-shadow] duration-150 placeholder:text-muted-foreground focus-visible:bg-foreground/[0.04] focus-visible:ring-1 focus-visible:ring-tone-blue-solid/40 motion-reduce:transition-none md:text-[14px]";
  const bad = "aria-invalid:text-destructive aria-invalid:placeholder:text-destructive/70";

  return (
    <li className={arrive}>
      <form
        aria-label="New contact"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.name.trim()) return name.current?.focus();
          if (emailBad || phoneBad) {
            setChecked(true);
            return (emailBad ? email : phone).current?.focus();
          }
          onAdd({ ...draft, company: draft.company || company });
        }}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          e.preventDefault();
          onCancel();
        }}
        className="flex items-start gap-2.5 border-border/60 border-b bg-foreground/[0.02] py-2"
      >
        <Face className="mt-0.5 size-6 rounded-[6px]" />
        <div className="-ms-1.5 grid min-w-0 flex-1 @3xl:grid-cols-[1.3fr_1fr_1.3fr_1fr] @md:grid-cols-2 grid-cols-1 gap-x-4 gap-y-1">
          <input
            ref={name}
            aria-label="Name"
            placeholder="Full name"
            autoComplete="off"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            className={field}
          />
          <select
            aria-label="Company"
            value={draft.company || company}
            onChange={(e) => setDraft({ ...draft, company: e.target.value as CompanyId })}
            className={cn(field, "cursor-pointer px-0.5 text-muted-foreground")}
          >
            {COMPANIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            ref={email}
            aria-label="Email"
            type="email"
            inputMode="email"
            placeholder={checked && emailBad ? "Check the email" : "Email"}
            autoComplete="off"
            aria-invalid={checked && emailBad}
            value={draft.email}
            onBlur={() => draft.email.trim() && setChecked(true)}
            onChange={(e) => setDraft({ ...draft, email: e.target.value })}
            className={cn(field, bad)}
          />
          <input
            ref={phone}
            aria-label="Phone"
            type="tel"
            inputMode="tel"
            placeholder="Phone"
            autoComplete="off"
            aria-invalid={checked && phoneBad}
            value={draft.phone}
            onBlur={() => draft.phone.trim() && setChecked(true)}
            onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
            className={cn(field, bad, "tabular-nums")}
          />
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="submit"
            disabled={!draft.name.trim()}
            className={cn(
              "h-7 rounded-md bg-foreground px-2.5 font-medium text-[12.5px] text-background transition-[opacity,scale] duration-150 ease-out hover:opacity-85 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-30 motion-reduce:transition-none",
              focusRing,
            )}
          >
            Add
          </button>
          <button
            type="button"
            onClick={onCancel}
            className={cn(
              "h-7 rounded-md px-2 text-[12.5px] text-muted-foreground transition-[background-color,color,scale] duration-150 ease-out hover:bg-foreground/[0.06] hover:text-foreground active:scale-[0.97] motion-reduce:transition-none",
              focusRing,
            )}
          >
            Cancel
          </button>
        </div>
      </form>
    </li>
  );
}

/** Arrow keys, Home and End move between the names of the rows you can see. */
function moveFocus(e: React.KeyboardEvent<HTMLElement>) {
  const links = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-row-link]")].filter(
    (l) => !l.closest("[inert]"),
  );
  const at = links.indexOf(e.target as HTMLElement);
  if (at < 0) return;
  const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: links.length - 1 }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  links[Math.max(0, Math.min(links.length - 1, to))]?.focus();
}

export function ContactList({
  visible,
  flash,
  selected,
  adding,
  setAdding,
  company,
  query,
  onClear,
  onUpdate,
  onAdd,
  onOpen,
}: {
  readonly visible: readonly Contact[];
  readonly flash: string | null;
  readonly selected: string | null;
  readonly adding: ContactStage | null;
  readonly setAdding: (s: ContactStage | null) => void;
  /** The account a new contact starts at: the one you've filtered to, if any. */
  readonly company: CompanyId;
  readonly query: string;
  readonly onClear: () => void;
  readonly onUpdate: Update;
  readonly onAdd: (stage: ContactStage, draft: Draft) => void;
  readonly onOpen: (id: string) => void;
}) {
  const [folded, setFolded] = useState<ReadonlySet<ContactStage>>(() => new Set());
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  // Rows only fade in when they arrive after the first paint (a move, a new contact, a filter lifting).
  const [live, setLive] = useState(false);
  useEffect(() => setLive(true), []);
  const fold = (s: ContactStage) =>
    setFolded((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });

  if (!visible.length && !adding) {
    return (
      <EmptyState
        className="py-20"
        title={query.trim() ? `No contacts match “${query.trim()}”` : "No contacts match these filters"}
        description="Remove a chip, or clear the search, to see more."
        action={
          <button type="button" onClick={onClear} className={outlineButton}>
            Clear filters
          </button>
        }
      />
    );
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: arrow keys move between the row links inside.
    <div onKeyDown={moveFocus} className="flex flex-col pb-10 [--row-start:16px] sm:[--row-start:24px]">
      {CONTACT_STAGES.map((stage) => {
        const rows = visible.filter((c) => c.stage === stage);
        if (!rows.length && adding !== stage) return null;
        const isFolded = folded.has(stage) && adding !== stage;
        const Icon = STAGE_ICON[stage];
        return (
          <section key={stage} aria-labelledby={`group-${stage}`} className={cn("flex flex-col pt-3", live && arrive)}>
            <div className="flex items-center gap-2 ps-[calc(var(--row-start)-4px)] pe-4 pb-2">
              <button
                type="button"
                id={`group-${stage}`}
                aria-expanded={!isFolded}
                onClick={() => fold(stage)}
                className={cn(
                  "flex h-8 select-none items-center gap-2 rounded-full ps-2 pe-3.5 font-medium text-[14px] text-foreground transition-[filter,scale] duration-150 ease-out active:scale-[0.97] motion-reduce:transition-none [@media(hover:hover)_and_(pointer:fine)]:hover:brightness-[0.97]",
                  CONTACT_STAGE[stage].pill,
                  focusRing,
                )}
              >
                <Icon className="size-[18px]" aria-hidden="true" />
                {CONTACT_STAGE[stage].label}
              </button>
              <span className="grid h-7 min-w-7 select-none place-items-center rounded-md bg-foreground/[0.06] px-1.5 text-[13.5px] text-muted-foreground tabular-nums">
                {rows.length}
              </span>
              <button
                type="button"
                aria-label={`New ${singular(stage).toLowerCase()}`}
                onClick={() => setAdding(stage)}
                className={cn(trigger, "size-7 text-foreground/70 before:-inset-0.5 hover:text-foreground")}
              >
                <Plus className="size-[18px]" aria-hidden="true" />
              </button>
            </div>
            <Fold open={!isFolded}>
              <ul className="mx-(--row-start) border-border/60 border-t">
                {adding === stage ? (
                  <NewContact
                    draft={draft}
                    setDraft={setDraft}
                    company={company}
                    onAdd={(next) => {
                      onAdd(stage, next);
                      setDraft(EMPTY_DRAFT);
                      setAdding(null);
                    }}
                    onCancel={() => setAdding(null)}
                  />
                ) : null}
                {rows.map((c) => (
                  <Row
                    key={c.id}
                    contact={c}
                    flash={flash === c.id}
                    selected={selected === c.id}
                    live={live}
                    onUpdate={onUpdate}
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
