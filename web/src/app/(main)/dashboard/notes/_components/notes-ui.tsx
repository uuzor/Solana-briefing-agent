"use client";

import { type ReactNode, useRef } from "react";

import { Calendar, Check, Clock, Pin } from "@keyline-icons/react";
import { cn } from "cn";

import { popup } from "@/app/(main)/dashboard/_components/page-chrome";

import type { Section } from "./notes-data";

/*
 * Small pieces the list and the reader share. Checkmark and the scroll-edge fade are
 * ported from the Issue Tracker (filters.tsx, index.tsx); the page kit doesn't carry them yet.
 */

/** Menus wear the Issue Tracker popup: rounder, hairline ring, one soft shadow. Items inside are rounded-lg (12 − 4). */
export const menuSurface = cn(popup, "rounded-xl ring-foreground/[0.08]");
export const menuRow = "rounded-lg";

/** The Issue Tracker's checklist box: blue and ticked when on, a hairline square when off. */
export function Checkmark({ on, className }: { readonly on: boolean; readonly className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-3.5 shrink-0 place-items-center rounded-[4px] transition-colors duration-150",
        on ? "bg-tone-blue-solid text-white" : "ring-1 ring-foreground/25 ring-inset",
        className,
      )}
    >
      <Check
        className={cn(
          "size-2.5 transition-[scale,opacity] duration-150 ease-out motion-reduce:transition-none",
          on ? "scale-100 opacity-100" : "scale-50 opacity-0",
        )}
        strokeWidth={3}
      />
    </span>
  );
}

const SECTION_ICON: Record<Section, ReactNode> = {
  pinned: <Pin className="size-4" aria-hidden="true" />,
  week: <Calendar className="size-4" aria-hidden="true" />,
  earlier: <Clock className="size-4" aria-hidden="true" />,
};
export const sectionIcon = (s: Section) => SECTION_ICON[s];

const edgeMask = "[mask-image:linear-gradient(to_bottom,black,transparent)]";
const fadeToSheet = "absolute inset-x-0 top-0 h-6 bg-linear-to-b from-background to-transparent opacity-0"; // ui-audit-ignore: the Issue Tracker's scroll-edge fade, not a surface gradient

/**
 * A scroller whose top edge softens once content slides under it: two blur layers and a
 * fade to the sheet, each reaching full strength over the first 15px of scroll.
 */
export function FadeScroll({ children }: { readonly children: ReactNode }) {
  const edge = useRef<HTMLDivElement>(null);
  return (
    <div className="relative min-h-0 flex-1">
      <div
        onScroll={(e) => {
          const opacity = String(Math.min(1, e.currentTarget.scrollTop / 15));
          for (const layer of edge.current?.querySelectorAll<HTMLElement>("[data-layer]") ?? []) {
            layer.style.opacity = opacity;
          }
        }}
        className="h-full overflow-y-auto [scrollbar-gutter:stable]"
      >
        {children}
      </div>
      <div ref={edge} aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-10 h-6">
        <div data-layer className={cn("absolute inset-x-0 top-0 h-6 opacity-0 backdrop-blur-[1px]", edgeMask)} />
        <div data-layer className={cn("absolute inset-x-0 top-0 h-4 opacity-0 backdrop-blur-[4px]", edgeMask)} />
        <div data-layer className={fadeToSheet} />
      </div>
    </div>
  );
}
