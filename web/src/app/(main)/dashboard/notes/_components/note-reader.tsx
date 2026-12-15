"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import Image from "next/image";
import Link from "next/link";

import {
  ArrowLeft,
  Bin,
  Building,
  Check,
  Link as LinkIcon,
  MoreHorizontal,
  Pin,
  PinOff,
  Plus,
} from "@keyline-icons/react";
import { cn } from "cn";

import { Face, focusRing, iconButton, LabelChip, propertyRow } from "@/app/(main)/dashboard/_components/page-chrome";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ME } from "@/data/crm";
import { DEMO_NOW } from "@/lib/demo-clock";
import { formatDate } from "@/lib/utils";

import { authorOf, contactOf, daysAgo, NOTE_TAGS, type Note, SECTION, sectionOf, tagOf, titleOf } from "./notes-data";
import { Checkmark, FadeScroll, menuRow, menuSurface, sectionIcon } from "./notes-ui";

/** What you've typed but not sent, kept per note so switching notes never loses it. */
export type Draft = { readonly comment: string; readonly item: string };
export const NO_DRAFT: Draft = { comment: "", item: "" };

const label = "text-[12.5px] text-muted-foreground";
const menuItem = cn(menuRow, "gap-2.5 py-1.5 text-[13.5px]");

/** "today", "3d", then a date once it's a month old. */
const ago = (d: Date) => {
  const n = daysAgo(d);
  if (n === 0) return "today";
  return n < 30 ? `${n}d` : formatDate(d);
};

function Property({ name, children }: { readonly name: string; readonly children: ReactNode }) {
  return (
    <div className={propertyRow}>
      <dt className={label}>{name}</dt>
      <dd className="flex min-w-0 flex-wrap items-center gap-1.5">{children}</dd>
    </div>
  );
}

