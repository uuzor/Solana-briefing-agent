import { differenceInCalendarDays } from "date-fns";

import { ME, type Person, TEAM } from "@/data/crm";
import { DEMO_NOW } from "@/lib/demo-clock";
import { getInitials } from "@/lib/utils";

/*
 * The team's notes: meeting agendas, summaries and checklists, each written by a
 * teammate and often tied to a contact. Titles, authors, tags, checklists and
 * images come from the previous Notes screen; dates are re-anchored to DEMO_NOW
 * so the list fills its "This week" and "Earlier" sections.
 */

/** Note tags are 6px dots on a neutral chip, like the task labels. */
export const NOTE_TAGS = [
  { id: "weekly", name: "Weekly", dot: "bg-tone-blue-solid" },
  { id: "monthly", name: "Monthly", dot: "bg-tone-violet-solid" },
  { id: "personal", name: "Personal", dot: "bg-tone-green-solid" },
  { id: "business", name: "Business", dot: "bg-tone-yellow-solid" },
  { id: "product", name: "Product", dot: "bg-tone-cyan-solid" },
] as const;
export type NoteTagId = (typeof NOTE_TAGS)[number]["id"];
export const tagOf = (id: NoteTagId) => NOTE_TAGS.find((t) => t.id === id) ?? NOTE_TAGS[0];

const someone = (name: string, role: string, tone: string): Person => {
  const id = name.toLowerCase().replace(/\s+/g, "-");
  return {
    id,
    name,
    initials: getInitials(name).slice(0, 2),
    tone,
    avatar: `/avatars/${id}.png`,
    email: `${id.replace(/-/g, "")}@example.com`,
    role,
  };
};

/** Note authors: the team, plus two writers from outside it with their own photos. */
export const AUTHORS: readonly Person[] = [
  ...TEAM,
  someone("Ronald Richards", "Finance", "bg-tone-orange-solid"),
  someone("Albert Flores", "Product Marketing", "bg-tone-cyan-solid"),
];
export const authorOf = (id: string) => AUTHORS.find((p) => p.id === id);

/** People a note can be linked to, with the company they're at. */
export type Contact = Person & { readonly company: string };
const contact = (name: string, company: string, tone: string): Contact => ({
  ...someone(name, "Contact", tone),
  company,
});
export const CONTACTS: readonly Contact[] = [
  contact("Cody Fisher", "Product Hunt", "bg-tone-orange-solid"),
  contact("Jenny Wilson", "Google", "bg-tone-blue-solid"),
  contact("Devon Lane", "Slack", "bg-tone-violet-solid"),
  contact("Kathryn Murphy", "Tripadvisor", "bg-tone-green-solid"),
  contact("Arlene McCoy", "Wordpress", "bg-tone-cyan-solid"),
  contact("Jacob Jones", "Slack", "bg-tone-yellow-solid"),
];
export const contactOf = (id?: string) => CONTACTS.find((c) => c.id === id);

export type ChecklistItem = { readonly id: string; readonly text: string; readonly done: boolean };
export type NoteComment = { readonly id: string; readonly who: string; readonly text: string; readonly at: Date };

export type Note = {
  readonly id: string;
  readonly title: string;
  /** Plain text; each line renders on its own line. */
  readonly body: string;
  readonly checklist: readonly ChecklistItem[];
  readonly image?: string;
  readonly tags: readonly NoteTagId[];
  readonly author: string;
  readonly contact?: string;
  readonly created: Date;
  readonly updated: Date;
  readonly pinned: boolean;
  readonly comments: readonly NoteComment[];
};

/** A moment `days` before the demo morning, at a given wall-clock time. */
const at = (days: number, time: string) => {
  const [h, m] = time.split(":").map(Number);
  const d = new Date(DEMO_NOW);
  d.setDate(d.getDate() - days);
  d.setHours(h, m, 0, 0);
  return d;
};
const on = (iso: string) => new Date(`${iso}:00`);

const agenda = (period: "monthly" | "weekly") =>
  [
    `This ${period} progress agenda follows these items:`,
    "Introduction to the newest product plan",
    "Monthly revenue updates for each product",
  ].join("\n");

const checklist = (prefix: string, items: readonly (readonly [string, boolean])[]) =>
  items.map(([text, done], i) => ({ id: `${prefix}-${i}`, text, done }));

