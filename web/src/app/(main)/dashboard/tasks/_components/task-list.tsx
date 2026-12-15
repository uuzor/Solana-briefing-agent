"use client";

import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";

import { ChevronDown, Copy, Plus } from "@keyline-icons/react";
import { cn } from "cn";

import {
  arrive,
  EmptyState,
  Face,
  Fold,
  focusRing,
  LabelChip,
  outlineButton,
  PriorityIcon,
  popup,
  StatusIcon,
  tag,
} from "@/app/(main)/dashboard/_components/page-chrome";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import {
  labelOf,
  PRIORITIES,
  PRIORITY,
  type Priority,
  personOf,
  TASK_STATUS,
  TASK_STATUSES,
  type TaskStatus,
  TEAM,
} from "@/data/crm";

import { Checkmark, FilterBar } from "./filter-bar";
import { NO_FILTERS, type Task } from "./tasks-data";
import { useTasks } from "./tasks-store";

/* -------------------------------------------------------------------------- */
/*  The list (Issue Tracker): groups and nested rows fold with a height ease; */
/*  a row that arrives (a status change, a filter lifting) fades up into      */
/*  place with a brief tint; menus and the hover card grow from what opened   */
/*  them. All of it stands down for reduced motion.                           */
/* -------------------------------------------------------------------------- */

const radio =
  "gap-2.5 rounded-lg py-1.5 ps-2 pe-8 text-[13.5px] [&>span:first-child]:start-auto [&>span:first-child]:end-2";
/** 24px glyph buttons with a 32px hit area (the pseudo-element), so rows stay dense but easy to hit. */
const trigger = cn(
  "relative grid size-6 shrink-0 place-items-center rounded-md transition-[background-color,scale] duration-150 ease-out before:absolute before:-inset-1 hover:bg-foreground/[0.07] active:scale-[0.94] motion-reduce:transition-none",
  focusRing,
);

