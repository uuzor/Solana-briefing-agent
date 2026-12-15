import { format, subDays } from "date-fns";
import { type SimpleIcon, siGoogle, siProducthunt, siTripadvisor, siWordpress, siZendesk } from "simple-icons";

import { DEMO_NOW } from "@/lib/demo-clock";
import { formatDate, formatDateRange } from "@/lib/utils";

/*
 * Analytics demo data. Revenue and the task target come from half a year of seeded daily
 * history ending on DEMO_NOW, so a period only re-buckets the same days: the week is the
 * last seven days of the month, and every total on the page adds up.
 */

export const PERIODS = [
  { id: "week", label: "This week", previous: "last week" },
  { id: "month", label: "This month", previous: "last month" },
  { id: "quarter", label: "This quarter", previous: "last quarter" },
] as const;
export type Period = (typeof PERIODS)[number]["id"];
export const periodOf = (id: Period) => PERIODS.find((p) => p.id === id) ?? PERIODS[0];

/** A week and a month are drawn by day, a quarter by week. */
const SHAPE: Record<Period, { readonly buckets: number; readonly size: number }> = {
  week: { buckets: 7, size: 1 },
  month: { buckets: 30, size: 1 },
  quarter: { buckets: 13, size: 7 },
};

/** Two quarters, so every period has a previous one to compare with. */
const DAYS = 182;
const dayAt = (i: number) => subDays(DEMO_NOW, DAYS - 1 - i);

/** Seeded LCG, so the server and the browser draw the same numbers. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function history(seed: number, weekday: number, weekend: number, growth: number) {
  const rand = seeded(seed);
  return Array.from({ length: DAYS }, (_, i) => {
    const day = dayAt(i).getDay();
    const base = day === 0 || day === 6 ? weekend : weekday;
    return base * (1 + (growth * i) / DAYS) * (0.8 + 0.4 * rand());
  });
}

const REVENUE = history(7, 6600, 3900, 0.25).map((v) => Math.round(v / 10) * 10);
/** Share of the day's task target the team reached, in percent. */
const TARGET = history(11, 76, 52, 0.12).map((v) => Math.min(100, Math.round(v)));

export const rangeOf = (period: Period) =>
  formatDateRange(subDays(DEMO_NOW, SHAPE[period].buckets * SHAPE[period].size - 1), DEMO_NOW);

export type Point = {
  /** Axis label: weekday for a week, date for a month, week ending for a quarter. */
  readonly label: string;
  /** Tooltip heading. */
  readonly title: string;
  readonly current: number;
  readonly previous: number;
};

/** One period of daily values in its buckets, beside the same buckets of the period before. */
function bucket(values: readonly number[], period: Period, mean = false): Point[] {
  const { buckets, size } = SHAPE[period];
  const span = buckets * size;
  const at = (from: number, b: number) => {
    const part = values.slice(from + b * size, from + (b + 1) * size);
    const sum = part.reduce((total, v) => total + v, 0);
    return mean ? Math.round(sum / part.length) : sum;
  };
  return Array.from({ length: buckets }, (_, b) => {
    const last = dayAt(DAYS - span + b * size + size - 1);
    return {
      label: period === "week" ? format(last, "EEE") : formatDate(last),
      title: size === 1 ? formatDate(last, "weekday") : `Week of ${formatDateRange(subDays(last, size - 1), last)}`,
      current: at(DAYS - span, b),
      previous: at(DAYS - 2 * span, b),
    };
  });
}

const total = (points: readonly Point[], key: "current" | "previous") => points.reduce((t, p) => t + p[key], 0);

/* ------------------------------------------------------------------ Sales */

/** Deals closed in the period and in the one before it. */
const CLOSED: Record<Period, { won: number; lost: number; wonBefore: number; lostBefore: number }> = {
  week: { won: 8, lost: 22, wonBefore: 8, lostBefore: 24 },
  month: { won: 38, lost: 87, wonBefore: 35, lostBefore: 92 },
  quarter: { won: 112, lost: 251, wonBefore: 101, lostBefore: 266 },
};

export const STAGES = ["Lead", "Qualified", "Proposal", "Negotiation"] as const;
/** Average deal value at each open stage. */
const STAGE_VALUE = [2800, 4200, 5100, 5600] as const;
/** Deals that reached each open stage in the period, and the open pipeline the period before. */
const OPEN: Record<Period, { deals: readonly number[]; before: number }> = {
  week: { deals: [64, 31, 18, 12], before: 431_000 },
  month: { deals: [248, 121, 74, 49], before: 1_720_000 },
  quarter: { deals: [702, 344, 211, 139], before: 4_860_000 },
};

/** Slack left simple-icons, so its mark is drawn locally (`"slack"`). */
export type CompanyLogo = SimpleIcon | "slack";
export type Company = {
  readonly name: string;
  readonly logo: CompanyLogo;
  /** Account owner, a TEAM id. */
  readonly owner: string;
  readonly revenue: number;
  readonly deals: number;
  /** Places moved in the ranking since the period before; negative means it dropped. */
  readonly move: number;
};

