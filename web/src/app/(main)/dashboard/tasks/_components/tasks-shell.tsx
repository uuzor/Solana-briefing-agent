"use client";

import { type ReactNode, type UIEvent, useEffect, useRef } from "react";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Columns3, List, ListFilter, Plus, SlidersHorizontal } from "@keyline-icons/react";
import { cn } from "cn";

import {
  Face,
  menuCheck,
  outlineButton,
  PAGE,
  PageTitle,
  PriorityIcon,
  popup,
  StatusIcon,
  sidePanel,
  viewTab,
  viewTabBar,
  viewTabNav,
} from "@/app/(main)/dashboard/_components/page-chrome";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ME, PRIORITIES, PRIORITY, TASK_STATUS, TASK_STATUSES } from "@/data/crm";

import { TaskDetail } from "./task-detail";
import { COLUMNS, type Filters, filterCount, NO_FILTERS } from "./tasks-data";
import { type Fields, useTasks } from "./tasks-store";

const VIEWS = [
  { label: "List view", href: "/dashboard/tasks/list", icon: List },
  { label: "Kanban", href: "/dashboard/tasks", icon: Columns3 },
] as const;

const FIELDS: { key: keyof Fields; label: string }[] = [
  { key: "description", label: "Description" },
  { key: "date", label: "Due date" },
  { key: "subtasks", label: "Subtasks" },
  { key: "people", label: "People" },
  { key: "counts", label: "Comments and files" },
];

const edgeMask = "[mask-image:linear-gradient(to_bottom,black,transparent)]";
const sectionLabel = "text-[11.5px] text-muted-foreground";
const menuRow = cn(menuCheck, "rounded-lg");
const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