export const NOTES: readonly Note[] = [
  {
    id: "product-team-meeting",
    title: "Product Team Meeting",
    body: agenda("monthly"),
    checklist: checklist("ptm", [
      ["Introduction", true],
      ["Weekly Updates", true],
      ["Discussion", false],
      ["Summary and Weekly Goals", false],
    ]),
    tags: ["weekly", "product"],
    author: "floyd-miles",
    contact: "cody-fisher",
    created: on("2026-03-02T09:10"),
    updated: on("2026-09-08T16:25"),
    pinned: true,
    comments: [
      {
        id: "c1",
        who: "dianne-russell",
        text: "Can we move the weekly goals to the top? Sales wants them first.",
        at: at(2, "16:40"),
      },
    ],
  },
  {
    id: "revenue-progress",
    title: "Revenue Progress",
    body: "",
    checklist: [],
    image: "/notes/revenue-progress.jpeg",
    tags: ["business"],
    author: "ronald-richards",
    contact: "jenny-wilson",
    created: on("2026-05-20T11:02"),
    updated: on("2026-05-22T04:43"),
    pinned: true,
    comments: [{ id: "c2", who: "robert-fox", text: "Q3 numbers are in, chart is up to date.", at: at(1, "09:15") }],
  },
  {
    id: "product-team-summary",
    title: "Product Team Summary",
    body: "Some summaries of this week's meeting, with the conclusions we reached:",
    checklist: checklist("pts", [
      ["Some of our product uploads improved", true],
      ["Reupload our old product", false],
      ["Discussion", true],
      ["Summary and Weekly Goals", false],
    ]),
    tags: ["monthly", "business"],
    author: "brooklyn-simmons",
    contact: "devon-lane",
    created: at(1, "17:20"),
    updated: at(0, "10:29"),
    pinned: false,
    comments: [
      { id: "c3", who: "floyd-miles", text: "Old product re-upload is booked for Thursday.", at: at(0, "10:12") },
    ],
  },
  {
    id: "weekly-team-progress",
    title: "Weekly Team Progress",
    body: agenda("weekly"),
    checklist: [],
    tags: ["weekly", "product"],
    author: "dianne-russell",
    created: at(2, "15:30"),
    updated: at(1, "19:08"),
    pinned: false,
    comments: [],
  },
  {
    id: "hr-interview",
    title: "HR Interview",
    body: agenda("monthly"),
    checklist: [],
    image: "/notes/hr-interview.jpeg",
    tags: ["personal", "business"],
    author: "annette-black",
    contact: "kathryn-murphy",
    created: at(5, "13:05"),
    updated: at(4, "14:31"),
    pinned: false,
    comments: [],
  },
  {
    id: "monthly-products",
    title: "Monthly Products",
    body: "Report document of weekly meetings",
    checklist: [],
    image: "/notes/monthly-products.jpeg",
    tags: ["product"],
    author: "albert-flores",
    contact: "arlene-mccoy",
    created: at(6, "10:00"),
    updated: at(5, "15:49"),
    pinned: false,
    comments: [],
  },
  {
    id: "product-team-meeting-business",
    title: "Product Team Meeting",
    body: agenda("monthly"),
    checklist: [],
    image: "/notes/product-meeting.jpeg",
    tags: ["monthly", "business"],
    author: "dianne-russell",
    contact: "cody-fisher",
    created: on("2026-04-09T10:30"),
    updated: on("2026-04-11T18:30"),
    pinned: false,
    comments: [],
  },
  {
    id: "monthly-team-progress",
    title: "Monthly Team Progress",
    body: agenda("monthly"),
    checklist: [],
    tags: ["monthly", "product"],
    author: "robert-fox",
    contact: "jacob-jones",
    created: on("2026-01-29T08:45"),
    updated: on("2026-01-31T09:53"),
    pinned: false,
    comments: [],
  },
  {
    id: "document-images",
    title: "Document Images",
    body: "Report document of weekly meetings",
    checklist: [],
    image: "/notes/document-images.jpeg",
    tags: ["personal"],
    author: "cameron-williamson",
    created: on("2025-12-30T20:02"),
    updated: on("2025-12-30T21:28"),
    pinned: false,
    comments: [],
  },
];

/** A fresh note from the create flow: blank, by you, stamped at the demo clock. */
export const blankNote = (id: string, pinned = false): Note => ({
  id,
  title: "",
  body: "",
  checklist: [],
  tags: [],
  author: ME.id,
  created: new Date(DEMO_NOW),
  updated: new Date(DEMO_NOW),
  pinned,
  comments: [],
});

/* ------------------------------------------------------------- Sections */

export const SECTIONS = ["pinned", "week", "earlier"] as const;
export type Section = (typeof SECTIONS)[number];
export const SECTION: Record<Section, { label: string; pill: string }> = {
  pinned: { label: "Pinned", pill: "bg-tone-yellow-solid/40" },
  week: { label: "This week", pill: "bg-tone-blue-solid/25" },
  earlier: { label: "Earlier", pill: "bg-foreground/[0.07]" },
};

/** Days between a date and the demo morning; 0 is today. */
export const daysAgo = (d: Date) => differenceInCalendarDays(DEMO_NOW, d);

export const sectionOf = (n: Note): Section => {
  if (n.pinned) return "pinned";
  return daysAgo(n.updated) < 7 ? "week" : "earlier";
};

/* ------------------------------------------------------- Filter and sort */

export const SORTS = [
  { id: "updated", label: "Last updated" },
  { id: "created", label: "Date created" },
  { id: "title", label: "Title" },
] as const;
export type SortId = (typeof SORTS)[number]["id"];

export type Filters = {
  readonly query: string;
  readonly tags: readonly NoteTagId[];
  readonly authors: readonly string[];
};
export const NO_FILTERS: Filters = { query: "", tags: [], authors: [] };

export const titleOf = (n: Note) => n.title.trim() || "Untitled";

/** The muted line under a title: the first line of the body, else the first to-do. */
export const excerptOf = (n: Note) =>
  n.body.split("\n").find((line) => line.trim()) ?? n.checklist[0]?.text ?? "No additional text";

export function matches(n: Note, f: Filters) {
  const q = f.query.trim().toLowerCase();
  const text = [n.title, n.body, ...n.checklist.map((c) => c.text)].join(" ").toLowerCase();
  return (
    (!q || text.includes(q)) &&
    (!f.tags.length || n.tags.some((t) => f.tags.includes(t))) &&
    (!f.authors.length || f.authors.includes(n.author))
  );
}

export function sortNotes(notes: readonly Note[], sort: SortId) {
  return [...notes].sort((a, b) => {
    if (sort === "title") return titleOf(a).localeCompare(titleOf(b));
    return b[sort].getTime() - a[sort].getTime();
  });
}
