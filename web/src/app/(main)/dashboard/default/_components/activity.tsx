"use client";

import { useState } from "react";

import Link from "next/link";

import { cn } from "cn";

import { arrive, Face, focusRing, StatusIcon } from "@/app/(main)/dashboard/_components/page-chrome";
import { ME, personOf } from "@/data/crm";

import { ACTIVITY, type ActivityEvent } from "./overview-data";
import { SectionHead } from "./section";

/**
 * What the team did, newest first (Issue Tracker activity). Every event sits on a 20px
 * marker: the person for things people did, the new status for moves. The connector runs
 * between markers, never through them; comments read as quotes. The box on top posts one.
 */
export function Activity() {
  const [mine, setMine] = useState<ActivityEvent[]>([]);
  const events = [...mine, ...ACTIVITY];

  return (
    <section aria-labelledby="activity-title" className="flex flex-col gap-1">
      <SectionHead id="activity-title" title="Recent activity" />

      <div className="mb-4 flex items-center gap-2.5 rounded-lg bg-background px-2.5 py-2 ring-1 ring-border transition-shadow duration-150 focus-within:ring-2 focus-within:ring-tone-blue-solid/45 motion-reduce:transition-none">
        <Face person={ME} />
        <input
          aria-label="Post an update"
          placeholder="Post an update…"
          autoComplete="off"
          maxLength={280}
          onKeyDown={(event) => {
            const text = event.currentTarget.value.trim();
            if (event.key !== "Enter" || !text) return;
            setMine((m) => [{ id: `mine-${m.length}`, who: ME.id, verb: "posted an update", text, when: "now" }, ...m]);
            event.currentTarget.value = "";
          }}
          enterKeyHint="send"
          className="h-6 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-[13px]"
        />
      </div>

      <ol className="flex flex-col">
        {events.map((e, i) => {
          const person = personOf(e.who);
          return (
            <li key={e.id} className={cn("relative flex gap-3 pb-4 last:pb-0", e.id.startsWith("mine") && arrive)}>
              {i < events.length - 1 ? (
                <span aria-hidden="true" className="absolute start-[9.5px] top-6 bottom-1 w-px bg-border" />
              ) : null}
              <span className="relative grid size-5 shrink-0 place-items-center">
                {e.glyph ? <StatusIcon status={e.glyph} /> : <Face person={person} />}
              </span>
              <div className="min-w-0 flex-1 pt-px text-[12.5px] text-muted-foreground leading-[18px]">
                <p className="text-pretty break-words">
                  <span className="font-medium text-foreground">{person?.name}</span> {e.verb}
                  {e.subject ? " " : null}
                  {e.subject && e.href ? (
                    <Link
                      href={e.href}
                      className={cn(
                        "rounded-sm text-foreground underline-offset-2 transition-colors duration-150 hover:underline",
                        focusRing,
                      )}
                    >
                      {e.subject}
                    </Link>
                  ) : (
                    <span className="text-foreground">{e.subject}</span>
                  )}
                  {e.to ? (
                    <>
                      {" "}
                      to <span className="text-foreground">{e.to}</span>
                    </>
                  ) : null}
                  <span className="ms-1.5 whitespace-nowrap text-muted-foreground/80 tabular-nums">· {e.when}</span>
                </p>
                {e.text ? (
                  <p className="mt-2 break-words rounded-lg bg-muted/60 px-3 py-2 text-[13px] text-foreground leading-5 ring-1 ring-border/50 ring-inset">
                    {e.text}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
