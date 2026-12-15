"use client";

import { cn } from "cn";

import { Face } from "@/app/(main)/dashboard/_components/page-chrome";
import { CONTACT_STAGE, type ContactStage, ME, personOf } from "@/data/crm";
import { formatDate } from "@/lib/utils";

import { CONTACTS, type Contact, daysAgo, type Touch } from "./contacts-data";
import { Dot } from "./filters";

/** What happened, without who or when. */
export type Happening =
  | { readonly kind: "created" }
  | { readonly kind: "stage"; readonly to: ContactStage }
  | { readonly kind: "owner"; readonly to: string }
  | { readonly kind: "touch"; readonly how: Touch }
  | { readonly kind: "note"; readonly text: string };
export type ActivityEvent = { readonly id: string; readonly who: string; readonly daysAgo: number } & Happening;

const TOUCH: Record<Touch, string> = { call: "logged a call", email: "sent an email", meeting: "met with them" };
const ago = (d: number) => (d === 0 ? "today" : `${d}d`);

/** What happened before today, told from the seed contact: added, moved on, last touched, the latest note. */
function historyOf(id: string): ActivityEvent[] {
  const seed = CONTACTS.find((c) => c.id === id);
  if (!seed) return [];
  const events: ActivityEvent[] = [{ id: "created", kind: "created", who: seed.owner, daysAgo: seed.since }];
  if (seed.stage !== "lead") {
    const at = Math.round((seed.since + seed.touched) / 2);
    events.push({ id: "stage", kind: "stage", who: seed.owner, to: seed.stage, daysAgo: at });
  }
  events.push({ id: "touch", kind: "touch", who: seed.owner, how: seed.how, daysAgo: seed.touched });
  if (seed.note) events.push({ id: "note", kind: "note", ...seed.note });
  return events.sort((a, b) => b.daysAgo - a.daysAgo);
}

/**
 * What happened with the contact, oldest first. Every event sits on a 20px marker: the person
 * for things people did, the stage dot for moves. The connector runs between markers, never
 * through them; notes read as quotes, and the box at the end adds one.
 */
export function Activity({
  contact,
  log,
  draft,
  onDraft,
  onNote,
}: {
  readonly contact: Contact;
  readonly log: readonly ActivityEvent[];
  /** The note being typed, kept by the page so it survives closing the panel. */
  readonly draft: string;
  readonly onDraft: (text: string) => void;
  readonly onNote: (text: string) => void;
}) {
  const events = [...historyOf(contact.id), ...log];

  return (
    <section aria-label="Activity" className="flex flex-col gap-3">
      <h3 className="px-1.5 text-[12.5px] text-muted-foreground">Activity</h3>
      {events.length ? (
        <ol className="flex flex-col">
          {events.map((e, i) => {
            const person = personOf(e.who);
            return (
              <li key={e.id} className="relative flex gap-3 ps-1.5 pb-4 last:pb-3">
                {i < events.length - 1 ? (
                  <span aria-hidden="true" className="absolute start-[15.5px] top-6 bottom-1 w-px bg-border" />
                ) : null}
                <span className="relative grid size-5 shrink-0 place-items-center">
                  {e.kind === "stage" ? (
                    <Dot className={cn("size-2.5", CONTACT_STAGE[e.to].dot)} />
                  ) : (
                    <Face person={person} />
                  )}
                </span>
                <div className="min-w-0 flex-1 pt-px text-[12.5px] text-muted-foreground leading-[18px]">
                  <p className="text-pretty">
                    <span className="font-medium text-foreground">{person?.name}</span>{" "}
                    {e.kind === "created" ? "added the contact" : null}
                    {e.kind === "stage" ? (
                      <>
                        moved them to <span className="text-foreground">{CONTACT_STAGE[e.to].label}</span>
                      </>
                    ) : null}
                    {e.kind === "owner" ? (
                      <>
                        handed them to <span className="text-foreground">{personOf(e.to)?.name}</span>
                      </>
                    ) : null}
                    {e.kind === "touch" ? TOUCH[e.how] : null}
                    {e.kind === "note" ? "left a note" : null}
                    <time
                      title={formatDate(daysAgo(e.daysAgo), "long")}
                      className="ms-1.5 whitespace-nowrap text-muted-foreground/80 tabular-nums"
                    >
                      · {ago(e.daysAgo)}
                    </time>
                  </p>
                  {e.kind === "note" ? (
                    <p className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-muted/60 px-3 py-2 text-[13px] text-foreground leading-5 ring-1 ring-border/50 ring-inset">
                      {e.text}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const text = draft.trim();
          if (!text) return;
          onNote(text);
          onDraft("");
        }}
        className="flex items-center gap-2.5 rounded-lg bg-background px-2.5 py-2 ring-1 ring-border transition-shadow duration-150 focus-within:ring-2 focus-within:ring-tone-blue-solid/45 motion-reduce:transition-none"
      >
        <Face person={ME} />
        <input
          aria-label="Leave a note"
          placeholder="Leave a note…"
          autoComplete="off"
          value={draft}
          onChange={(e) => onDraft(e.target.value)}
          className="h-6 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-[13px]"
        />
      </form>
    </section>
  );
}