const ACCOUNTS = {
  producthunt: { name: "Product Hunt", logo: siProducthunt, owner: "floyd-miles" },
  google: { name: "Google", logo: siGoogle, owner: "dianne-russell" },
  wordpress: { name: "Wordpress", logo: siWordpress, owner: "robert-fox" },
  tripadvisor: { name: "Tripadvisor", logo: siTripadvisor, owner: "cameron-williamson" },
  slack: { name: "Slack", logo: "slack", owner: "brooklyn-simmons" },
  zendesk: { name: "Zendesk", logo: siZendesk, owner: "annette-black" },
} satisfies Record<string, Pick<Company, "name" | "logo" | "owner">>;
type Account = keyof typeof ACCOUNTS;

/** [account, revenue, deals won, places moved], highest revenue first. */
const TOP: Record<Period, readonly (readonly [Account, number, number, number])[]> = {
  week: [
    ["google", 9800, 2, 3],
    ["producthunt", 8600, 2, -1],
    ["slack", 6100, 1, 2],
    ["wordpress", 5900, 1, -1],
    ["zendesk", 4400, 1, 1],
    ["tripadvisor", 3200, 1, -4],
  ],
  month: [
    ["producthunt", 42_800, 7, 5],
    ["google", 36_100, 6, 2],
    ["wordpress", 29_400, 5, 1],
    ["tripadvisor", 22_700, 4, -3],
    ["slack", 18_900, 3, -2],
    ["zendesk", 14_200, 3, -3],
  ],
  quarter: [
    ["producthunt", 128_400, 21, 2],
    ["wordpress", 97_300, 17, 3],
    ["google", 94_000, 16, -1],
    ["tripadvisor", 71_500, 13, 0],
    ["zendesk", 52_800, 10, 1],
    ["slack", 49_600, 9, -2],
  ],
};

export function salesOf(period: Period) {
  const revenue = bucket(REVENUE, period);
  const closed = CLOSED[period];
  const open = OPEN[period];
  const now = total(revenue, "current");
  const before = total(revenue, "previous");
  const stages = [
    ...STAGES.map((name, i) => ({ name, deals: open.deals[i], value: open.deals[i] * STAGE_VALUE[i] })),
    { name: "Won", deals: closed.won, value: now },
  ];
  return {
    revenue,
    kpis: {
      revenue: [now, before],
      winRate: [closed.won / (closed.won + closed.lost), closed.wonBefore / (closed.wonBefore + closed.lostBefore)],
      avgDeal: [now / closed.won, before / closed.wonBefore],
      pipeline: [stages.slice(0, -1).reduce((t, s) => t + s.value, 0), open.before],
    },
    stages,
    leadToWon: closed.won / open.deals[0],
    companies: TOP[period].map(([key, revenue, deals, move]): Company => ({ ...ACCOUNTS[key], revenue, deals, move })),
  } as const;
}

/* --------------------------------------------------------------- Activity */

const COMPLETED: Record<Period, readonly [number, number]> = { week: [21, 17], month: [86, 79], quarter: [247, 231] };

export const ACTIVE_PROJECTS = 68;
/** Active projects at the end of the period before: last week, August, June. */
const PROJECTS_BEFORE: Record<Period, number> = { week: 65, month: 61, quarter: 58 };

/** Active projects at the end of each month this year; the year has run to September. */
const PROJECTS = [47, 59, 69, 74, 51, 58, 49, 61, ACTIVE_PROJECTS];
export const PROJECTS_BY_MONTH = Array.from({ length: 12 }, (_, i) => {
  const month = new Date(DEMO_NOW.getFullYear(), i, 1);
  return { month: formatDate(month, "month"), title: formatDate(month, "monthLong"), projects: PROJECTS[i] ?? null };
});

const INDUSTRIES = ["Agency", "Development", "Marketing", "Communication", "Web development", "Travel agency"];
const COMPANIES: Record<Period, { counts: readonly number[]; before: number }> = {
  week: { counts: [61, 44, 35, 31, 25, 18], before: 198 },
  month: { counts: [92, 71, 58, 49, 40, 31], before: 305 },
  quarter: { counts: [124, 98, 81, 67, 55, 43], before: 412 },
};

export function activityOf(period: Period) {
  const target = bucket(TARGET, period, true);
  const companies = COMPANIES[period];
  const mean = (key: "current" | "previous") => Math.round(total(target, key) / target.length);
  return {
    completed: COMPLETED[period],
    projects: [ACTIVE_PROJECTS, PROJECTS_BEFORE[period]],
    companies: [companies.counts.reduce((t, n) => t + n, 0), companies.before],
    industries: INDUSTRIES.map((name, i) => ({ name, count: companies.counts[i] })),
    target,
    targetAverage: [mean("current"), mean("previous")],
  } as const;
}