export function StatusMenu({
  task,
  onChange,
}: {
  readonly task: Task;
  readonly onChange: (status: TaskStatus) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`Status: ${TASK_STATUS[task.status].label}. Change status`} className={trigger}>
        <StatusIcon status={task.status} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" collisionPadding={8} className={cn(popup, "w-44 rounded-xl")}>
        <DropdownMenuRadioGroup value={task.status} onValueChange={(next) => onChange(next as TaskStatus)}>
          {TASK_STATUSES.map((s) => (
            <DropdownMenuRadioItem key={s} value={s} className={radio}>
              <StatusIcon status={s} />
              {TASK_STATUS[s].label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function PriorityMenu({
  task,
  onChange,
  align = "end",
}: {
  readonly task: Task;
  readonly onChange: (priority: Priority) => void;
  readonly align?: "start" | "end";
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`Priority: ${PRIORITY[task.priority]}. Change priority`} className={trigger}>
        <PriorityIcon priority={task.priority} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} collisionPadding={8} className={cn(popup, "w-44 rounded-xl")}>
        <DropdownMenuRadioGroup value={task.priority} onValueChange={(next) => onChange(next as Priority)}>
          {PRIORITIES.map((p) => (
            <DropdownMenuRadioItem key={p} value={p} className={radio}>
              <PriorityIcon priority={p} />
              {PRIORITY[p]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Assignee as a checklist of people: box, face, name. One owner, so picking moves the check. */
export function AssigneeMenu({
  task,
  onChange,
  align = "end",
}: {
  readonly task: Task;
  readonly onChange: (assignee?: string) => void;
  /** Rows keep it at the end; the side panel opens it into the panel instead of over the list. */
  readonly align?: "start" | "end";
}) {
  const who = personOf(task.assignee);
  const value = task.assignee ?? "none";
  const row = "gap-2.5 whitespace-nowrap rounded-lg py-1.5 ps-2 pe-3 text-[13.5px] [&>span:first-child]:hidden";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Assignee: ${who?.name ?? "nobody"}. Change assignee`}
        className={cn(trigger, "rounded-[6px]")}
      >
        <Face person={who} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} collisionPadding={8} className={cn(popup, "w-auto min-w-56 rounded-xl")}>
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => onChange(next === "none" ? undefined : String(next))}
        >
          <DropdownMenuRadioItem value="none" className={row}>
            <Checkmark on={value === "none"} />
            <Face />
            No assignee
          </DropdownMenuRadioItem>
          {TEAM.map((p) => (
            <DropdownMenuRadioItem key={p.id} value={p.id} className={row}>
              <Checkmark on={value === p.id} />
              <Face person={p} />
              {p.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The task at a glance: status and ID, the title, its labels, priority and owner at the foot. */
function Preview({ task }: { readonly task: Task }) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <StatusIcon status={task.status} />
        <span className="font-mono text-[12px] text-muted-foreground">{task.key}</span>
      </div>
      <p className="line-clamp-3 text-pretty text-[14px] text-foreground leading-5">{task.title}</p>
      {task.labels.length ? (
        <span className="flex flex-wrap gap-1.5">
          {task.labels.map((l) => (
            <LabelChip key={l} {...labelOf(l)} />
          ))}
        </span>
      ) : null}
      <div className="flex items-center justify-between pt-0.5">
        <span className="flex items-center gap-2 text-[13.5px]">
          <PriorityIcon priority={task.priority} />
          {PRIORITY[task.priority]}
        </span>
        <Face person={personOf(task.assignee)} />
      </div>
    </div>
  );
}

/** A chip under a title that folds its sub-tasks open; the chevron turns with it. */
function Toggle({
  open,
  onToggle,
  children,
}: {
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className={cn(
        tag,
        "transition-[background-color,scale] duration-150 ease-out hover:bg-foreground/[0.09] active:scale-[0.97] motion-reduce:transition-none",
        focusRing,
      )}
    >
      {children}
      <ChevronDown
        className={cn(
          "size-3.5 text-foreground/60 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
          open && "rotate-180",
        )}
        aria-hidden="true"
      />
    </button>
  );
}

/** Clicks on the row's own controls, or on menus opened from it, aren't "open this task". */
const isRowClick = (event: MouseEvent<HTMLElement>) => {
  const target = event.target as HTMLElement;
  return event.currentTarget.contains(target) && !target.closest("a, button, input, label");
};

type RowProps = {
  readonly task: Task;
  readonly shown: ReadonlySet<string>;
  readonly depth?: number;
  /** `arrive` once the list has mounted, so rows fade in when they appear later but not on first paint. */
  readonly motion?: string;
};

function Row({ task, shown, depth = 0, motion }: RowProps) {
  const { tasks, update, open, selected, leaving, flash } = useTasks();
  const subs = tasks.filter((x) => x.parent === task.id && shown.has(x.id));
  const [subOpen, setSubOpen] = useState(true);

  return (
    <li className={motion}>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: a pointer convenience; the title link is the keyboard path. */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: same as above. */}
      <div
        onClick={(e) => isRowClick(e) && open(task.id)}
        // Hairlines start at the content edge, not the sheet's. Selection is instant; only the change tint fades.
        className={cn(
          "group/row relative flex cursor-default items-start gap-2.5 border-border/60 border-b py-2 pe-4 active:bg-foreground/[0.06] sm:pe-6",
          selected === task.id && !leaving && "bg-foreground/[0.04]",
        )}
        style={{ paddingInlineStart: depth * 26 }}
      >
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 bg-tone-blue-solid/10 transition-opacity duration-700 ease-out motion-reduce:transition-none",
            flash === task.id ? "opacity-100 duration-0" : "opacity-0",
          )}
        />
        <StatusMenu task={task} onChange={(status) => update(task.id, { status })} />

        <div className="flex min-w-0 flex-1 flex-col gap-1.5 py-0.5">
          <div className="flex min-w-0 items-baseline gap-2.5">
            <span className="@md:inline hidden shrink-0 font-mono text-[12px] text-muted-foreground">{task.key}</span>
            <HoverCard>
              <HoverCardTrigger
                delay={450}
                closeDelay={120}
                data-task={task.id}
                href={`?task=${task.id}`}
                onClick={(event: MouseEvent) => {
                  event.preventDefault();
                  open(task.id);
                }}
                className={cn(
                  "w-fit min-w-0 max-w-full truncate rounded-sm text-[14px] text-foreground leading-5",
                  focusRing,
                )}
              >
                {task.title}
              </HoverCardTrigger>
              <HoverCardContent
                side="bottom"
                align="start"
                sideOffset={8}
                className={cn(popup, "w-[264px] rounded-xl p-3 ring-foreground/[0.08]")}
              >
                <Preview task={task} />
              </HoverCardContent>
            </HoverCard>
          </div>

          {depth === 0 && subs.length ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <Toggle open={subOpen} onToggle={() => setSubOpen(!subOpen)}>
                <Copy className="size-3.5 text-foreground" aria-hidden="true" />
                Sub-tasks
                <span className="text-muted-foreground tabular-nums">
                  {subs.filter((s) => s.status === "done").length}/{subs.length}
                </span>
              </Toggle>
            </div>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className="@3xl:flex hidden items-center gap-1.5">
            {task.labels.map((l) => (
              <LabelChip key={l} {...labelOf(l)} />
            ))}
          </span>
          {/* Revealed on hover or focus, and held while its menu is open (focus is in the menu then). */}
          <span className="@xl:flex hidden opacity-0 transition-opacity duration-150 group-focus-within/row:opacity-100 group-hover/row:opacity-100 has-aria-expanded:opacity-100 motion-reduce:transition-none">
            <PriorityMenu task={task} onChange={(priority) => update(task.id, { priority })} />
          </span>
          <AssigneeMenu task={task} onChange={(assignee) => update(task.id, { assignee })} />
        </div>
      </div>

      {depth === 0 && subs.length ? (
        <Fold open={subOpen}>
          <ul>
            {subs.map((child) => (
              <Row key={child.id} task={child} shown={shown} depth={1} motion={motion} />
            ))}
          </ul>
        </Fold>
      ) : null}
    </li>
  );
}

function NewTask({ onAdd, onCancel }: { readonly onAdd: (title: string) => void; readonly onCancel: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    input.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);
  return (
    <li className={cn("flex items-center gap-2.5 border-border/60 border-b py-2 pe-4 sm:pe-6", arrive)}>
      <span className="grid size-6 place-items-center">
        <StatusIcon status="todo" className="opacity-60" />
      </span>
      <input
        ref={input}
        aria-label="New task title"
        placeholder="Task title — Enter to add, Esc to cancel"
        autoComplete="off"
        onKeyDown={(event) => {
          const title = event.currentTarget.value.trim();
          if (event.key === "Enter" && title) onAdd(title);
          if (event.key === "Escape") onCancel();
        }}
        onBlur={(event) => !event.currentTarget.value.trim() && onCancel()}
        className="h-7 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-[14px]"
      />
    </li>
  );
}

/** The empty list says why: nothing yet, or nothing matching (naming the search when there is one). */
function emptyTitle(total: number, query: string) {
  if (!total) return "No tasks yet";
  return query ? `No tasks match “${query}”` : "No tasks match these filters";
}

/**
 * Tasks grouped by status. A group's pill folds it; + adds a task in that state. Sub-tasks
 * sit under their parent behind a chip that folds them; changing a status moves the row to
 * its new group, where it fades in with a brief tint so the eye can follow.
 */
export function TaskList() {
  const { tasks, visible, filters, setFilters, add, adding, setAdding } = useTasks();
  const [folded, setFolded] = useState<ReadonlySet<TaskStatus>>(() => new Set(["canceled"]));
  // No arrival motion on first paint; rows and groups that appear afterwards fade up.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const motion = ready ? arrive : undefined;
  const shown = new Set(visible.map((x) => x.id));
  const top = visible.filter((x) => !x.parent || !shown.has(x.parent));
  const addingStatus = TASK_STATUSES.find((s) => s === adding) ?? null;

  const fold = (s: TaskStatus) =>
    setFolded((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });

  const empty = !visible.length && !addingStatus;

  return (
    <>
      <FilterBar filters={filters} onChange={setFilters} />
      {empty ? (
        <EmptyState
          title={emptyTitle(tasks.length, filters.query)}
          description={
            tasks.length ? "Remove a chip, or clear the search, to see more." : "Add one to get the team going."
          }
          action={
            <button
              type="button"
              className={outlineButton}
              onClick={() => (tasks.length ? setFilters(NO_FILTERS) : setAdding("todo"))}
            >
              {tasks.length ? "Clear filters" : "Add task"}
            </button>
          }
        />
      ) : (
        <TaskGroups
          top={top}
          visible={visible}
          shown={shown}
          folded={folded}
          fold={fold}
          addingStatus={addingStatus}
          motion={motion}
          onAdd={(title, status) => {
            add({ title, status });
            setAdding(null);
          }}
        />
      )}
    </>
  );
}

function TaskGroups({
  top,
  visible,
  shown,
  folded,
  fold,
  addingStatus,
  motion,
  onAdd,
}: {
  readonly top: readonly Task[];
  readonly visible: readonly Task[];
  readonly shown: ReadonlySet<string>;
  readonly folded: ReadonlySet<TaskStatus>;
  readonly fold: (s: TaskStatus) => void;
  readonly addingStatus: TaskStatus | null;
  readonly motion?: string;
  readonly onAdd: (title: string, status: TaskStatus) => void;
}) {
  const { setAdding } = useTasks();
  return (
    <div className="@container -mx-4 mt-2 flex flex-col pb-10 [--row-start:16px] sm:-mx-6 sm:[--row-start:24px]">
      {TASK_STATUSES.map((status) => {
        const rows = top.filter((x) => x.status === status);
        const count = visible.filter((x) => x.status === status).length;
        if (!count && addingStatus !== status) return null;
        const isFolded = folded.has(status) && addingStatus !== status;
        return (
          <section key={status} aria-labelledby={`group-${status}`} className={cn("flex flex-col pt-3", motion)}>
            {/* The kit's GroupPill is static; here the pill folds its group, so it's a button. */}
            <div className="flex items-center gap-2 ps-[calc(var(--row-start)-4px)] pe-4 pb-2">
              <button
                type="button"
                id={`group-${status}`}
                aria-expanded={!isFolded}
                onClick={() => fold(status)}
                className={cn(
                  "flex h-8 items-center gap-2 rounded-full ps-2 pe-3.5 font-medium text-[14px] text-foreground transition-[filter,scale] duration-150 ease-out hover:brightness-[0.97] active:scale-[0.97] motion-reduce:transition-none",
                  TASK_STATUS[status].pill,
                  focusRing,
                )}
              >
                <StatusIcon status={status} ink className="size-[18px]" />
                {TASK_STATUS[status].label}
              </button>
              <span className="grid h-7 min-w-7 place-items-center rounded-md bg-foreground/[0.06] px-1.5 text-[13.5px] text-muted-foreground tabular-nums">
                {count}
              </span>
              <button
                type="button"
                aria-label={`New ${TASK_STATUS[status].label} task`}
                onClick={() => setAdding(status)}
                className={cn(trigger, "size-7 text-foreground/70 hover:text-foreground")}
              >
                <Plus className="size-[18px]" aria-hidden="true" />
              </button>
            </div>
            <Fold open={!isFolded}>
              <ul className="ms-(--row-start) border-border/60 border-t">
                {addingStatus === status ? (
                  <NewTask onAdd={(title) => onAdd(title, status)} onCancel={() => setAdding(null)} />
                ) : null}
                {rows.map((task) => (
                  <Row key={task.id} task={task} shown={shown} motion={motion} />
                ))}
              </ul>
            </Fold>
          </section>
        );
      })}
    </div>
  );
}