/** The board's Filter menu (Task Board): status and priority checklists, plus "assigned to me". */
function FilterMenu() {
  const { filters, setFilters } = useTasks();
  const active = filterCount(filters);
  const toggle = <K extends "status" | "priority" | "assignee">(key: K, value: Filters[K][number], on: boolean) => {
    const list = filters[key] as readonly string[];
    setFilters({ ...filters, [key]: on ? [...list, value] : list.filter((v) => v !== value) });
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={active ? `Filter, ${active} active` : "Filter"}
        // Active filters tint the button rather than fill it, so the label keeps full contrast in both modes.
        // Phones show only the icon (and the count), so the button squares up beside the view tabs.
        className={cn(
          outlineButton,
          active
            ? "bg-tone-violet-bg ring-tone-violet-border hover:bg-tone-violet-bg max-sm:px-2.5 [&_svg]:text-tone-violet-solid"
            : "max-sm:w-8 max-sm:justify-center max-sm:px-0",
        )}
      >
        <ListFilter aria-hidden="true" />
        {/* Phones keep the icon so the view tabs fit beside it. */}
        <span className="max-sm:sr-only">Filter</span>
        {active ? <span className="text-muted-foreground tabular-nums">{active}</span> : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={8} className={cn(popup, "w-56 rounded-xl")}>
        {/* Base UI: a menu label must sit inside the group it names. */}
        <DropdownMenuGroup>
          <DropdownMenuLabel className={sectionLabel}>Status</DropdownMenuLabel>
          {TASK_STATUSES.map((s) => (
            <DropdownMenuCheckboxItem
              key={s}
              checked={filters.status.includes(s)}
              onCheckedChange={(on: boolean) => toggle("status", s, on)}
              className={menuRow}
            >
              <StatusIcon status={s} />
              {TASK_STATUS[s].label}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel className={sectionLabel}>Priority</DropdownMenuLabel>
          {PRIORITIES.map((p) => (
            <DropdownMenuCheckboxItem
              key={p}
              checked={filters.priority.includes(p)}
              onCheckedChange={(on: boolean) => toggle("priority", p, on)}
              className={menuRow}
            >
              <PriorityIcon priority={p} />
              {PRIORITY[p]}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem
          checked={filters.assignee.includes(ME.id)}
          onCheckedChange={(on: boolean) => toggle("assignee", ME.id, on)}
          className={menuRow}
        >
          <Face person={ME} />
          Assigned to me
        </DropdownMenuCheckboxItem>
        {active ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setFilters(NO_FILTERS)} className="rounded-lg text-[13px]">
              Clear filters
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function CustomizeMenu() {
  const { fields, setFields } = useTasks();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(outlineButton, "hidden md:flex")}>
        <SlidersHorizontal aria-hidden="true" />
        Customize
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={8} className={cn(popup, "w-52 rounded-xl")}>
        <DropdownMenuGroup>
          <DropdownMenuLabel className={sectionLabel}>Show on cards</DropdownMenuLabel>
          {FIELDS.map((f) => (
            <DropdownMenuCheckboxItem
              key={f.key}
              checked={fields[f.key]}
              onCheckedChange={(on: boolean) => setFields((x) => ({ ...x, [f.key]: on }))}
              className={menuRow}
            >
              {f.label}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The Tasks frame both views share (Task Board): title, the List / Kanban tabs with the
 * toolbar on their right, the view itself, and the task panel (Issue Tracker) sliding in
 * from the end edge: beside the view from xl, over it below.
 */
export function TasksShell({ children }: { readonly children: ReactNode }) {
  const pathname = usePathname();
  const list = pathname.endsWith("/list");
  const { tasks, selected, leaving, close, setAdding } = useTasks();
  const task = tasks.find((t) => t.id === selected);
  const edge = useRef<HTMLDivElement>(null);

  // Escape closes the panel, unless a menu, popover or text field is the one listening.
  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || isTyping(e.target)) return;
      if (e.target instanceof HTMLElement && e.target.closest('[role="menu"], [role="listbox"], [role="dialog"]'))
        return;
      close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, close]);

  // Scroll-edge softening: each layer fades in over the first 15px of scroll.
  // Opacity goes on the layers, never the parent, so the backdrop blur keeps working.
  const onScroll = (event: UIEvent<HTMLElement>) => {
    const opacity = String(Math.min(1, event.currentTarget.scrollTop / 15));
    for (const layer of edge.current?.querySelectorAll<HTMLElement>("[data-layer]") ?? [])
      layer.style.opacity = opacity;
  };

  return (
    <div className="relative flex h-full">
      <div className="relative min-w-0 flex-1">
        <main aria-label="Tasks" onScroll={onScroll} className="h-full overflow-y-auto [scrollbar-gutter:stable]">
          <div className={PAGE}>
            <PageTitle
              title="Tasks"
              description="Follow-ups, onboarding and renewals for the whole team, in one place."
            />

            {/* Views as underline tabs; the actions on the right act on whichever view is showing. */}
            <div className={cn(viewTabBar, "mt-7")}>
              <nav aria-label="Task views" className={viewTabNav}>
                {VIEWS.map((v) => {
                  const on = list === v.href.endsWith("/list");
                  return (
                    <Link
                      key={v.href}
                      href={selected ? `${v.href}?task=${selected}` : v.href}
                      aria-current={on ? "page" : undefined}
                      className={cn(viewTab(on), "active:scale-[0.97]")}
                    >
                      <v.icon aria-hidden="true" />
                      {v.label}
                    </Link>
                  );
                })}
              </nav>

              {/* 32px buttons sit 4px off the hairline, so they centre on the 40px tabs beside them. */}
              <div className="flex shrink-0 items-center gap-1.5 pb-1">
                {list ? null : <FilterMenu />}
                <button
                  type="button"
                  onClick={() => setAdding(list ? "todo" : COLUMNS[0].id)}
                  className={cn(outlineButton, "hidden sm:flex")}
                >
                  <Plus aria-hidden="true" />
                  Add task
                </button>
                {list ? null : <CustomizeMenu />}
              </div>
            </div>

            <div className={list ? "mt-4" : "mt-5"}>{children}</div>
          </div>
        </main>

        <div ref={edge} aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-20 h-6">
          <div data-layer className={`absolute inset-x-0 top-0 h-6 opacity-0 backdrop-blur-[1px] ${edgeMask}`} />
          <div data-layer className={`absolute inset-x-0 top-0 h-4 opacity-0 backdrop-blur-[4px] ${edgeMask}`} />
          <div
            data-layer
            // ui-audit-ignore: a scroll-edge fade, not a surface gradient
            className="absolute inset-x-0 top-0 h-6 bg-linear-to-b from-background to-transparent opacity-0"
          />
        </div>
      </div>

      {/* The open task slides in from the end edge and leaves the way it came. */}
      {task ? (
        <div
          className={cn(
            sidePanel,
            "z-30 shadow-[-12px_0_32px_-16px_rgb(0_0_0/0.18)] xl:shadow-none",
            leaving && "translate-x-6 opacity-0 duration-200 rtl:-translate-x-6",
          )}
        >
          <TaskDetail task={task} />
        </div>
      ) : null}
    </div>
  );
}
