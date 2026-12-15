import { Building, ClipboardCheck, Mail, Users } from "@keyline-icons/react";

import { type LabelId, type Person, TASK_STATUS, type TaskStatus } from "@/data/crm";
import type { NavIcon } from "@/navigation/sidebar/sidebar-items";

/*
 * The Overview's own numbers and records. People, labels and statuses come from
 * @/data/crm so the same name and colour mean the same thing on every screen.
 */

/* ------------------------------------------------------------------ Stats */

/** A stat reads as a trend (bars, last one is now) or a meter (parts of the total), over a change line. */
export type Stat = {
  readonly label: string;
  readonly value: string;
  readonly icon: NavIcon;
  readonly href: string;
  readonly trend?: readonly number[];
  readonly delta: string;
  readonly since: string;
  readonly parts?: readonly { readonly label: string; readonly value: number; readonly ink: string }[];
};

export const STATS: readonly Stat[] = [
  {
    label: "Emails sent",
    value: "1,251",
    icon: Mail,
    href: "/dashboard/analytics",
    trend: [52, 64, 48, 70, 58, 76, 66, 82, 61, 88, 72, 100],
    delta: "+8.2%",
    since: "vs last month",
  },
  {
    label: "Active companies",
    value: "43",
    icon: Building,
    href: "/dashboard/analytics",
    trend: [62, 66, 64, 70, 72, 71, 78, 80, 84, 86, 92, 100],
    delta: "+3",
    since: "this month",
  },
  {
    label: "Total contacts",
    value: "162",
    icon: Users,
    href: "/dashboard/contacts",
    delta: "+12",
    since: "new this week",
    parts: [
      { label: "customers", value: 81, ink: "text-tone-green-solid" },
      { label: "leads", value: 58, ink: "text-tone-yellow-solid" },
      { label: "partners", value: 23, ink: "text-tone-violet-solid" },
    ],
  },
  {
    label: "Open tasks",
    value: "5",
    icon: ClipboardCheck,
    href: "/dashboard/tasks",
    delta: "+3",
    since: "closed this week",
    parts: [
      { label: "in review", value: 1, ink: TASK_STATUS.review.icon },
      { label: "in progress", value: 2, ink: TASK_STATUS.progress.icon },
      { label: "todo", value: 2, ink: "text-foreground/25" },
    ],
  },
];

/* ----------------------------------------------------------------- Agenda */

export type AgendaItem = {
  readonly id: string;
  readonly title: string;
  readonly label: LabelId;
  /** Teammate id from `TEAM`. */
  readonly owner: string;
  readonly status: TaskStatus;
  readonly day: "Today" | "Tomorrow" | "Friday";
  readonly start: string;
  readonly end: string;
};

export const AGENDA: readonly AgendaItem[] = [
  {
    id: "a-1",
    title: "Q4 pipeline review",
    label: "pipeline",
    owner: "panelo-guy",
    status: "progress",
    day: "Today",
    start: "10:00",
    end: "10:45",
  },
  {
    id: "a-2",
    title: "Onboarding call with Acme",
    label: "onboarding",
    owner: "dianne-russell",
    status: "review",
    day: "Today",
    start: "13:30",
    end: "14:00",
  },
  {
    id: "a-3",
    title: "Contract renewal: Globex",
    label: "renewal",
    owner: "panelo-guy",
    status: "todo",
    day: "Tomorrow",
    start: "09:00",
    end: "09:30",
  },
  {
    id: "a-4",
    title: "Weekly sales sync",
    label: "internal",
    owner: "floyd-miles",
    status: "todo",
    day: "Friday",
    start: "16:00",
    end: "16:30",
  },
];

/* --------------------------------------------------------------- Pipeline */

/** Deal stages, closest to closing first. Each borrows a status glyph and tint, so "how far along" reads the same as on tasks. */
export const STAGES = ["negotiation", "proposal", "qualified", "won"] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE: Record<Stage, { label: string; glyph: TaskStatus; pill: string; fill: string }> = {
  negotiation: { label: "Negotiation", glyph: "review", pill: TASK_STATUS.review.pill, fill: "bg-tone-blue-solid" },
  proposal: { label: "Proposal", glyph: "progress", pill: TASK_STATUS.progress.pill, fill: "bg-tone-yellow-solid" },
  qualified: { label: "Qualified", glyph: "todo", pill: TASK_STATUS.todo.pill, fill: "bg-foreground/20" },
  won: { label: "Won", glyph: "done", pill: TASK_STATUS.done.pill, fill: "bg-tone-green-solid" },
};

export type Deal = {
  readonly id: string;
  readonly company: string;
  readonly title: string;
  readonly amount: number;
  readonly stage: Stage;
  readonly owner: string;
  readonly close: Date;
  /** Days since anyone touched the deal. */
  readonly idle: number;
};

