import type { ReactElement, ReactNode } from "react";

import { cn } from "cn";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Priority, TaskStatus } from "@/data/crm";
import { TASK_STATUS } from "@/data/crm";

/*
 * The page kit, in the Panelo Pro style (Task Board Dashboard shell, Issue Tracker parts).
 * Every screen takes its surfaces, controls, glyphs and motion from here, so screens
 * cannot drift apart. Change a value here and every page follows.
 *
 * Ground   the app's grey behind the sidebar and top bar (one step toward the ink)
 * Sheet    the white work surface every page renders into (the layout draws it)
 * Type     22px semibold page title · 14px rows and titles · 13.5px nav, menus, inputs ·
 *          12.5px chips and meta · IDs in mono 11.5–12.5px, muted
 * Greys    always `foreground` at an alpha: fills 0.055 (hover 0.09), row hover 0.04, hairlines border/60–70
 * Colour   only status, people and labels carry colour, from the tone tokens in globals.css
 * Depth    flat: no card borders on grouped rows, no gradients; `popup` is the only floating shadow
 * Motion   ease-[cubic-bezier(0.23,1,0.32,1)] for responses, DRAWER for panels, press scale 0.97
 */

export const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** The app ground behind the sidebar and top bar: the page tone, a step toward the ink. */
export const ground = "bg-[color-mix(in_oklab,var(--background),var(--foreground)_3%)]";

/** The white work sheet every page renders into, inset from the ground. */
export const sheet =
  "relative min-h-0 flex-1 overflow-hidden bg-background lg:m-2.5 lg:mt-0 lg:rounded-xl lg:border lg:border-border/70";

/** Page padding inside the sheet. */
export const PAGE = "px-4 pt-7 pb-8 sm:px-6";

