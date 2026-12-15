"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import { Check, Copy, Link, X } from "@keyline-icons/react";
import { cn } from "cn";

import { Face, focusRing, LabelChip, propertyRow, StatusIcon } from "@/app/(main)/dashboard/_components/page-chrome";
import { labelOf, ME, PRIORITY, personOf, TASK_STATUS, type TaskStatus } from "@/data/crm";
import { formatDate } from "@/lib/utils";

import { AssigneeMenu, PriorityMenu, StatusMenu } from "./task-list";
import { columnOf, dueDate, type Task } from "./tasks-data";
import { useTasks } from "./tasks-store";

const label = "text-[12.5px] text-muted-foreground";
const panelButton = cn(
  "relative grid size-7 place-items-center rounded-md text-muted-foreground transition-[background-color,color,scale] duration-150 ease-out before:absolute before:-inset-0.5 hover:bg-foreground/[0.05] hover:text-foreground active:scale-[0.94] motion-reduce:transition-none",
  focusRing,
);

/* ------------------------------------------------------------------ Activity */

const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const ago = (d: number) => (d === 0 ? "today" : `${d}d`);
// Demo days count back from DEMO_NOW's Sep 15.
const exact = (d: number) => day.format(new Date(2026, 8, 15 - d));

/** The order a task moves through, so its history can be told from where it is now. */
const PATH: TaskStatus[] = ["todo", "progress", "review", "done"];
/** Who filed it: you, unless you own it, so nobody "assigns it to themselves". */
const creatorOf = (task: Task) => (task.assignee === ME.id ? "floyd-miles" : ME.id);

type Event = { key: string; who: string; daysAgo: number } & (
  | { kind: "created" | "assigned"; to?: string }
  | { kind: "status"; to: TaskStatus }
  | { kind: "comment"; text: string }
);

function historyOf(task: Task): Event[] {
  const creator = creatorOf(task);
  const actor = task.assignee ?? creator;
  const events: Event[] = [{ key: "created", kind: "created", who: creator, daysAgo: 5 }];
  if (task.assignee) events.push({ key: "assigned", kind: "assigned", who: creator, to: task.assignee, daysAgo: 4 });
  const at = PATH.indexOf(task.status);
  for (let k = 1; k <= at; k++)
    events.push({ key: `status-${PATH[k]}`, kind: "status", who: actor, to: PATH[k], daysAgo: at - k + 1 });
  task.comments.forEach((c, i) => {
    events.push({ key: `comment-${i}`, kind: "comment", ...c });
  });
  // Stable sort: on the same day, the order above (and comments in the order written) holds.
  return events.sort((a, b) => b.daysAgo - a.daysAgo);
}

/**
 * What happened to the task, oldest first. Every event sits on a 20px marker: the person for
 * things people did, the new status for moves. The connector runs between markers, never
 * through them; comments read as quotes, and the box at the end adds one.
 */
