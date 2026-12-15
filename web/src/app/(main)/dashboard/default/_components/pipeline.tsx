"use client";

import Link from "next/link";

import { Plus } from "@keyline-icons/react";
import { cn } from "cn";

import {
  EmptyState,
  Face,
  Fold,
  focusRing,
  outlineButton,
  StatusIcon,
} from "@/app/(main)/dashboard/_components/page-chrome";
import { personOf } from "@/data/crm";
import { formatDate } from "@/lib/utils";

import { type Deal, money, STAGE, STAGES, type Stage } from "./overview-data";
import { countSquare, GlyphMenu, rowClass, SectionHead } from "./section";

const STAGE_OPTIONS = STAGES.map((s) => ({ value: s, label: STAGE[s].label, glyph: STAGE[s].glyph }));

/**
 * Deals grouped by stage (Issue Tracker grouped list): a tinted pill folds each group, its
 * count and value sit beside it, and moving a deal's stage sends the row to its new group,
 * where it lands with a brief tint. A bar above shows where the money sits.
 */
export function Pipeline({
  deals,
  folded,
  flash,
  onFold,
  onStage,
}: {
  readonly deals: readonly Deal[];
  readonly folded: ReadonlySet<Stage>;
  readonly flash: string | null;
  readonly onFold: (stage: Stage) => void;
  readonly onStage: (id: string, stage: Stage) => void;
}) {
  const sum = (list: readonly Deal[]) => list.reduce((total, d) => total + d.amount, 0);
  const all = sum(deals);
  const open = sum(deals.filter((d) => d.stage !== "won"));
  const won = sum(deals.filter((d) => d.stage === "won"));

  return (
    <section aria-labelledby="pipeline-title" className="@container">
      <SectionHead id="pipeline-title" title="Pipeline" count={deals.length}>
        <span className="ms-auto truncate text-[13px] text-muted-foreground tabular-nums">
          <span className="text-foreground">{money(open)}</span> open · {money(won)} won
        </span>
      </SectionHead>

      {deals.length ? (
        <>
          {/* Where the money sits, closest to closing first. */}
          <div
            role="img"
            aria-label={STAGES.map((s) => `${STAGE[s].label} ${money(sum(deals.filter((d) => d.stage === s)))}`).join(
              ", ",
            )}
            // ui-audit-ignore: a meter bar, drawn as a pill like the group pills below.
            className="mt-1 mb-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full"
          >
            {STAGES.map((s) => {
              const value = sum(deals.filter((d) => d.stage === s));
              return value ? (
                <span key={s} className={cn("h-full", STAGE[s].fill)} style={{ flexGrow: value / all }} />
              ) : null;
            })}
          </div>

          {STAGES.map((stage) => {
            const rows = deals.filter((d) => d.stage === stage);
            if (!rows.length) return null;
            const isFolded = folded.has(stage);
            return (
              <div key={stage} className="flex flex-col pt-3">
                <div className="flex items-center gap-2 pb-2">
                  <button
                    type="button"
                    aria-expanded={!isFolded}
                    onClick={() => onFold(stage)}
                    className={cn(
                      // ui-audit-ignore: group pill (Issue Tracker).
                      "-ms-1 flex h-8 items-center gap-2 rounded-full ps-2 pe-3.5 font-medium text-[14px] text-foreground transition-[filter,scale] duration-150 ease-out hover:brightness-[0.97] active:scale-[0.97] motion-reduce:transition-none",
                      STAGE[stage].pill,
                      focusRing,
                    )}
                  >
                    <StatusIcon status={STAGE[stage].glyph} ink className="size-[18px]" />
                    {STAGE[stage].label}
                  </button>
                  <span className={cn(countSquare, "h-7 min-w-7 text-[13.5px]")}>{rows.length}</span>
                  <span className="ms-auto whitespace-nowrap text-[13.5px] text-muted-foreground tabular-nums">
                    {money(sum(rows))}
                  </span>
                </div>
                <Fold open={!isFolded}>
                  <ul className="border-border/60 border-t">
                    {rows.map((deal) => {
                      const owner = personOf(deal.owner);
                      return (
                        <li key={deal.id} data-row={deal.id} className={rowClass(flash === deal.id)}>
                          <GlyphMenu
                            value={deal.stage}
                            options={STAGE_OPTIONS}
                            label="Stage"
                            onChange={(next) => onStage(deal.id, next)}
                          />
                          <span
                            aria-hidden="true"
                            className="grid size-5 shrink-0 select-none place-items-center rounded-[5px] bg-foreground/[0.055] font-semibold text-[10px] text-foreground/70"
                          >
                            {deal.company[0]}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-[14px] leading-5">
                            {deal.company}
                            <span className="text-muted-foreground"> · {deal.title}</span>
                          </span>
                          <span className="@2xl:inline hidden font-mono text-[12px] text-muted-foreground">
                            {deal.id}
                          </span>
                          <time className="@md:inline hidden w-14 whitespace-nowrap text-end text-[12.5px] text-muted-foreground tabular-nums">
                            {formatDate(deal.close)}
                          </time>
                          <span className="min-w-[4.75rem] shrink-0 whitespace-nowrap text-end text-[14px] tabular-nums">
                            {money(deal.amount)}
                          </span>
                          <Face person={owner} label={owner ? `Owner: ${owner.name}` : "No owner"} />
                        </li>
                      );
                    })}
                  </ul>
                </Fold>
              </div>
            );
          })}
        </>
      ) : (
        <EmptyState
          title="No deals yet"
          description="Deals you open with a contact show up here by stage."
          action={
            <Link href="/dashboard/contacts?new=1" className={outlineButton}>
              <Plus aria-hidden="true" />
              New contact
            </Link>
          }
        />
      )}
    </section>
  );
}