/** Page title + one-line description, the Task Board greeting rhythm. */
export function PageTitle({
  title,
  description,
  actions,
}: {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h1 className="font-semibold text-[22px] leading-7 tracking-tight">{title}</h1>
        {description ? <p className="mt-1.5 text-[15px] text-foreground/70 leading-6">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-1.5">{actions}</div> : null}
    </div>
  );
}

/** A destination as wide as its label, on a grey one step darker than the ground. */
export const pill = cn(
  "inline-flex h-[26px] min-w-0 max-w-full items-center gap-1.5 rounded-md bg-foreground/[0.055] px-2 text-[13.5px] text-foreground/85 transition-[background-color,color,box-shadow,scale] duration-150 ease-out hover:bg-foreground/[0.09] hover:text-foreground active:scale-[0.97] motion-reduce:transition-none",
  focusRing,
);

/** The pill you're on lifts to white. Pair with `aria-current`. */
export const current =
  "bg-background text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.08),0_0_0_0.5px_rgb(0_0_0/0.06)] hover:bg-background";

/** A read-only chip (labels, relations, meta); add a hover fill and a press when it toggles something. */
export const tag =
  "inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-foreground/[0.055] px-1.5 text-[12.5px] text-foreground/85";

/** Square icon button: size-8 in toolbars, override to size-7 in panels and size-6 in rows. */
export const iconButton = cn(
  "grid size-8 shrink-0 place-items-center rounded-lg text-foreground/75 transition-[background-color,color,scale] duration-150 ease-out hover:bg-foreground/[0.06] hover:text-foreground active:scale-[0.94] disabled:opacity-35 motion-reduce:transition-none",
  focusRing,
);

/** Toolbar button on the sheet (Filter, Customize, Add): white, hairline ring, 13px medium. */
export const outlineButton = cn(
  "flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-card px-3 font-medium text-[13px] ring-1 ring-border/80 transition-[background-color,scale] duration-150 hover:bg-muted active:scale-[0.97] aria-expanded:bg-muted motion-reduce:transition-none [&_svg]:size-4 [&_svg]:text-muted-foreground",
  focusRing,
);

/** The one primary action on a surface: solid ink. */
export const primaryButton = cn(
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-foreground px-3 font-medium text-[13px] text-background transition-[opacity,scale] duration-150 hover:opacity-85 active:scale-[0.97] motion-reduce:transition-none [&_svg]:size-4",
  focusRing,
);

/** Underline view tabs (List / Kanban / Calendar) that sit on a hairline. */
export const viewTab = (on: boolean) =>
  cn(
    "relative flex h-10 shrink-0 items-center gap-1.5 text-[13.5px] transition-colors duration-150 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:transition-colors [&_svg]:size-4",
    on
      ? "font-medium text-foreground after:bg-foreground [&_svg]:text-foreground"
      : "text-muted-foreground after:bg-transparent hover:text-foreground [&_svg]:text-muted-foreground",
    focusRing,
    // Tabs live in a clipping scroller (viewTabNav), so the ring is drawn inside the tab.
    "focus-visible:ring-inset",
  );

/**
 * The tabs' own scroller: sideways only, no visible bar, an edge fade when it overflows (phones),
 * and pulled 1px down so the active underline covers the hairline instead of being clipped by it.
 */
export const viewTabNav =
  "-mb-px flex min-w-0 items-end gap-3.5 overflow-x-auto overflow-y-hidden overscroll-x-contain scroll-fade-x scrollbar-none sm:gap-5";

/** Hairline under the view tabs. */
export const viewTabBar = "flex items-end justify-between gap-3 border-border/70 border-b";

/** Menu rows at 13px with the stock check moved to the end. */
export const menuCheck =
  "gap-2.5 rounded-lg py-1.5 ps-2 pe-8 text-[13px] [&>span:first-child]:start-auto [&>span:first-child]:end-2";

/** The one shadow for menus, popovers and hover cards; static surfaces stay flat. */
export const popup = "shadow-[0_12px_32px_-8px_rgb(0_0_0/0.18),0_2px_6px_rgb(0_0_0/0.06)]";

/** Something that appears (a row, a group, an empty state) fades up 2px into place. */
export const arrive =
  "transition-[opacity,translate,background-color] duration-200 ease-out starting:-translate-y-0.5 starting:opacity-0 motion-reduce:transition-none";

/** The curve panels and drawers travel on. */
export const DRAWER = "ease-[cubic-bezier(0.32,0.72,0,1)]";

/** Side panel for one record: overlays below xl, sits beside the list from xl. */
export const sidePanel = cn(
  "absolute inset-y-0 end-0 z-10 flex w-[min(22rem,100%)] flex-col border-border/60 border-s bg-background transition-[translate,opacity] duration-300 starting:translate-x-6 starting:opacity-0 motion-reduce:transition-none xl:static rtl:starting:-translate-x-6",
  DRAWER,
);

/** Small tinted stat surface (Task Board stat cards): white card, hairline ring, no shadow. */
export const statCard =
  "rounded-xl bg-card p-4 ring-1 ring-border/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Kanban column: a grey well holding white cards. */
export const boardColumn = "flex w-[17.5rem] shrink-0 flex-col rounded-xl bg-foreground/[0.035] p-1.5";
/** Kanban card on a column. */
export const boardCard = cn(
  "rounded-lg bg-card p-3 ring-1 ring-border/70 transition-[box-shadow,scale] duration-150 hover:ring-border",
  focusRing,
);

/** Properties grid in side panels: muted label, 13px value. */
export const propertyRow = "grid min-h-8 grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-2 text-[13px]";

/** Height that eases open and shut (grid rows 0fr → 1fr); folded content is inert so focus skips it. */
export function Fold({ open, children }: { readonly open: boolean; readonly children: ReactNode }) {
  return (
    <div
      inert={!open}
      className={cn(
        "grid transition-[grid-template-rows,opacity] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
        open ? "grid-rows-[1fr] opacity-100 duration-250" : "grid-rows-[0fr] opacity-0 duration-200",
      )}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

/*
 * The one tooltip. Waits 400ms on first hover (so passing the pointer over a toolbar shows
 * nothing), then neighbours open at once with no animation (Base UI's `data-instant`), so moving
 * along the rail reads as one label following the pointer. It fades and scales from 0.97 out of
 * its trigger in 125ms, leaves faster than it came, has no arrow, and shows a shortcut as a keycap.
 */
const HINT =
  "gap-2 rounded-[7px] px-2 py-1 font-medium text-[12px] leading-4 shadow-[0_6px_16px_-4px_rgb(0_0_0/0.25),0_1px_3px_rgb(0_0_0/0.12)] " +
  // Replace the wrapper's keyframes (slide + zoom) with a short interruptible transition.
  "data-open:animate-none data-closed:animate-none data-[state=delayed-open]:animate-none " +
  "transition-[opacity,scale] duration-125 ease-[cubic-bezier(0.23,1,0.32,1)] data-starting-style:scale-[0.97] data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-75 data-instant:duration-0 motion-reduce:transition-none " +
  // The wrapper draws an arrow (aria-hidden) as the popup's last child; this style has none.
  "[&>[aria-hidden=true]:last-child]:hidden";

export function Hint({
  label,
  shortcut,
  side = "right",
  children,
}: {
  readonly label: string;
  readonly shortcut?: string;
  readonly side?: "top" | "right" | "bottom" | "left";
  readonly children: ReactElement;
}) {
  return (
    <Tooltip>
      <TooltipTrigger delay={400} render={children} />
      {/* An 8px gap from the trigger (the hidden arrow takes no space). */}
      <TooltipContent side={side} sideOffset={8} className={HINT}>
        {label}
        {shortcut ? (
          <kbd className="rounded-[4px] bg-background/15 px-1 font-medium font-sans text-[11px] text-background/80">
            {shortcut}
          </kbd>
        ) : null}
      </TooltipContent>
    </Tooltip>
  );
}

/** Keyboard hint in rows and buttons. */
export function Keycap({ children, className }: { readonly children: ReactNode; readonly className?: string }) {
  return (
    <kbd
      className={cn(
        "grid h-[18px] min-w-[18px] place-items-center rounded-[5px] px-1 font-sans text-[10.5px] text-muted-foreground ring-1 ring-border",
        className,
      )}
    >
      {children}
    </kbd>
  );
}

/** Empty state: two centred lines, no illustration, no card. */
export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly action?: ReactNode;
  readonly className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-1 px-6 py-16 text-center", arrive, className)}>
      <p className="font-medium text-[14px]">{title}</p>
      {description ? <p className="max-w-sm text-[13.5px] text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

/** One glyph per status, drawn on a 16px grid. */
const STATUS_GLYPH: Record<TaskStatus, ReactNode> = {
  done: (
    <>
      <circle cx="8" cy="8" r="7" fill="currentColor" />
      <path
        d="M5 8.25 7 10.25l4-4.5"
        stroke="var(--background)"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  canceled: (
    <>
      <circle cx="8" cy="8" r="7" fill="currentColor" />
      <path d="m5.75 5.75 4.5 4.5m0-4.5-4.5 4.5" stroke="var(--background)" strokeWidth="1.6" strokeLinecap="round" />
    </>
  ),
  review: (
    <>
      <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="8" cy="8" r="3.25" fill="currentColor" />
    </>
  ),
  progress: (
    <>
      <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.5" />
      <path d="M4.25 8h7.5A3.75 3.75 0 0 1 4.25 8Z" fill="currentColor" />
      <path d="M4.25 8h7.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </>
  ),
  todo: <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.5" />,
  backlog: (
    <circle
      cx="8"
      cy="8"
      r="6.25"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeDasharray="1.6 2.3"
      strokeLinecap="round"
    />
  ),
};

/*
 * Status glyphs on a 16px grid. Backlog is a dashed ring, todo an empty one, in progress
 * fills the lower half, in review is a ring around a solid dot, done is a solid disc with
 * a check. `ink` draws them in the current colour (as on group pills) instead of the status colour.
 */
export function StatusIcon({
  status,
  className,
  ink,
}: {
  readonly status: TaskStatus;
  readonly className?: string;
  readonly ink?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={cn("size-4 shrink-0", !ink && TASK_STATUS[status].icon, className)}
      aria-hidden="true"
    >
      {STATUS_GLYPH[status]}
    </svg>
  );
}

/** Priority as bars inside a rounded box; urgent is a filled box with a bang, none an empty box. */
export function PriorityIcon({ priority, className }: { readonly priority: Priority; readonly className?: string }) {
  if (priority === "urgent") {
    return (
      <svg viewBox="0 0 16 16" className={cn("size-4 shrink-0 text-tone-orange-solid", className)} aria-hidden="true">
        <rect x="1.5" y="1.5" width="13" height="13" rx="3.5" fill="currentColor" />
        <path d="M8 4.75v4" stroke="var(--background)" strokeWidth="1.75" strokeLinecap="round" />
        <circle cx="8" cy="11.25" r="1" fill="var(--background)" />
      </svg>
    );
  }
  const on = { high: 3, medium: 2, low: 1, none: 0 }[priority];
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={cn("size-4 shrink-0 text-foreground", className)}
      aria-hidden="true"
    >
      <rect
        x="1.75"
        y="1.75"
        width="12.5"
        height="12.5"
        rx="3.25"
        stroke="currentColor"
        strokeWidth="1.5"
        opacity={0.85}
      />
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          x={4.5 + i * 2.6}
          y="4.75"
          width="1.6"
          height="6.5"
          rx="0.8"
          fill="currentColor"
          opacity={i < on ? 1 : 0.18}
        />
      ))}
    </svg>
  );
}

/**
 * A person as a rounded square: their photo when there is one, otherwise initials on their tone.
 * A dashed square when nobody owns it. Decorative by default; pass `label` when it stands alone.
 */
export function Face({
  person,
  className,
  label,
}: {
  readonly person?: {
    readonly name: string;
    readonly initials: string;
    readonly tone: string;
    readonly avatar?: string;
  };
  readonly className?: string;
  readonly label?: string;
}) {
  if (!person) {
    return (
      <span
        aria-hidden="true"
        className={cn("size-5 shrink-0 rounded-[5px] border border-muted-foreground/50 border-dashed", className)}
      />
    );
  }
  return (
    <span
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      className={cn(
        "grid size-5 shrink-0 place-items-center overflow-hidden rounded-[5px] font-semibold text-[9px] text-white tracking-[-0.02em]",
        person.tone,
        className,
      )}
    >
      {person.avatar ? (
        // biome-ignore lint/performance/noImgElement: tiny decorative portrait; next/image adds nothing at 20px.
        <img src={person.avatar} alt="" className="size-full object-cover" />
      ) : (
        person.initials
      )}
    </span>
  );
}

/** Overlapping faces; `ring` should match the surface they sit on. */
export function FaceStack({
  people,
  className = "size-5",
  ring = "ring-card",
}: {
  readonly people: readonly {
    readonly name: string;
    readonly initials: string;
    readonly tone: string;
    readonly avatar?: string;
  }[];
  readonly className?: string;
  readonly ring?: string;
}) {
  return (
    <span className="flex -space-x-1">
      <span className="sr-only">{people.map((p) => p.name).join(", ")}</span>
      {people.map((p) => (
        <Face key={p.name} person={p} className={cn(className, "ring-2", ring)} />
      ))}
    </span>
  );
}

/** A 6px label dot and its name, as a read-only chip. */
export function LabelChip({ name, dot }: { readonly name: string; readonly dot: string }) {
  return (
    <span className={tag}>
      <span className={cn("size-1.5 rounded-full", dot)} aria-hidden="true" />
      {name}
    </span>
  );
}

/** Status group header: tinted pill with the ink glyph, a count square, and an optional add button. */
export function GroupPill({
  status,
  count,
  children,
}: {
  readonly status: TaskStatus;
  readonly count: number;
  readonly children?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={cn(
          "inline-flex h-8 items-center gap-2 rounded-full ps-2 pe-3.5 font-medium text-[14px]",
          TASK_STATUS[status].pill,
        )}
      >
        <StatusIcon status={status} ink className="size-[18px]" />
        {TASK_STATUS[status].label}
      </span>
      <span className="grid h-7 min-w-7 place-items-center rounded-md bg-foreground/[0.06] px-1.5 text-[13px] text-muted-foreground tabular-nums">
        {count}
      </span>
      {children}
    </div>
  );
}
