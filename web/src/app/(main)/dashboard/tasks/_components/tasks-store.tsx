"use client";

import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { usePathname, useSearchParams } from "next/navigation";

import { toast } from "sonner";

import { ME, type TaskStatus } from "@/data/crm";

import { COLUMNS, type ColumnId, type Filters, ID_PREFIX, matches, NO_FILTERS, TASKS, type Task } from "./tasks-data";

/** What a board card shows; switched from Customize. */
export type Fields = { description: boolean; date: boolean; subtasks: boolean; people: boolean; counts: boolean };

/** Where the inline "new task" field is open: a board column or a list status group. */
export type Adding = ColumnId | TaskStatus | null;

type Actions = {
  update: (id: string, patch: Partial<Task>) => void;
  /** To a column, in front of `before` (or last). Order is by id, so filtered-out cards keep their place. */
  move: (id: string, column: ColumnId, before: string | null) => void;
  add: (input: { title: string; column?: ColumnId; status?: TaskStatus }) => void;
  remove: (id: string) => void;
  comment: (id: string, text: string) => void;
  setFilters: (next: Filters) => void;
  setFields: Dispatch<SetStateAction<Fields>>;
  setAdding: (where: Adding) => void;
  open: (id: string) => void;
  close: () => void;
  setDraft: (id: string, text: string) => void;
};

type Store = Actions & {
  tasks: readonly Task[];
  /** Tasks the filters let through, plus ones you just created (until the filters change). */
  visible: readonly Task[];
  filters: Filters;
  fields: Fields;
  adding: Adding;
  /** The task that just changed, tinted for a moment so the eye can follow it. */
  flash: string | null;
  /** The task in the side panel, and whether the panel is on its way out. */
  selected: string | null;
  leaving: boolean;
  /** Unsent comments by task, so closing the panel doesn't lose them. */
  drafts: Readonly<Record<string, string>>;
};

const TasksContext = createContext<Store | null>(null);

/** `?task=` is the panel's address; other params are one-shot requests the page consumes. */
function setParam(key: string, value: string | null) {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  window.history.replaceState(null, "", url);
}

/**
 * One task store for the board and the list (mounted in the route layout, so it outlives
 * switching views): a status change, a move or a new task shows up in both.
 * ponytail: client state for the demo session; swap the setters for server actions when data is real.
 */
export function TasksProvider({ children }: { readonly children: ReactNode }) {
  const [tasks, setTasks] = useState<readonly Task[]>(TASKS);
  const [filters, setFiltersState] = useState<Filters>(NO_FILTERS);
  const [fields, setFields] = useState<Fields>({
    description: true,
    date: true,
    subtasks: true,
    people: true,
    counts: true,
  });
  const [adding, setAdding] = useState<Adding>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  const [drafts, setDrafts] = useState<Readonly<Record<string, string>>>({});
  const nextId = useRef(Math.max(...TASKS.map((x) => Number(x.key.split("-")[1]))) + 1);
  const closing = useRef<number | undefined>(undefined);
  // Read by actions that act outside a state update: undo snapshots and focus return.
  const latest = useRef(tasks);
  const current = useRef<string | null>(null);

  useEffect(() => {
    latest.current = tasks;
  }, [tasks]);

  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), 900);
    return () => window.clearTimeout(id);
  }, [flash]);

  const actions = useMemo<Actions>(
    () => ({
      update: (id, patch) => {
        setTasks((all) => all.map((x) => (x.id === id ? { ...x, ...patch } : x)));
        if (patch.status || patch.column) setFlash(id);
      },
      move: (id, column, before) => {
        setTasks((all) => {
          const task = all.find((x) => x.id === id);
          if (!task) return all;
          const rest = all.filter((x) => x.id !== id);
          const at = before ? rest.findIndex((x) => x.id === before) : -1;
          rest.splice(at === -1 ? rest.length : at, 0, { ...task, column });
          return rest;
        });
        setFlash(id);
      },
      add: ({ title, column = COLUMNS[0].id, status = "todo" }) => {
        const n = nextId.current++;
        const id = `task-${n}`;
        setTasks((all) => [
          {
            id,
            key: `${ID_PREFIX}-${n}`,
            title,
            column,
            status,
            priority: "none",
            assignee: ME.id,
            labels: [],
            comments: [],
          },
          ...all,
        ]);
        setFresh((f) => new Set(f).add(id));
        setFlash(id);
      },
      // Undoable for a few seconds: the toast puts the task and its sub-tasks back where they were.
      remove: (id) => {
        const all = latest.current;
        const gone = all.flatMap((x, i) => (x.id === id || x.parent === id ? [{ x, i }] : []));
        if (!gone.length) return;
        setTasks(all.filter((x) => x.id !== id && x.parent !== id));
        if (current.current === id) {
          current.current = null;
          setSelected(null);
          setParam("task", null);
        }
        toast(`Deleted “${gone[0].x.title}”`, {
          action: {
            label: "Undo",
            onClick: () =>
              setTasks((now) => {
                const next = [...now];
                for (const { x, i } of gone) next.splice(Math.min(i, next.length), 0, x);
                return next;
              }),
          },
        });
      },
      comment: (id, text) =>
        setTasks((all) =>
          all.map((x) => (x.id === id ? { ...x, comments: [...x.comments, { who: ME.id, text, daysAgo: 0 }] } : x)),
        ),
      setFilters: (next) => {
        setFresh(new Set());
        setFiltersState(next);
      },
      setFields,
      setAdding,
      setDraft: (id, text) => setDrafts((d) => ({ ...d, [id]: text })),
      open: (id) => {
        current.current = id;
        window.clearTimeout(closing.current);
        setLeaving(false);
        setSelected(id);
        setParam("task", id);
      },
      // The panel slides out before it unmounts, so closing reads as the reverse of opening;
      // focus goes back to the card or row it was opened from.
      close: () => {
        const id = current.current;
        current.current = null;
        setLeaving(true);
        closing.current = window.setTimeout(() => {
          setSelected(null);
          setLeaving(false);
          setParam("task", null);
          document.querySelector<HTMLElement>(`[data-task="${id}"]`)?.focus({ preventScroll: true });
        }, 200);
      },
    }),
    [],
  );

  const visible = tasks.filter((x) => fresh.has(x.id) || matches(x, filters, tasks));

  return (
    <TasksContext.Provider
      value={{ ...actions, tasks, visible, filters, fields, adding, flash, selected, leaving, drafts }}
    >
      {children}
    </TasksContext.Provider>
  );
}

export function useTasks() {
  const store = useContext(TasksContext);
  if (!store) throw new Error("useTasks must be used inside <TasksProvider>");
  return store;
}

/**
 * The URL contract: `?task=<id>` opens the panel, `?assignee=me` shows only my tasks, `?new=1`
 * opens the add-task field. The last two are consumed, so following the same link again works.
 */
export function TasksUrl() {
  const params = useSearchParams();
  const pathname = usePathname();
  const { open, setFilters, setAdding } = useTasks();
  const task = params.get("task");
  const mine = params.get("assignee") === "me";
  const create = params.has("new");
  const list = pathname.endsWith("/list");

  useEffect(() => {
    if (task) open(task);
  }, [task, open]);

  useEffect(() => {
    if (!mine) return;
    setFilters({ ...NO_FILTERS, assignee: [ME.id] });
    setParam("assignee", null);
  }, [mine, setFilters]);

  useEffect(() => {
    if (!create) return;
    setAdding(list ? "todo" : COLUMNS[0].id);
    setParam("new", null);
  }, [create, list, setAdding]);

  return null;
}
