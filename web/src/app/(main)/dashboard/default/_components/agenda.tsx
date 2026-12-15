"use client";

import Link from "next/link";

import { Plus } from "@keyline-icons/react";
import { cn } from "cn";

import { EmptyState, Face, LabelChip, outlineButton } from "@/app/(main)/dashboard/_components/page-chrome";
import { labelOf, personOf, TASK_STATUS, TASK_STATUSES, type TaskStatus } from "@/data/crm";

import type { AgendaItem } from "./overview-data";
import { GlyphMenu, rowClass, SectionHead } from "./section";

const STATUS_OPTIONS = TASK_STATUSES.map((s) => ({ value: s, label: TASK_STATUS[s].label, glyph: s }));
const DAYS = ["Today", "Tomorrow", "Friday"] as const;

/**
 * What's on: one hairline list split by day. Each row leads with its status glyph (a menu),
 * then the time, the title, its label from @xl and the owner last.
 */
export function Agenda({
  items,
  flash,
  onStatus,
}: {
  readonly items: readonly AgendaItem[];
  readonly flash: string | null;
  readonly onStatus: (id: string, status: TaskStatus) => void;
}) {
  const open = items.filter((i) => i.day === "Today" && i.status !== "done" && i.status !== "canceled").length;

  return (
    <section aria-labelledby="agenda-title" className="@container">
      <SectionHead
        id="agenda-title"
        title="Today’s agenda"
        count={open}
        href="/dashboard/tasks"
        linkLabel="All tasks"
      />
      {items.length ? (
        <div className="border-border/60 border-t">
          {DAYS.map((day) => {
            const rows = items.filter((i) => i.day === day);
            if (!rows.length) return null;
            return (
              <div key={day}>
                {day === "Today" ? null : (
                  <h3 className="border-border/60 border-b pt-3.5 pb-1.5 text-[12.5px] text-muted-foreground">{day}</h3>
                )}
                <ul>
                  {rows.map((item) => {
                    const owner = personOf(item.owner);
                    const label = labelOf(item.label);
                    const finished = item.status === "done" || item.status === "canceled";
                    return (
                      <li key={item.id} data-row={item.id} className={rowClass(flash === item.id)}>
                        <GlyphMenu
                          value={item.status}
                          options={STATUS_OPTIONS}
                          label="Status"
                          onChange={(status) => onStatus(item.id, status)}
                        />
                        <time className="w-[6.75rem] shrink-0 whitespace-nowrap text-[13px] text-muted-foreground tabular-nums">
                          {item.start} – {item.end}
                        </time>
                        <span
                          className={cn(
                            "min-w-0 flex-1 truncate text-[14px] leading-5",
                            finished && "text-muted-foreground line-through decoration-muted-foreground/50",
                          )}
                        >
                          {item.title}
                        </span>
                        <span className="@xl:flex hidden">
                          <LabelChip name={label.name} dot={label.dot} />
                        </span>
                        <Face person={owner} label={owner ? `Owner: ${owner.name}` : "No owner"} />
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState
          title="Nothing on the agenda"
          description="Meetings and calls you schedule show up here."
          action={
            <Link href="/dashboard/tasks?new=1" className={outlineButton}>
              <Plus aria-hidden="true" />
              New task
            </Link>
          }
        />
      )}
    </section>
  );
}
