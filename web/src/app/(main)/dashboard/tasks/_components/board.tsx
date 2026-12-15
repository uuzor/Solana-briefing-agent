"use client";

import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Bin,
  CalendarDays,
  ChevronDown,
  Folder,
  GitBranch,
  MessageSquare,
  MoreHorizontal,
  Plus,
} from "@keyline-icons/react";
import { cn } from "cn";

import {
  EmptyState,
  FaceStack,
  Fold,
  focusRing,
  outlineButton,
  PriorityIcon,
  popup,
  StatusIcon,
} from "@/app/(main)/dashboard/_components/page-chrome";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PRIORITIES, PRIORITY, type Priority, personOf, TASK_STATUS, TASK_STATUSES, type TaskStatus } from "@/data/crm";
import { useIsMobile } from "@/hooks/use-mobile";
import { formatDate } from "@/lib/utils";

import {
  COLUMNS,
  type ColumnId,
  columnOf,
  dueDate,
  filterCount,
  NO_FILTERS,
  STATUS_CHIP,
  type Task,
} from "./tasks-data";
import { type Fields, useTasks } from "./tasks-store";

/* -------------------------------------------------------------------------- */
/*  Kanban board (Task Board). Pointer drag lifts the card (tilted, shadowed)  */
/*  and leaves a dashed slot where it will land. Keyboard: focus a card,       */
/*  ←/→ moves it between columns, ↑/↓ reorders, Enter opens it. Escape cancels */
/*  a drag. State lives in the route's store, so the list agrees with it.      */
/* -------------------------------------------------------------------------- */

type Over = { col: ColumnId; index: number; before: string | null };
type Drag = { id: string; w: number; h: number; ox: number; oy: number; x: number; y: number; over: Over | null };

const order = COLUMNS.map((c) => c.id);
const chip = "inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 font-medium text-[11.5px]";
const meta =
  "flex items-center gap-1.5 text-[12px] text-muted-foreground [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-foreground/55";
const menuItem =
  "gap-2.5 rounded-lg py-1.5 ps-2 pe-8 text-[13px] [&>span:first-child]:start-auto [&>span:first-child]:end-2";

/** Clicks on a card's own controls, or on menus opened from it, aren't "open this task". */
const isCardClick = (event: MouseEvent<HTMLElement>) => {
  const target = event.target as HTMLElement;
  return event.currentTarget.contains(target) && !target.closest("a, button, input, label");
};

function StatusChip({ status }: { readonly status: TaskStatus }) {
  return (
    <span className={cn(chip, STATUS_CHIP[status])}>
      <StatusIcon status={status} ink className="size-3" />
      {TASK_STATUS[status].label}
    </span>
  );
}