export const DEALS: readonly Deal[] = [
  {
    id: "D-104",
    company: "Globex",
    title: "Contract renewal",
    amount: 48_000,
    stage: "negotiation",
    owner: "panelo-guy",
    close: new Date("2026-09-30T12:00:00"),
    idle: 1,
  },
  {
    id: "D-101",
    company: "Product Hunt",
    title: "Annual team plan",
    amount: 24_500,
    stage: "negotiation",
    owner: "floyd-miles",
    close: new Date("2026-09-24T12:00:00"),
    idle: 3,
  },
  {
    id: "D-107",
    company: "Acme",
    title: "Onboarding expansion",
    amount: 32_000,
    stage: "proposal",
    owner: "dianne-russell",
    close: new Date("2026-10-08T12:00:00"),
    idle: 2,
  },
  {
    id: "D-103",
    company: "Wordpress",
    title: "Agency seats",
    amount: 18_200,
    stage: "proposal",
    owner: "brooklyn-simmons",
    close: new Date("2026-09-29T12:00:00"),
    idle: 9,
  },
  {
    id: "D-105",
    company: "Slack",
    title: "Workspace pilot",
    amount: 36_000,
    stage: "qualified",
    owner: "robert-fox",
    close: new Date("2026-10-20T12:00:00"),
    idle: 12,
  },
  {
    id: "D-106",
    company: "Tripadvisor",
    title: "Reviews add-on",
    amount: 12_400,
    stage: "qualified",
    owner: "cameron-williamson",
    close: new Date("2026-10-31T12:00:00"),
    idle: 4,
  },
  {
    id: "D-102",
    company: "Google",
    title: "Search ads team",
    amount: 54_000,
    stage: "won",
    owner: "panelo-guy",
    close: new Date("2026-09-11T12:00:00"),
    idle: 4,
  },
];

export const money = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);

/* --------------------------------------------------------------- Activity */

export type ActivityEvent = {
  readonly id: string;
  /** Teammate id from `TEAM`. */
  readonly who: string;
  readonly verb: string;
  readonly subject?: string;
  readonly href?: string;
  readonly to?: string;
  /** A status move draws its glyph as the marker instead of the person. */
  readonly glyph?: TaskStatus;
  readonly text?: string;
  readonly when: string;
};

/** Newest first. */
export const ACTIVITY: readonly ActivityEvent[] = [
  {
    id: "e-1",
    who: "floyd-miles",
    verb: "commented on",
    subject: "Q4 pipeline review",
    href: "/dashboard/tasks",
    text: "Added the Q3 actuals. Slack and Tripadvisor still need a next step before Friday’s sync.",
    when: "12m",
  },
  {
    id: "e-2",
    who: "dianne-russell",
    verb: "moved",
    subject: "Onboarding call with Acme",
    href: "/dashboard/tasks",
    to: "In review",
    glyph: "review",
    when: "1h",
  },
  {
    id: "e-3",
    who: "robert-fox",
    verb: "added a note to",
    subject: "Globex renewal",
    href: "/dashboard/notes",
    when: "3h",
  },
  {
    id: "e-4",
    who: "brooklyn-simmons",
    verb: "converted",
    subject: "Arlene McCoy",
    href: "/dashboard/contacts?stage=customer",
    to: "Customer",
    when: "1d",
  },
  {
    id: "e-5",
    who: "cameron-williamson",
    verb: "assigned you",
    subject: "Contract renewal: Globex",
    href: "/dashboard/tasks?assignee=me",
    when: "1d",
  },
  {
    id: "e-6",
    who: "panelo-guy",
    verb: "won",
    subject: "Google · Search ads team",
    glyph: "done",
    when: "4d",
  },
];

/* --------------------------------------------------------------- Contacts */

/** Contacts the assistant checks for follow-ups. */
export const FOLLOW_UPS: readonly (Pick<Person, "id" | "name" | "initials" | "tone" | "avatar"> & {
  readonly company: string;
  readonly days: number;
})[] = [
  {
    id: "jenny-wilson",
    name: "Jenny Wilson",
    initials: "JW",
    tone: "bg-tone-cyan-solid",
    avatar: "/avatars/jenny-wilson.png",
    company: "Slack",
    days: 48,
  },
  {
    id: "cody-fisher",
    name: "Cody Fisher",
    initials: "CF",
    tone: "bg-tone-blue-solid",
    avatar: "/avatars/cody-fisher.png",
    company: "Product Hunt",
    days: 43,
  },
  {
    id: "albert-flores",
    name: "Albert Flores",
    initials: "AF",
    tone: "bg-tone-green-solid",
    avatar: "/avatars/albert-flores.png",
    company: "Wordpress",
    days: 35,
  },
  {
    id: "devon-lane",
    name: "Devon Lane",
    initials: "DL",
    tone: "bg-tone-orange-solid",
    avatar: "/avatars/devon-lane.png",
    company: "Tripadvisor",
    days: 13,
  },
  {
    id: "arlene-mccoy",
    name: "Arlene McCoy",
    initials: "AM",
    tone: "bg-tone-violet-solid",
    avatar: "/avatars/arlene-mccoy.png",
    company: "Globex",
    days: 1,
  },
];