/** Tags as chips; pressing them opens a checklist of every tag. */
function TagsMenu({ note, onChange }: { readonly note: Note; readonly onChange: (tags: Note["tags"]) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={
          note.tags.length ? `Tags: ${note.tags.map((t) => tagOf(t).name).join(", ")}. Edit tags` : "Add tags"
        }
        className={cn(
          "-mx-1 flex min-h-8 max-w-full flex-wrap items-center gap-1.5 rounded-md px-1 py-1 transition-[background-color,scale] duration-150 ease-out hover:bg-foreground/[0.04] active:scale-[0.98] aria-expanded:bg-foreground/[0.04] motion-reduce:transition-none",
          focusRing,
        )}
      >
        {note.tags.length ? (
          note.tags.map((t) => <LabelChip key={t} name={tagOf(t).name} dot={tagOf(t).dot} />)
        ) : (
          <span className="text-muted-foreground">Add tags</span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className={cn(menuSurface, "w-48")}>
        {NOTE_TAGS.map((t) => {
          const on = note.tags.includes(t.id);
          return (
            <DropdownMenuCheckboxItem
              key={t.id}
              checked={on}
              onCheckedChange={(next) =>
                onChange(NOTE_TAGS.map((x) => x.id).filter((id) => (id === t.id ? next : note.tags.includes(id))))
              }
              className={cn(menuRow, "gap-2.5 py-1.5 ps-2 pe-3 text-[13.5px] [&>span:first-child]:hidden")}
            >
              <Checkmark on={on} />
              <span className={cn("mx-[5px] size-1.5 rounded-full", t.dot)} aria-hidden="true" />
              {t.name}
            </DropdownMenuCheckboxItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** To-dos with working boxes (the whole line toggles), and a last line that adds one on Enter. */
function Checklist({
  note,
  draft,
  onDraft,
  onChange,
}: {
  readonly note: Note;
  readonly draft: string;
  readonly onDraft: (item: string) => void;
  readonly onChange: (next: Note["checklist"]) => void;
}) {
  const items = note.checklist;
  const done = items.filter((i) => i.done).length;
  return (
    <section aria-label="Checklist" className="flex flex-col gap-1">
      {items.length ? (
        <h3 className={cn(label, "flex items-baseline justify-between px-1.5")}>
          Checklist
          <span className="font-mono text-[11px] tabular-nums">
            {done}/{items.length}
          </span>
        </h3>
      ) : null}
      <ul className="flex flex-col">
        {items.map((item) => (
          <li key={item.id}>
            <label className="flex min-h-9 cursor-pointer items-start gap-3 rounded-md px-1.5 py-1.5 text-[14.5px] leading-6 transition-colors duration-150 hover:bg-foreground/[0.04] active:bg-foreground/[0.06] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
              <input
                type="checkbox"
                className="sr-only"
                checked={item.done}
                onChange={() => onChange(items.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)))}
              />
              <span className="flex h-[1lh] shrink-0 items-center">
                <Checkmark on={item.done} className="size-4 [&_svg]:size-3" />
              </span>
              <span
                className={cn(
                  "wrap-break-word min-w-0 flex-1 text-pretty transition-colors duration-150",
                  item.done && "text-muted-foreground line-through decoration-foreground/30",
                )}
              >
                {item.text}
              </span>
            </label>
          </li>
        ))}
        <li className="flex min-h-9 items-center gap-3 px-1.5">
          <Plus className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            aria-label="Add a checklist item"
            placeholder={items.length ? "Add an item" : "Add a checklist"}
            autoComplete="off"
            enterKeyHint="done"
            value={draft}
            onChange={(e) => onDraft(e.target.value)}
            onKeyDown={(e) => {
              const text = draft.trim().replace(/\s+/g, " ");
              if (e.key !== "Enter" || !text) return;
              onChange([...items, { id: `${note.id}-${Date.now().toString(36)}`, text, done: false }]);
              onDraft("");
            }}
            className="h-8 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-[14.5px]"
          />
        </li>
      </ul>
    </section>
  );
}

/** Who made the note and what people said, on the Issue Tracker's activity rail; the box adds a comment. */
function Activity({
  note,
  draft,
  onDraft,
  onComment,
}: {
  readonly note: Note;
  readonly draft: string;
  readonly onDraft: (comment: string) => void;
  readonly onComment: (text: string) => void;
}) {
  const events = [{ id: "created", who: note.author, at: note.created, text: null }, ...note.comments];
  return (
    <section aria-label="Activity" className="flex flex-col gap-3">
      <h3 className={cn(label, "px-1.5")}>Activity</h3>
      <ol className="flex flex-col">
        {events.map((e, i) => {
          const person = authorOf(e.who);
          return (
            <li key={e.id} className="relative flex gap-3 ps-1.5 pb-4 last:pb-3">
              {i < events.length - 1 ? (
                <span aria-hidden="true" className="absolute start-[15.5px] top-6 bottom-1 w-px bg-border" />
              ) : null}
              <span className="relative grid size-5 shrink-0 place-items-center">
                <Face person={person} />
              </span>
              <div className="min-w-0 flex-1 pt-px text-[12.5px] text-muted-foreground leading-[18px]">
                <p className="text-pretty">
                  <span className="font-medium text-foreground">{person?.name}</span>{" "}
                  {e.text === null ? "created the note" : "commented"}
                  <time
                    dateTime={e.at.toISOString()}
                    title={formatDate(e.at, "dateTime")}
                    className="ms-1.5 whitespace-nowrap text-muted-foreground/80 tabular-nums"
                  >
                    · {ago(e.at)}
                  </time>
                </p>
                {e.text === null ? null : (
                  <p className="wrap-break-word mt-2 text-pretty rounded-lg bg-muted/60 px-3 py-2 text-[13px] text-foreground leading-5 ring-1 ring-border/50 ring-inset">
                    {e.text}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <div className="flex items-center gap-2.5 rounded-lg bg-background px-2.5 py-2 ring-1 ring-border transition-shadow duration-150 focus-within:ring-2 focus-within:ring-tone-blue-solid/45 motion-reduce:transition-none">
        <Face person={ME} />
        <input
          aria-label="Leave a comment"
          placeholder="Leave a comment…"
          autoComplete="off"
          enterKeyHint="send"
          value={draft}
          onChange={(e) => onDraft(e.target.value)}
          onKeyDown={(e) => {
            const text = draft.trim();
            if (e.key !== "Enter" || !text) return;
            onComment(text);
            onDraft("");
          }}
          className="h-6 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-[13px]"
        />
      </div>
    </section>
  );
}

/**
 * The open note as a calm document: an editable title, its properties, the body, any
 * checklist and image, then activity and a comment box. Pin and delete live in •••;
 * delete asks first. Below lg it replaces the list and leads with a back button.
 * Escape hands focus back to the note's row (and, below lg, returns to the list).
 */
export function NoteReader({
  note,
  draft,
  focusTitle,
  onBack,
  onEscape,
  onDraft,
  onUpdate,
  onDelete,
}: {
  readonly note: Note;
  readonly draft: Draft;
  readonly focusTitle: boolean;
  readonly onBack: () => void;
  readonly onEscape: () => void;
  readonly onDraft: (patch: Partial<Draft>) => void;
  readonly onUpdate: (patch: Partial<Note>, touch?: boolean) => void;
  readonly onDelete: () => void;
}) {
  const title = useRef<HTMLTextAreaElement>(null);
  const body = useRef<HTMLTextAreaElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);
  const author = authorOf(note.author);
  const contact = contactOf(note.contact);
  const section = sectionOf(note);

  useEffect(() => {
    if (focusTitle) title.current?.focus();
  }, [focusTitle]);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(id);
  }, [copied]);

  const copyLink = () => {
    const url = `${window.location.origin}${window.location.pathname}?note=${note.id}`;
    navigator.clipboard?.writeText(url).then(
      () => setCopied(true),
      () => undefined,
    );
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Escape from anywhere in the note returns focus to its row.
    <div
      className="flex h-full min-h-0 flex-col"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || e.defaultPrevented) return;
        if ((e.target as HTMLElement).closest('[role="menu"],[role="alertdialog"],[role="dialog"]')) return;
        e.preventDefault();
        onEscape();
      }}
    >
      <header className="flex h-12 shrink-0 items-center gap-1 border-border/60 border-b ps-2 pe-2 sm:ps-4 lg:ps-6">
        <button
          type="button"
          id="note-back"
          aria-label="Back to notes"
          onClick={onBack}
          className={cn(iconButton, "lg:hidden")}
        >
          <ArrowLeft className="size-[18px] rtl:-scale-x-100" aria-hidden="true" />
        </button>
        <span className={cn(label, "flex min-w-0 select-none items-center gap-1.5 [&_svg]:size-3.5")}>
          {sectionIcon(section)}
          {SECTION[section].label}
        </span>
        <button
          type="button"
          aria-label={copied ? "Link copied" : "Copy link"}
          onClick={copyLink}
          className={cn(iconButton, "ms-auto text-muted-foreground")}
        >
          {copied ? (
            <Check className="size-4 text-tone-green-solid" aria-hidden="true" />
          ) : (
            <LinkIcon className="size-4" aria-hidden="true" />
          )}
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Note actions"
            className={cn(iconButton, "text-muted-foreground aria-expanded:bg-foreground/[0.06]")}
          >
            <MoreHorizontal className="size-[18px]" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className={cn(menuSurface, "w-44")}>
            <DropdownMenuItem className={menuItem} onClick={() => onUpdate({ pinned: !note.pinned }, false)}>
              {note.pinned ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />}
              {note.pinned ? "Unpin note" : "Pin note"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" className={menuItem} onClick={() => setConfirming(true)}>
              <Bin aria-hidden="true" />
              Delete note…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <FadeScroll>
        <article
          aria-label={titleOf(note)}
          className="mx-auto flex w-full max-w-[42rem] flex-col gap-7 px-5 pt-8 pb-16 sm:px-10 lg:px-8 lg:pt-10 xl:px-10"
        >
          <textarea
            ref={title}
            rows={1}
            value={note.title}
            placeholder="Untitled"
            aria-label="Note title"
            enterKeyHint="next"
            onChange={(e) => onUpdate({ title: e.target.value.replace(/\s*\n\s*/g, " ") })}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              body.current?.focus();
            }}
            className="field-sizing-content wrap-break-word w-full resize-none text-balance bg-transparent font-semibold text-[26px] leading-8 tracking-tight outline-none placeholder:text-muted-foreground/50"
          />

          <dl className="flex flex-col gap-0.5 border-border/60 border-y py-3">
            <Property name="Author">
              <Face person={author} />
              <span className="min-w-0 truncate">{author?.name}</span>
            </Property>
            <Property name="Tags">
              <TagsMenu note={note} onChange={(tags) => onUpdate({ tags })} />
            </Property>
            <Property name="Contact">
              {contact ? (
                <Link
                  href={`/dashboard/contacts?contact=${contact.id}`}
                  className={cn(
                    "-mx-1 flex min-h-8 min-w-0 items-center gap-1.5 rounded-md px-1 transition-colors duration-150 hover:bg-foreground/[0.04] active:bg-foreground/[0.06]",
                    focusRing,
                  )}
                >
                  <Face person={contact} />
                  <span className="truncate">{contact.name}</span>
                </Link>
              ) : (
                <span className="text-muted-foreground">None</span>
              )}
            </Property>
            <Property name="Company">
              {contact ? (
                <>
                  <Building className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="min-w-0 truncate">{contact.company}</span>
                </>
              ) : (
                <span className="text-muted-foreground">None</span>
              )}
            </Property>
            <Property name="Updated">
              <time dateTime={note.updated.toISOString()} className="whitespace-nowrap tabular-nums">
                {daysAgo(note.updated) === 0
                  ? `Today, ${formatDate(note.updated, "time")}`
                  : formatDate(
                      note.updated,
                      note.updated.getFullYear() === DEMO_NOW.getFullYear() ? "dateTime" : "dateTimeLong",
                    )}
              </time>
            </Property>
          </dl>

          <textarea
            ref={body}
            value={note.body}
            placeholder="Start writing…"
            aria-label="Note body"
            onChange={(e) => onUpdate({ body: e.target.value })}
            className="field-sizing-content wrap-break-word min-h-7 w-full resize-none text-pretty bg-transparent text-base text-foreground/80 leading-7 outline-none placeholder:text-muted-foreground/60 md:text-[15px]"
          />

          <Checklist
            note={note}
            draft={draft.item}
            onDraft={(item) => onDraft({ item })}
            onChange={(checklist) => onUpdate({ checklist })}
          />

          {note.image ? (
            <Image
              src={note.image}
              alt={`Attachment on ${titleOf(note)}`}
              width={960}
              height={640}
              sizes="(min-width: 1024px) 38rem, 100vw"
              className="h-auto w-full rounded-xl ring-1 ring-border/60"
            />
          ) : null}

          <Activity
            note={note}
            draft={draft.comment}
            onDraft={(comment) => onDraft({ comment })}
            onComment={(text) =>
              onUpdate({
                comments: [
                  ...note.comments,
                  { id: `${note.id}-c${Date.now().toString(36)}`, who: ME.id, text, at: new Date(DEMO_NOW) },
                ],
              })
            }
          />
        </article>
      </FadeScroll>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this note?</AlertDialogTitle>
            <AlertDialogDescription className="wrap-break-word">
              “{titleOf(note)}”, its checklist and comments will be removed for everyone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={onDelete}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
