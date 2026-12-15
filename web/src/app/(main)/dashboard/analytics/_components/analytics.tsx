"use client";

import { useState } from "react";

import { useSearchParams } from "next/navigation";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { Tabs } from "@base-ui/react/tabs";
import { DollarSign, History } from "@keyline-icons/react";
import { cn } from "cn";

import {
  current,
  focusRing,
  PAGE,
  PageTitle,
  viewTab,
  viewTabBar,
  viewTabNav,
} from "@/app/(main)/dashboard/_components/page-chrome";

import { ActivityView } from "./activity-view";
import { PERIODS, type Period, rangeOf } from "./analytics-data";
import { SalesView } from "./sales-view";

const VIEWS = [
  { id: "sales", label: "Sales", icon: DollarSign },
  { id: "activity", label: "Activity", icon: History },
] as const;
export type View = (typeof VIEWS)[number]["id"];

/**
 * The view lives in `?view=` (the sidebar links both), so a reload, a shared link or the sidebar
 * opens it. Tabs write it with replaceState, which Next syncs into useSearchParams without a fetch.
 */
function saveView(view: View) {
  const url = new URL(window.location.href);
  url.searchParams.set("view", view);
  window.history.replaceState(null, "", url);
}

/**
 * Analytics: a period control in the title row and two views on underline tabs (the Task Board's).
 * Both are roving-focus groups, one Tab stop each, where arrow keys select as they move; switching
 * either redraws in place with no motion, since it happens often and from the keyboard.
 */
export function Analytics() {
  return <AnalyticsBody params={useSearchParams()} />;
}

/** The screen itself; `params` is empty in the static shell and the real query once the URL is read. */
const EMPTY_QUERY = new URLSearchParams();

export function AnalyticsBody({ params = EMPTY_QUERY }: { readonly params?: Pick<URLSearchParams, "get"> }) {
  const view: View = params.get("view") === "activity" ? "activity" : "sales";
  const [period, setPeriod] = useState<Period>("month");

  return (
    <div className={PAGE}>
      <PageTitle
        title="Analytics"
        description="Revenue, pipeline and team activity."
        actions={<PeriodControl value={period} onChange={setPeriod} />}
      />

      <Tabs.Root value={view} onValueChange={(next: View) => saveView(next)} className="mt-7">
        <div className={viewTabBar}>
          <Tabs.List activateOnFocus aria-label="Analytics views" className={viewTabNav}>
            {VIEWS.map((v) => (
              <Tabs.Tab
                key={v.id}
                value={v.id}
                className={cn(
                  viewTab(view === v.id),
                  // Inset ring: the scroller clips anything drawn outside the tab.
                  "transition-[color,scale] ease-out focus-visible:ring-inset active:scale-[0.97] motion-reduce:transition-none",
                )}
              >
                <v.icon className="select-none" aria-hidden="true" />
                {v.label}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          <p className="shrink-0 whitespace-nowrap pb-2.5 text-[12.5px] text-muted-foreground tabular-nums">
            {rangeOf(period)}
          </p>
        </div>
        {VIEWS.map((v) => (
          <Tabs.Panel key={v.id} value={v.id} className={cn("mt-6 rounded-md focus-visible:ring-offset-4", focusRing)}>
            {v.id === "sales" ? <SalesView period={period} /> : <ActivityView period={period} />}
          </Tabs.Panel>
        ))}
      </Tabs.Root>
    </div>
  );
}

/**
 * This week / month / quarter: a segmented control, built as a radio group (one Tab stop, arrow keys
 * check the next segment) whose checked segment wears the nav pill's white `current` lift. The lift
 * jumps rather than slides: the control is keyboard-driven and used often. Inner radius = 8px - 2px inset.
 */
function PeriodControl({ value, onChange }: { readonly value: Period; readonly onChange: (next: Period) => void }) {
  return (
    <RadioGroup
      aria-label="Period"
      value={value}
      onValueChange={(next: Period) => onChange(next)}
      className="inline-flex h-8 items-center rounded-lg bg-foreground/[0.055] p-0.5"
    >
      {PERIODS.map((p) => (
        <Radio.Root
          key={p.id}
          value={p.id}
          nativeButton
          render={<button type="button" />}
          className={cn(
            // The ::before grows the 28px segment's hit area to the track's full 32px.
            "relative h-7 whitespace-nowrap rounded-md px-2.5 text-[13px] text-foreground/65 transition-[color,scale] duration-150 ease-out before:absolute before:inset-x-0 before:-inset-y-0.5 hover:text-foreground active:scale-[0.97] data-checked:text-foreground motion-reduce:transition-none",
            p.id === value && current,
            focusRing,
          )}
        >
          {p.label}
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