function Activity({ task }: { readonly task: Task }) {
  const { comment, drafts, setDraft } = useTasks();
  const events = historyOf(task);
  const draft = drafts[task.id] ?? "";

  return (
    <section aria-label="Activity" className="flex flex-col gap-3">
      <h3 className={label}>Activity</h3>
      <ol className="flex flex-col">
        {events.map((e, i) => {
          const person = personOf(e.who);
          return (
            <li key={e.key} className="relative flex gap-3 pb-4 last:pb-3">
              {i < events.length - 1 ? (
                <span aria-hidden="true" className="absolute start-[9.5px] top-6 bottom-1 w-px bg-border" />
              ) : null}
              <span className="relative grid size-5 shrink-0 place-items-center">
                {e.kind === "status" ? <StatusIcon status={e.to} /> : <Face person={person} />}
              </span>
              <div className="min-w-0 flex-1 pt-px text-[12.5px] text-muted-foreground leading-[18px]">
                <p className="text-pretty">
                  <span className="font-medium text-foreground">{person?.name ?? "Someone"}</span>{" "}
                  {e.kind === "created" ? "created the task" : null}
                  {e.kind === "assigned" ? (
                    <>
                      assigned it to <span className="text-foreground">{personOf(e.to)?.name}</span>
                    </>
                  ) : null}
                  {e.kind === "status" ? (
                    <>
                      moved it to <span className="text-foreground">{TASK_STATUS[e.to].label}</span>
                    </>
                  ) : null}
                  {e.kind === "comment" ? "commented" : null}
                  <time
                    title={exact(e.daysAgo)}
                    className="ms-1.5 whitespace-nowrap text-muted-foreground/80 tabular-nums"
                  >
                    · {ago(e.daysAgo)}
                  </time>
                </p>
                {e.kind === "comment" ? (
                  <p className="mt-2 text-pretty break-words rounded-lg bg-muted/60 px-3 py-2 text-[13px] text-foreground leading-5 ring-1 ring-border/50 ring-inset">
                    {e.text}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      <div className="flex items-center gap-2.5 rounded-lg bg-background px-2.5 py-2 ring-1 ring-border transition-shadow duration-150 focus-within:ring-2 focus-within:ring-tone-blue-solid/45">
        <Face person={ME} />
        <input
          aria-label="Leave a comment"
          placeholder="Leave a comment…"
          autoComplete="off"
          value={draft}
          onChange={(event) => setDraft(task.id, event.target.value)}
          onKeyDown={(event) => {
            const text = draft.trim();
            if (event.key !== "Enter" || !text) return;
            comment(task.id, text);
            setDraft(task.id, "");
          }}
          className="h-6 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-[13px]"
        />
      </div>
    </section>
  );
}

/* --------------------------------------------------------------------- Panel */

function Property({ name, children }: { readonly name: string; readonly children: ReactNode }) {
  return (
    <div className={propertyRow}>
      <dt className={label}>{name}</dt>
      <dd className="flex min-w-0 flex-wrap items-center gap-1.5 [&>button:first-child]:-ms-1">{children}</dd>
    </div>
  );
}

/** A linked task: status, title, id. Pressing it opens that task here. */
function Linked({ task, onOpen }: { readonly task: Task; readonly onOpen: (id: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(task.id)}
      className={cn(
        "flex h-8 w-full items-center gap-2 rounded-md px-1.5 text-[13px] transition-[background-color,scale] duration-150 ease-out hover:bg-foreground/[0.04] active:scale-[0.99] motion-reduce:transition-none",
        focusRing,
      )}
    >
      <StatusIcon status={task.status} />
      <span className="min-w-0 flex-1 truncate text-start">{task.title}</span>
      <span className="font-mono text-[11px] text-muted-foreground">{task.key}</span>
    </button>
  );
}

/**
 * The open task beside the list or board (Issue Tracker side panel). Status, priority and
 * assignee use the same menus as the rows, so a change here and a change there are one change.
 * Focus moves in when a task opens; the store hands it back to the row when the panel closes.
 */
export function TaskDetail({ task }: { readonly task: Task }) {
  const { tasks, update, open, close } = useTasks();
  const [copied, setCopied] = useState<"id" | "link" | null>(null);
  const self = useRef<HTMLElement>(null);
  const who = personOf(task.assignee);
  const subs = tasks.filter((x) => x.parent === task.id);
  const parent = tasks.find((x) => x.id === task.parent);
  const column = columnOf(task.column);

  // biome-ignore lint/correctness/useExhaustiveDependencies: focus moves in again whenever another task opens here.
  useEffect(() => {
    self.current?.focus({ preventScroll: true });
  }, [task.id]);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(null), 1200);
    return () => window.clearTimeout(id);
  }, [copied]);

  const copy = (what: "id" | "link") => {
    const text = what === "id" ? task.key : `${window.location.origin}/dashboard/tasks?task=${task.id}`;
    navigator.clipboard?.writeText(text).then(() => setCopied(what));
  };

  return (
    <article ref={self} tabIndex={-1} aria-labelledby="task-detail-title" className="flex h-full flex-col outline-none">
      <header className="flex h-12 shrink-0 items-center gap-1 border-border/60 border-b ps-5 pe-2">
        <span className="font-mono text-[11.5px] text-muted-foreground">{task.key}</span>
        <button
          type="button"
          aria-label="Copy task ID"
          onClick={() => copy("id")}
          className={cn(panelButton, "ms-auto")}
        >
          {copied === "id" ? (
            <Check className="size-3.5" aria-hidden="true" />
          ) : (
            <Copy className="size-3.5" aria-hidden="true" />
          )}
        </button>
        <button type="button" aria-label="Copy link" onClick={() => copy("link")} className={panelButton}>
          {copied === "link" ? (
            <Check className="size-3.5" aria-hidden="true" />
          ) : (
            <Link className="size-3.5" aria-hidden="true" />
          )}
        </button>
        <button type="button" aria-label="Close task" onClick={close} className={panelButton}>
          <X className="size-4" aria-hidden="true" />
        </button>
        <span className="sr-only" aria-live="polite">
          {copied ? "Copied" : ""}
        </span>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 py-5 [scrollbar-gutter:stable]">
        {parent ? (
          <button
            type="button"
            onClick={() => open(parent.id)}
            className={cn(
              "-mb-3 flex w-fit min-w-0 max-w-full items-center gap-1.5 rounded-md text-[12.5px] text-muted-foreground transition-[color,scale] duration-150 ease-out hover:text-foreground active:scale-[0.97] motion-reduce:transition-none",
              focusRing,
            )}
          >
            <StatusIcon status={parent.status} className="size-3.5" />
            <span className="truncate">Sub-task of {parent.title}</span>
          </button>
        ) : null}

        <div className="flex flex-col gap-2">
          <h2
            id="task-detail-title"
            className="text-balance break-words font-medium text-[18px] leading-6 tracking-[-0.015em]"
          >
            {task.title}
          </h2>
          <p
            className={cn(
              "text-pretty break-words text-[13.5px] leading-[1.6]",
              task.description ? "text-foreground/80" : "text-muted-foreground",
            )}
          >
            {task.description ?? "No description yet."}
          </p>
        </div>

        <dl className="flex flex-col gap-0.5 border-border/60 border-y py-3">
          <Property name="Status">
            <StatusMenu task={task} onChange={(status) => update(task.id, { status })} />
            {TASK_STATUS[task.status].label}
          </Property>
          <Property name="Priority">
            <PriorityMenu task={task} align="start" onChange={(priority) => update(task.id, { priority })} />
            {PRIORITY[task.priority]}
          </Property>
          <Property name="Assignee">
            <AssigneeMenu task={task} align="start" onChange={(assignee) => update(task.id, { assignee })} />
            <span className="truncate">{who?.name ?? <span className="text-muted-foreground">Unassigned</span>}</span>
          </Property>
          <Property name="Labels">
            {task.labels.length ? (
              task.labels.map((l) => <LabelChip key={l} {...labelOf(l)} />)
            ) : (
              <span className="text-muted-foreground">None</span>
            )}
          </Property>
          <Property name="Board">
            <span className={cn("size-2.5 shrink-0 rounded-[3px]", column.swatch)} aria-hidden="true" />
            {column.label}
          </Property>
          <Property name="Due date">
            {task.due ? (
              <span className="whitespace-nowrap">{formatDate(dueDate(task.due), "long")}</span>
            ) : (
              <span className="text-muted-foreground">No date</span>
            )}
          </Property>
        </dl>

        {subs.length ? (
          <section className="-mx-1.5 flex flex-col gap-1">
            <h3 className={cn(label, "flex items-baseline justify-between px-1.5")}>
              Sub-tasks
              <span className="font-mono text-[11px] tabular-nums">
                {subs.filter((s) => s.status === "done").length}/{subs.length}
              </span>
            </h3>
            {subs.map((s) => (
              <Linked key={s.id} task={s} onOpen={open} />
            ))}
          </section>
        ) : null}

        <Activity task={task} />
      </div>
    </article>
  );
}