/** The card's own menu: status, priority, column, delete. Every change goes through the store. */
function CardMenu({ task }: { readonly task: Task }) {
  const { update, move, remove } = useTasks();
  // A side submenu flips but never slides along the edge; on phones neither side has room, so it drops below.
  const sub = { collisionPadding: 8, ...(useIsMobile() ? ({ side: "bottom", sideOffset: 4 } as const) : {}) };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${task.title} options`}
        onPointerDown={(e: ReactPointerEvent) => e.stopPropagation()}
        className={cn(
          "relative ms-auto -me-1 grid size-6 place-items-center rounded-md text-muted-foreground transition-[background-color,color,scale] duration-150 ease-out before:absolute before:-inset-1 hover:bg-foreground/[0.05] hover:text-foreground active:scale-[0.94] aria-expanded:bg-foreground/[0.05] motion-reduce:transition-none",
          focusRing,
        )}
      >
        <MoreHorizontal className="size-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={8} className={cn(popup, "w-48 rounded-xl")}>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="gap-2.5 rounded-lg text-[13px]">
            <StatusIcon status={task.status} />
            Status
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent {...sub} className={cn(popup, "w-44 rounded-xl")}>
            <DropdownMenuRadioGroup
              value={task.status}
              onValueChange={(v) => update(task.id, { status: v as TaskStatus })}
            >
              {TASK_STATUSES.map((s) => (
                <DropdownMenuRadioItem key={s} value={s} className={menuItem}>
                  <StatusIcon status={s} />
                  {TASK_STATUS[s].label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="gap-2.5 rounded-lg text-[13px]">
            <PriorityIcon priority={task.priority} />
            Priority
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent {...sub} className={cn(popup, "w-40 rounded-xl")}>
            <DropdownMenuRadioGroup
              value={task.priority}
              onValueChange={(v) => update(task.id, { priority: v as Priority })}
            >
              {PRIORITIES.map((p) => (
                <DropdownMenuRadioItem key={p} value={p} className={menuItem}>
                  <PriorityIcon priority={p} />
                  {PRIORITY[p]}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="gap-2.5 rounded-lg text-[13px]">
            <span className={cn("mx-[3px] size-2.5 rounded-[3px]", columnOf(task.column).swatch)} aria-hidden="true" />
            Move to
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent {...sub} className={cn(popup, "w-48 rounded-xl")}>
            <DropdownMenuRadioGroup value={task.column} onValueChange={(v) => move(task.id, v as ColumnId, null)}>
              {COLUMNS.map((c) => (
                <DropdownMenuRadioItem key={c.id} value={c.id} className={menuItem}>
                  <span className={cn("size-2.5 rounded-[3px]", c.swatch)} aria-hidden="true" />
                  {c.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onClick={() => remove(task.id)}
          className="gap-2.5 rounded-lg text-[13px]"
        >
          <Bin aria-hidden="true" />
          Delete task
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Sub-tasks fold open into a checklist you can tick; the count says how many are done. */
function Subtasks({ items }: { readonly items: readonly Task[] }) {
  const { update } = useTasks();
  const [open, setOpen] = useState(false);
  const done = items.filter((s) => s.status === "done").length;
  return (
    <div className="flex flex-col">
      <button
        type="button"
        aria-expanded={open}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => setOpen(!open)}
        className={cn(
          meta,
          "-mx-1 w-fit rounded-md px-1 py-0.5 transition-[background-color,color,scale] duration-150 ease-out hover:bg-foreground/[0.04] hover:text-foreground active:scale-[0.97] motion-reduce:transition-none",
          focusRing,
        )}
      >
        <GitBranch aria-hidden="true" />
        {open ? "Hide" : "View"} {items.length} subtasks
        <span className="text-muted-foreground/70 tabular-nums">
          · {done}/{items.length}
        </span>
        <ChevronDown
          className={cn(
            "transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
            open && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>
      <Fold open={open}>
        <ul
          className="mt-1.5 flex flex-col gap-1.5 border-border/70 border-s ps-3"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {items.map((s) => (
            <li key={s.id}>
              {/* biome-ignore lint/a11y/noLabelWithoutControl: the Checkbox inside renders the control (a button). */}
              <label className="flex cursor-pointer items-center gap-2 text-[12.5px]">
                <Checkbox
                  checked={s.status === "done"}
                  onCheckedChange={(checked) => update(s.id, { status: checked === true ? "done" : "todo" })}
                  className="size-3.5 rounded-[3px] [&_svg]:size-3"
                />
                <span
                  className={cn(
                    "min-w-0 truncate",
                    s.status === "done" && "text-muted-foreground line-through decoration-muted-foreground/50",
                  )}
                >
                  {s.title}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </Fold>
    </div>
  );
}

/**
 * A task: status and priority on top, then the title, an optional two-line description,
 * the date and subtasks; people and counts sit in a footer under a hairline. Counts that
 * are zero are left out rather than shown as 0, and each part can be switched off from Customize.
 */
function TaskCard({
  task,
  fields,
  subs,
  lifted,
  flash,
  selected,
}: {
  readonly task: Task;
  readonly fields: Fields;
  readonly subs: readonly Task[];
  readonly lifted?: boolean;
  readonly flash?: boolean;
  readonly selected?: boolean;
}) {
  const people = [task.assignee, ...(task.collaborators ?? [])].map(personOf).filter((p) => p !== undefined);
  const comments = task.comments.length;
  const footer = (fields.people && people.length) || (fields.counts && (comments || task.files));
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl bg-card shadow-xs ring-1 ring-border/70",
        selected && "ring-foreground/30",
        lifted && popup,
      )}
    >
      {/* The change ring: on at once, then fades, so a moved or edited card can be followed. */}
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 z-10 rounded-xl ring-2 ring-tone-blue-solid ring-inset transition-opacity duration-700 ease-out motion-reduce:transition-none",
          flash ? "opacity-100 duration-0" : "opacity-0",
        )}
      />
      <div className="flex flex-col p-3.5 pb-3">
        <div className="flex items-center gap-1.5">
          <StatusChip status={task.status} />
          <span className={cn(chip, "bg-foreground/[0.05] text-foreground/60")}>{PRIORITY[task.priority]}</span>
          {lifted ? null : <CardMenu task={task} />}
        </div>
        <h3 className="mt-3 text-pretty break-words font-medium text-[14.5px] leading-5 tracking-[-0.01em]">
          {task.title}
        </h3>
        {fields.description && task.description ? (
          <p className="mt-1 line-clamp-2 text-pretty break-words text-[12.5px] text-muted-foreground leading-[18px]">
            {task.description}
          </p>
        ) : null}
        {(fields.date && task.due) || (fields.subtasks && subs.length) ? (
          <div className="mt-3 flex flex-col gap-1.5">
            {fields.date && task.due ? (
              <span className={cn(meta, "whitespace-nowrap")}>
                <CalendarDays aria-hidden="true" />
                <span className="sr-only">Due </span>
                {formatDate(dueDate(task.due))}
              </span>
            ) : null}
            {fields.subtasks && subs.length && !lifted ? <Subtasks items={subs} /> : null}
          </div>
        ) : null}
      </div>
      {footer ? (
        <div className="flex items-center gap-3 border-border/60 border-t px-3.5 py-2.5">
          {fields.people && people.length ? <FaceStack people={people} className="size-6 rounded-[6px]" /> : null}
          {fields.counts ? (
            <span className="ms-auto flex items-center gap-3">
              {comments ? (
                <span className={cn(meta, "tabular-nums")}>
                  <MessageSquare aria-hidden="true" />
                  <span className="sr-only">Comments: </span>
                  {comments}
                </span>
              ) : null}
              {task.files ? (
                <span className={cn(meta, "tabular-nums")}>
                  <Folder aria-hidden="true" />
                  <span className="sr-only">Files: </span>
                  {task.files}
                </span>
              ) : null}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** The inline card for a new task: type a title, Enter adds it, Escape or an empty blur cancels. */
function NewTaskCard({ onAdd, onCancel }: { readonly onAdd: (title: string) => void; readonly onCancel: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    input.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);
  return (
    <li className="rounded-xl bg-card p-3.5 shadow-xs ring-2 ring-tone-blue-solid/40">
      <input
        ref={input}
        aria-label="New task title"
        placeholder="Task title"
        autoComplete="off"
        onKeyDown={(e) => {
          const title = e.currentTarget.value.trim();
          if (e.key === "Enter" && title) onAdd(title);
          if (e.key === "Escape") onCancel();
        }}
        onBlur={(e) => !e.currentTarget.value.trim() && onCancel()}
        className="w-full bg-transparent font-medium text-base outline-none placeholder:text-muted-foreground md:text-[14.5px]"
      />
      <p className="mt-2 text-[11.5px] text-muted-foreground">Enter to add · Esc to cancel</p>
    </li>
  );
}

/** Where the lifted card will land. */
function Slot({ h }: { readonly h: number }) {
  return (
    <div
      aria-hidden="true"
      className="rounded-xl border-2 border-border border-dashed bg-background/60"
      style={{ height: h }}
    />
  );
}

export function Board() {
  const { tasks, visible, filters, setFilters, fields, adding, setAdding, add, move, open, selected, leaving, flash } =
    useTasks();
  const [drag, setDrag] = useState<Drag | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const dragRef = useRef<Drag | null>(null);
  // A drag ends in a click on whatever is under the pointer; that click isn't "open this task".
  const dragged = useRef(false);
  const columnEls = useRef<Partial<Record<ColumnId, HTMLElement | null>>>({});
  const scroller = useRef<HTMLDivElement>(null);
  const shown = (col: ColumnId) => visible.filter((t) => t.column === col && !t.parent);
  const subsOf = (id: string) => tasks.filter((t) => t.parent === id);

  const update = (next: Drag | null) => {
    dragRef.current = next;
    setDrag(next);
  };

  // Keyboard moves remount the card in its new column; put focus back on it.
  useEffect(() => {
    if (!focusId) return;
    document.querySelector<HTMLElement>(`[data-task="${focusId}"]`)?.focus();
    setFocusId(null);
  }, [focusId]);

  const place = (id: string, col: ColumnId, before: string | null) => {
    move(id, col, before);
    const list = shown(col).filter((t) => t.id !== id);
    const at = before ? list.findIndex((t) => t.id === before) : list.length;
    const title = tasks.find((t) => t.id === id)?.title ?? id;
    setStatus(`${title} moved to ${columnOf(col).label}, position ${at + 1} of ${list.length + 1}.`);
  };

  /** The column under the pointer, the slot among its visible cards, and the card that slot sits in front of. */
  const target = (x: number, y: number, id: string): Over | null => {
    for (const col of order) {
      const el = columnEls.current[col];
      const box = el?.getBoundingClientRect();
      if (!el || !box || x < box.left || x > box.right) continue;
      const cards = [...el.querySelectorAll<HTMLElement>("[data-task]")].filter((c) => c.dataset.task !== id);
      const index = cards.findIndex((c) => {
        const r = c.getBoundingClientRect();
        return y < r.top + r.height / 2;
      });
      const at = index === -1 ? cards.length : index;
      return { col, index: at, before: cards[at]?.dataset.task ?? null };
    }
    return dragRef.current?.over ?? null;
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>, task: Task) => {
    if (event.button !== 0 || event.pointerType === "touch") return;
    const card = event.currentTarget;
    const start = { x: event.clientX, y: event.clientY };

    const onMove = (e: PointerEvent) => {
      let current = dragRef.current;
      if (!current) {
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5) return;
        const box = card.getBoundingClientRect();
        current = {
          id: task.id,
          w: box.width,
          h: box.height,
          ox: start.x - box.left,
          oy: start.y - box.top,
          x: 0,
          y: 0,
          over: null,
        };
        document.body.style.cursor = "grabbing";
      }
      // Near the board's side edges the board scrolls, so off-screen columns can be reached.
      // ponytail: scrolls on pointer moves only; a rAF loop would keep it going while the pointer rests.
      const board = scroller.current;
      // biome-ignore lint/suspicious/noUnnecessaryConditions: the ref is attached after this closure's types were inferred.
      if (board) {
        const box = board.getBoundingClientRect();
        const edge = Math.min(64, box.width / 6);
        if (e.clientX > box.right - edge) board.scrollLeft += 12;
        if (e.clientX < box.left + edge) board.scrollLeft -= 12;
      }
      update({ ...current, x: e.clientX, y: e.clientY, over: target(e.clientX, e.clientY, task.id) });
    };
    const finish = (drop: boolean) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey);
      document.body.style.cursor = "";
      // biome-ignore lint/suspicious/noUnnecessaryConditions: the ref is set by pointermove after this closure was made.
      if (dragRef.current) {
        dragged.current = true;
        window.setTimeout(() => {
          dragged.current = false;
        });
      }
      const over = dragRef.current?.over;
      if (drop && over) place(task.id, over.col, over.before);
      update(null);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && finish(false);

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey);
  };

  const onKeyDown = (event: KeyboardEvent, task: Task, col: ColumnId) => {
    // Only the card itself moves; arrow keys inside its menu or checklist stay theirs.
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter") {
      event.preventDefault();
      open(task.id);
      return;
    }
    const list = shown(col);
    const i = list.findIndex((t) => t.id === task.id);
    const c = order.indexOf(col);
    // Physical arrows: in RTL, left is forward, so the column step mirrors.
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl" ? -1 : 1;
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };
    const side = (step[event.key] ?? 0) * rtl;
    let dest: [ColumnId, string | null] | null = null;
    if (event.key === "ArrowUp" && i > 0) dest = [col, list[i - 1].id];
    if (event.key === "ArrowDown" && i < list.length - 1) dest = [col, list[i + 2]?.id ?? null];
    if (event.key === "Home" && i > 0) dest = [col, list[0].id];
    if (event.key === "End" && i < list.length - 1) dest = [col, null];
    if (side && order[c + side]) dest = [order[c + side], shown(order[c + side])[i]?.id ?? null];
    if (!dest) return;
    event.preventDefault();
    place(task.id, dest[0], dest[1]);
    setFocusId(task.id);
  };

  const lifted = drag ? tasks.find((t) => t.id === drag.id) : undefined;

  if (!adding && !visible.some((t) => !t.parent) && filterCount(filters)) {
    return (
      <EmptyState
        title={filters.query ? `No tasks match “${filters.query}”` : "No tasks match these filters"}
        description="Loosen a filter to see the board again."
        action={
          <button type="button" className={outlineButton} onClick={() => setFilters(NO_FILTERS)}>
            Clear filters
          </button>
        }
      />
    );
  }

  return (
    <>
      <p id="board-hint" className="sr-only">
        Drag a card to another column, or focus it and use the arrow keys: left and right change column, up and down
        reorder, Home and End send it to the top or bottom. Enter opens it.
      </p>
      <p className="sr-only" aria-live="polite">
        {status}
      </p>

      {/* The board runs to the sheet's edges and fades there, instead of a scrollbar under the tallest
          column; wells stretch to one height. Phones snap a column at a time. */}
      <div
        ref={scroller}
        className={cn(
          "scroll-fade-x scrollbar-none -mx-4 grid scroll-px-4 auto-cols-[minmax(260px,1fr)] grid-flow-col gap-3 overflow-x-auto overflow-y-hidden overscroll-x-contain px-4 pb-2 [--scroll-fade-size:1.5rem] max-sm:snap-x max-sm:snap-mandatory sm:-mx-6 sm:scroll-px-6 sm:px-6",
          drag && "select-none",
        )}
      >
        {COLUMNS.map((col) => {
          const all = shown(col.id);
          const cards = all.filter((t) => t.id !== drag?.id);
          const slot = drag?.over?.col === col.id ? drag.over.index : -1;
          return (
            <section
              key={col.id}
              ref={(el) => {
                columnEls.current[col.id] = el;
              }}
              aria-labelledby={`col-${col.id}`}
              // 20px well, 8px inset, 12px cards: nested radius = outer − padding.
              className="flex min-w-0 snap-start flex-col rounded-[20px] bg-foreground/[0.035] p-2"
            >
              <div className="flex h-9 items-center gap-2 ps-2 pe-1">
                <span className={cn("size-2.5 shrink-0 rounded-[3px]", col.swatch)} aria-hidden="true" />
                <h2 id={`col-${col.id}`} className="min-w-0 flex-1 truncate font-medium text-[13px] text-foreground/75">
                  {col.label}
                  <span className="ms-1.5 font-normal text-muted-foreground tabular-nums">{all.length}</span>
                </h2>
                <button
                  type="button"
                  aria-label={`New task in ${col.label}`}
                  onClick={() => setAdding(col.id)}
                  className={cn(
                    "relative grid size-7 place-items-center rounded-md text-muted-foreground transition-[background-color,color,scale] duration-150 ease-out before:absolute before:-inset-0.5 hover:bg-foreground/[0.06] hover:text-foreground active:scale-[0.94] motion-reduce:transition-none",
                    focusRing,
                  )}
                >
                  <Plus className="size-4" aria-hidden="true" />
                </button>
              </div>

              <ul className="mt-1 flex flex-col gap-2.5">
                {adding === col.id ? (
                  <NewTaskCard
                    onAdd={(title) => {
                      add({ title, column: col.id });
                      setAdding(null);
                      setStatus(`${title} added to ${col.label}.`);
                    }}
                    onCancel={() => setAdding(null)}
                  />
                ) : null}
                {cards.map((task, i) => (
                  <li key={task.id} className="contents">
                    {i === slot && drag ? <Slot h={drag.h} /> : null}
                    <article
                      data-task={task.id}
                      // biome-ignore lint/a11y/noNoninteractiveTabindex: the card is the drag handle; arrows move it, Enter opens it.
                      tabIndex={0}
                      aria-roledescription="task card"
                      aria-describedby="board-hint"
                      aria-label={`${task.title}, ${TASK_STATUS[task.status].label}, ${PRIORITY[task.priority]}`}
                      onPointerDown={(e) => onPointerDown(e, task)}
                      onKeyDown={(e) => onKeyDown(e, task, col.id)}
                      onClick={(e) => {
                        // biome-ignore lint/suspicious/noUnnecessaryConditions: the ref is set when a drag ends.
                        if (!dragged.current && isCardClick(e)) open(task.id);
                      }}
                      // The card is the drag handle: no text selection; it presses unless the press is on its own controls.
                      className={cn(
                        "cursor-grab select-none rounded-xl transition-[translate,scale] duration-150 ease-out motion-reduce:transition-none [&:active:not(:has(:is(button,label):active))]:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:-translate-y-px",
                        focusRing,
                        "focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                      )}
                    >
                      <TaskCard
                        task={task}
                        fields={fields}
                        subs={subsOf(task.id)}
                        flash={flash === task.id}
                        selected={selected === task.id && !leaving}
                      />
                    </article>
                  </li>
                ))}
                {drag && slot >= cards.length ? (
                  <li className="contents">
                    <Slot h={drag.h} />
                  </li>
                ) : null}
                {!cards.length && adding !== col.id && slot < 0 ? (
                  <li className="rounded-xl border border-border border-dashed px-3 py-6 text-center text-[12.5px] text-muted-foreground">
                    {tasks.some((t) => t.column === col.id && !t.parent)
                      ? "No tasks match the filters"
                      : "No tasks yet"}
                  </li>
                ) : null}
              </ul>
            </section>
          );
        })}
      </div>

      {drag && lifted ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed top-0 left-0 z-50"
          style={{ width: drag.w, transform: `translate(${drag.x - drag.ox}px, ${drag.y - drag.oy}px) rotate(3deg)` }}
        >
          <TaskCard task={lifted} fields={fields} subs={subsOf(lifted.id)} lifted />
        </div>
      ) : null}
    </>
  );
}
