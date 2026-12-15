"use client";

import type { ReactNode } from "react";

import Link from "next/link";

import { ArrowRight } from "@keyline-icons/react";
import { cn } from "cn";

import { focusRing, StatusIcon } from "@/app/(main)/dashboard/_components/page-chrome";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { TaskStatus } from "@/data/crm";

/**
 * A row on hairlines (Issue Tracker): content-edge rule below. A row that just changed tints
 * blue and fades back; if it moved (remounted in a new group) it also fades up into place.
 * Rows present on load don't animate.
 */
export const rowClass = (flash: boolean) =>
  cn(
    "group/row flex min-h-10 items-center gap-2.5 border-border/60 border-b py-2 transition-[background-color] duration-700 ease-[ease] motion-reduce:transition-none",
    // The tint snaps on (background isn't in this transition) and fades back over 700ms when it lifts.
    flash &&
      "bg-tone-blue-solid/10 transition-[opacity,translate] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] starting:-translate-y-0.5 starting:opacity-0",
  );

/** The count square beside a heading or group pill. */
export const countSquare =
  "grid h-6 min-w-6 place-items-center rounded-md bg-foreground/[0.06] px-1.5 text-[12.5px] text-muted-foreground tabular-nums";

/** Section heading: 14px title, count square, and a quiet link to the screen behind it. */
export function SectionHead({
  id,
  title,
  count,
  href,
  linkLabel,
  children,
}: {
  readonly id: string;
  readonly title: string;
  readonly count?: number;
  readonly href?: string;
  readonly linkLabel?: string;
  readonly children?: ReactNode;
}) {
  return (
    <div className="flex min-h-10 items-center gap-2 pb-2">
      <h2 id={id} className="font-medium text-[14px] leading-5">
        {title}
      </h2>
      {count === undefined ? null : <span className={countSquare}>{count}</span>}
      {children}
      {href ? (
        <Link
          href={href}
          className={cn(
            "group/link ms-auto -me-2 flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 text-[13px] text-muted-foreground transition-[color,scale] duration-150 ease-out hover:text-foreground active:scale-[0.97] motion-reduce:transition-none",
            focusRing,
          )}
        >
          {linkLabel}
          <ArrowRight
            className="size-3.5 transition-transform duration-150 ease-out motion-reduce:transition-none rtl:-scale-x-100 [@media(hover:hover)_and_(pointer:fine)]:group-hover/link:translate-x-0.5 rtl:[@media(hover:hover)_and_(pointer:fine)]:group-hover/link:-translate-x-0.5"
            aria-hidden="true"
          />
        </Link>
      ) : null}
    </div>
  );
}

const radio = "gap-2.5 py-1.5 ps-2 pe-8 text-[13.5px] [&>span:first-child]:start-auto [&>span:first-child]:end-2";

/** The glyph at the head of a row opens a radio menu of states (Issue Tracker StatusMenu). */
export function GlyphMenu<T extends string>({
  value,
  options,
  label,
  onChange,
}: {
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly label: string; readonly glyph: TaskStatus }[];
  /** "Status" or "Stage", for the trigger's name. */
  readonly label: string;
  readonly onChange: (next: T) => void;
}) {
  const current = options.find((o) => o.value === value) ?? options[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${label}: ${current.label}. Change ${label.toLowerCase()}`}
        className={cn(
          // 24px glyph target, 32px hit area.
          "relative -ms-1 grid size-6 shrink-0 place-items-center rounded-md transition-[background-color,scale] duration-150 ease-out before:absolute before:-inset-1 hover:bg-foreground/[0.07] active:scale-[0.94] motion-reduce:transition-none",
          focusRing,
        )}
      >
        <StatusIcon status={current.glyph} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-44">
        <DropdownMenuRadioGroup value={value} onValueChange={(next) => onChange(next as T)}>
          {options.map((o) => (
            <DropdownMenuRadioItem key={o.value} value={o.value} className={radio}>
              <StatusIcon status={o.glyph} />
              {o.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
