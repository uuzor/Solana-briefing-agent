import type { LabelId, Priority, TaskStatus } from "@/data/crm";

/*
 * The team's tasks. The board's columns are kinds of work (Task Board), a task's status
 * lives on it (Issue Tracker), and sub-tasks are tasks with a `parent`, so the board's
 * checklist, the list's nested rows and the panel's sub-task list are the same records.
 */

export const COLUMNS = [
  { id: "prospecting", label: "Prospecting", swatch: "bg-tone-blue-solid" },
  { id: "followups", label: "Follow-ups", swatch: "bg-tone-yellow-solid" },
  { id: "onboarding", label: "Onboarding", swatch: "bg-tone-green-solid" },
  { id: "renewals", label: "Renewals", swatch: "bg-tone-violet-solid" },
] as const;
export type ColumnId = (typeof COLUMNS)[number]["id"];
export const columnOf = (id: ColumnId) => COLUMNS.find((c) => c.id === id) ?? COLUMNS[0];

/** Card status chips: the status hue as a tinted chip; todo, backlog and canceled stay neutral. */
export const STATUS_CHIP: Record<TaskStatus, string> = {
  review: "bg-tone-blue-bg text-tone-blue-fg",
  progress: "bg-tone-yellow-bg text-tone-yellow-fg",
  todo: "bg-foreground/[0.05] text-foreground/70",
  backlog: "bg-foreground/[0.05] text-foreground/70",
  done: "bg-tone-green-bg text-tone-green-fg",
  canceled: "bg-foreground/[0.05] text-foreground/55",
};

export type Comment = { readonly who: string; readonly text: string; readonly daysAgo: number };

export type Task = {
  /** Its address: `?task=<id>`, linked from contacts, notes and notifications. */
  readonly id: string;
  /** What people read and type: CRM-118, in mono. */
  readonly key: string;
  readonly title: string;
  readonly column: ColumnId;
  readonly status: TaskStatus;
  readonly priority: Priority;
  /** Owner, a `TEAM` id. */
  readonly assignee?: string;
  /** Others on the card, after the owner. */
  readonly collaborators?: readonly string[];
  readonly labels: readonly LabelId[];
  readonly description?: string;
  /** ISO day, read against DEMO_NOW. */
  readonly due?: string;
  readonly parent?: string;
  readonly comments: readonly Comment[];
  readonly files?: number;
};

export const ID_PREFIX = "CRM";

/** Parses "2026-09-18" as a local day, so server and browser print the same date. */
export const dueDate = (due: string) => new Date(`${due}T00:00:00`);

const t = (task: Omit<Task, "comments" | "labels"> & Partial<Pick<Task, "comments" | "labels">>): Task => ({
  labels: [],
  comments: [],
  ...task,
});

export const TASKS: readonly Task[] = [
  /* Prospecting */
  t({
    id: "q4-pipeline-review",
    key: "CRM-118",
    title: "Q4 pipeline review",
    column: "prospecting",
    status: "review",
    priority: "high",
    assignee: "panelo-guy",
    collaborators: ["floyd-miles", "cameron-williamson"],
    labels: ["pipeline", "internal"],
    description:
      "Walk the Q4 forecast deal by deal with the account executives and flag anything slipping past October.",
    due: "2026-09-17",
    files: 2,
    comments: [
      {
        who: "floyd-miles",
        text: "Added the three Initech opportunities to the forecast. Northwind still needs a close date.",
        daysAgo: 0,
      },
    ],
  }),
  t({
    id: "pipeline-close-dates",
    key: "CRM-119",
    title: "Update close dates for Northwind and Initech",
    column: "prospecting",
    status: "progress",
    priority: "high",
    assignee: "floyd-miles",
    labels: ["pipeline"],
    parent: "q4-pipeline-review",
  }),
  t({
    id: "pipeline-forecast-export",
    key: "CRM-120",
    title: "Export the forecast by stage",
    column: "prospecting",
    status: "done",
    priority: "medium",
    assignee: "panelo-guy",
    labels: ["internal"],
    parent: "q4-pipeline-review",
  }),
  t({
    id: "globex-discovery-call",
    key: "CRM-138",
    title: "Discovery call with Globex's EMEA team",
    column: "prospecting",
    status: "todo",
    priority: "high",
    assignee: "cameron-williamson",
    collaborators: ["brooklyn-simmons"],
    labels: ["pipeline"],
    description: "Their London office wants its own workspace. Map the team, their tools and who signs.",
    due: "2026-09-22",
    comments: [{ who: "cameron-williamson", text: "Booked for Tuesday 10:00 London time.", daysAgo: 1 }],
  }),
  t({
    id: "qualify-pricing-leads",
    key: "CRM-125",
    title: "Qualify inbound leads from the pricing page",
    column: "prospecting",
    status: "progress",
    priority: "high",
    assignee: "robert-fox",
    labels: ["pipeline"],
    description: "Twenty-three demo requests came in after the pricing change. Score them and book the best fits.",
    due: "2026-09-16",
    comments: [
      { who: "robert-fox", text: "Eleven qualified so far; four want a call this week.", daysAgo: 1 },
      { who: "panelo-guy", text: "Route the enterprise ones to Floyd.", daysAgo: 0 },
    ],
  }),
  t({
    id: "q4-webinar-plan",
    key: "CRM-113",
    title: "Plan Q4 Customer Webinar Series",
    column: "prospecting",
    status: "todo",
    priority: "medium",
    assignee: "annette-black",
    collaborators: ["panelo-guy", "brooklyn-simmons"],
    labels: ["marketing"],
    description: "Three sessions for prospects in the evaluation stage, each ending with a booked demo.",
    due: "2026-10-12",
    files: 3,
  }),
  t({
    id: "webinar-topics",
    key: "CRM-130",
    title: "Pick three webinar topics",
    column: "prospecting",
    status: "done",
    priority: "medium",
    assignee: "annette-black",
    labels: ["marketing"],
    parent: "q4-webinar-plan",
  }),
  t({
    id: "webinar-speakers",
    key: "CRM-131",
    title: "Book guest speakers",
    column: "prospecting",
    status: "progress",
    priority: "medium",
    assignee: "brooklyn-simmons",
    labels: ["marketing"],
    parent: "q4-webinar-plan",
  }),
  t({
    id: "webinar-registration",
    key: "CRM-132",
    title: "Set up the registration page",
    column: "prospecting",
    status: "todo",
    priority: "low",
    assignee: "annette-black",
    labels: ["marketing"],
    parent: "q4-webinar-plan",
  }),
  t({
    id: "pricing-page-refresh",
    key: "CRM-114",
    title: "Refresh Pricing Page Screenshots",
    column: "prospecting",
    status: "backlog",
    priority: "low",
    assignee: "annette-black",
    labels: ["marketing"],
    due: "2026-10-09",
    files: 1,
  }),

  /* Follow-ups */
  t({
    id: "send-initech-proposal",
    key: "CRM-115",
    title: "Send proposal to Initech after the demo",
    column: "followups",
    status: "progress",
    priority: "urgent",
    assignee: "floyd-miles",
    collaborators: ["panelo-guy"],
    labels: ["pipeline", "urgent"],
    description: "Pricing for 120 seats with the annual discount they asked about. Legal wants the DPA attached.",
    due: "2026-09-16",
    files: 4,
    comments: [
      { who: "floyd-miles", text: "Demo went well. They want the proposal before Thursday's board call.", daysAgo: 2 },
      { who: "panelo-guy", text: "Approved 12% for the annual term. Go ahead.", daysAgo: 1 },
    ],
  }),
  t({
    id: "initech-integration-demo",
    key: "CRM-116",
    title: "Initech integration demo for their IT team",
    column: "followups",
    status: "todo",
    priority: "high",
    assignee: "brooklyn-simmons",
    collaborators: ["floyd-miles"],
    labels: ["pipeline"],
    description: "Show the Salesforce sync and SSO end to end; their IT lead signs off before procurement.",
    due: "2026-09-17",
  }),
  t({
    id: "acme-security-review",
    key: "CRM-139",
    title: "Answer Acme's security review questionnaire",
    column: "followups",
    status: "review",
    priority: "high",
    assignee: "brooklyn-simmons",
    collaborators: ["dianne-russell"],
    labels: ["onboarding", "internal"],
    description: "142 questions on data residency, retention and SSO. Legal reviews the answers before they go back.",
    due: "2026-09-18",
    files: 2,
    comments: [{ who: "dianne-russell", text: "Legal has the draft; their sign-off is due Thursday.", daysAgo: 1 }],
  }),
  t({
    id: "monthly-product-discussion",
    key: "CRM-111",
    title: "Monthly Product Discussion",
    column: "followups",
    status: "todo",
    priority: "medium",
    assignee: "panelo-guy",
    collaborators: ["annette-black", "brooklyn-simmons", "dianne-russell"],
    labels: ["internal", "marketing"],
    description: "Design and marketing plan the next product sales and reports with the CEO.",
    due: "2026-09-24",
    files: 5,
    comments: [{ who: "annette-black", text: "I'll bring the Q3 campaign numbers.", daysAgo: 3 }],
  }),
  t({
    id: "launch-email",
    key: "CRM-117",
    title: "Draft Launch Announcement Email",
    column: "followups",
    status: "review",
    priority: "medium",
    assignee: "robert-fox",
    collaborators: ["annette-black"],
    labels: ["marketing"],
    due: "2026-10-15",
    files: 1,
    comments: [{ who: "annette-black", text: "Shorter subject line, and lead with the customer quote.", daysAgo: 1 }],
  }),
  t({
    id: "monthly-sales-revenue",
    key: "CRM-109",
    title: "Input Data for Monthly Sales Revenue",
    column: "followups",
    status: "done",
    priority: "low",
    assignee: "panelo-guy",
    labels: ["internal"],
    due: "2026-09-12",
    files: 2,
  }),

  /* Onboarding */
  t({
    id: "acme-onboarding-call",
    key: "CRM-121",
    title: "Onboarding call with Acme",
    column: "onboarding",
    status: "review",
    priority: "high",
    assignee: "dianne-russell",
    collaborators: ["brooklyn-simmons"],
    labels: ["onboarding"],
    description: "Kickoff with Acme's sales ops team: import, roles, and the first two weeks of training.",
    due: "2026-09-18",
    files: 1,
    comments: [
      {
        who: "brooklyn-simmons",
        text: "Their contact export has duplicate emails. I'll dedupe before the import.",
        daysAgo: 1,
      },
    ],
  }),
  t({
    id: "acme-kickoff-agenda",
    key: "CRM-133",
    title: "Send the kickoff agenda",
    column: "onboarding",
    status: "done",
    priority: "medium",
    assignee: "dianne-russell",
    labels: ["onboarding"],
    parent: "acme-onboarding-call",
  }),
  t({
    id: "acme-contact-import",
    key: "CRM-134",
    title: "Import contacts from their old CRM",
    column: "onboarding",
    status: "progress",
    priority: "high",
    assignee: "brooklyn-simmons",
    labels: ["onboarding"],
    parent: "acme-onboarding-call",
  }),
  t({
    id: "acme-admin-training",
    key: "CRM-135",
    title: "Schedule admin training",
    column: "onboarding",
    status: "todo",
    priority: "medium",
    assignee: "dianne-russell",
    labels: ["onboarding"],
    parent: "acme-onboarding-call",
  }),
  t({
    id: "onboarding-checklist",
    key: "CRM-122",
    title: "Prepare Customer Onboarding Checklist",
    column: "onboarding",
    status: "progress",
    priority: "medium",
    assignee: "dianne-russell",
    labels: ["onboarding", "internal"],
    description: "One checklist every new account gets, from the welcome email to the 30-day check-in.",
    due: "2026-10-15",
  }),
  t({
    id: "umbrella-sso-setup",
    key: "CRM-123",
    title: "Set up SSO for Umbrella Corp",
    column: "onboarding",
    status: "todo",
    priority: "urgent",
    assignee: "brooklyn-simmons",
    labels: ["onboarding", "urgent"],
    description: "Their security team blocks logins until Okta is connected. Go-live is Monday.",
    due: "2026-09-17",
    comments: [{ who: "dianne-russell", text: "Their admin is out until Wednesday.", daysAgo: 0 }],
  }),
  t({
    id: "stark-migration",
    key: "CRM-126",
    title: "Migrate Stark Industries from spreadsheets",
    column: "onboarding",
    status: "backlog",
    priority: "medium",
    labels: ["onboarding"],
    due: "2026-10-02",
    files: 6,
  }),

  /* Renewals */
  t({
    id: "globex-renewal",
    key: "CRM-124",
    title: "Contract renewal: Globex",
    column: "renewals",
    status: "progress",
    priority: "urgent",
    assignee: "panelo-guy",
    collaborators: ["cameron-williamson"],
    labels: ["renewal", "urgent"],
    description: "Globex renews on Oct 1 with 40 more seats. Procurement wants a two-year option.",
    due: "2026-09-18",
    files: 3,
    comments: [
      {
        who: "cameron-williamson",
        text: "Assigned to you, since you own the relationship with their CFO.",
        daysAgo: 1,
      },
    ],
  }),
  t({
    id: "globex-seat-count",
    key: "CRM-136",
    title: "Confirm the seat count with Globex",
    column: "renewals",
    status: "done",
    priority: "high",
    assignee: "cameron-williamson",
    labels: ["renewal"],
    parent: "globex-renewal",
  }),
  t({
    id: "globex-renewal-quote",
    key: "CRM-137",
    title: "Send the two-year renewal quote",
    column: "renewals",
    status: "todo",
    priority: "urgent",
    assignee: "panelo-guy",
    labels: ["renewal"],
    parent: "globex-renewal",
  }),
  t({
    id: "globex-escalation",
    key: "CRM-140",
    title: "Globex escalation: Salesforce sync dropping deals",
    column: "renewals",
    status: "progress",
    priority: "urgent",
    assignee: "dianne-russell",
    collaborators: ["brooklyn-simmons"],
    labels: ["renewal", "urgent"],
    description: "Deals over $100k stop syncing after a stage change. Fix it before the renewal call, or it sinks it.",
    due: "2026-09-16",
    comments: [
      {
        who: "brooklyn-simmons",
        text: "Reproduced it: the sync drops deals with a custom currency field.",
        daysAgo: 0,
      },
    ],
  }),
  t({
    id: "northwind-renewal",
    key: "CRM-141",
    title: "Northwind renewal: year-two pricing",
    column: "renewals",
    status: "todo",
    priority: "high",
    assignee: "floyd-miles",
    labels: ["renewal"],
    description: "Northwind's contract ends Nov 30. They asked for a three-year price lock.",
    due: "2026-10-01",
    files: 1,
  }),
  t({
    id: "acme-qbr",
    key: "CRM-142",
    title: "Acme quarterly business review",
    column: "renewals",
    status: "backlog",
    priority: "medium",
    assignee: "dianne-russell",
    collaborators: ["panelo-guy"],
    labels: ["renewal"],
    description: "Usage, adoption by team and the expansion case for Acme's support org.",
    due: "2026-10-06",
  }),
  t({
    id: "hooli-renewal-risk",
    key: "CRM-129",
    title: "Renewal risk: Hooli usage dropped 30%",
    column: "renewals",
    status: "todo",
    priority: "high",
    assignee: "dianne-russell",
    labels: ["renewal", "urgent"],
    description: "Weekly active seats fell from 180 to 126 since August. Book a health check before the renewal call.",
    due: "2026-09-21",
  }),
  t({
    id: "revenue-recap",
    key: "CRM-128",
    title: "Create Monthly Revenue Recap for All Product Lines",
    column: "renewals",
    status: "todo",
    priority: "medium",
    assignee: "floyd-miles",
    collaborators: ["panelo-guy"],
    labels: ["renewal", "internal"],
    due: "2026-10-11",
    files: 2,
  }),
  t({
    id: "wayne-renewal",
    key: "CRM-110",
    title: "Renew Wayne Enterprises on the Growth plan",
    column: "renewals",
    status: "done",
    priority: "medium",
    assignee: "cameron-williamson",
    labels: ["renewal"],
    due: "2026-09-09",
    files: 1,
  }),
  t({
    id: "q3-campaign-archive",
    key: "CRM-106",
    title: "Archive Q3 Campaign Assets",
    column: "renewals",
    status: "canceled",
    priority: "none",
    assignee: "annette-black",
    labels: ["marketing"],
    due: "2026-09-13",
  }),
];

/* ---------------------------------------------------------------- Filters */

export type Filters = {
  readonly status: readonly TaskStatus[];
  /** Person ids, or "none" for unassigned. */
  readonly assignee: readonly string[];
  readonly priority: readonly Priority[];
  readonly label: readonly LabelId[];
  /** Only sub-tasks, or only tasks that have sub-tasks. */
  readonly parent: boolean;
  readonly sub: boolean;
  readonly query: string;
};

export const NO_FILTERS: Filters = {
  status: [],
  assignee: [],
  priority: [],
  label: [],
  parent: false,
  sub: false,
  query: "",
};

export const filterCount = (f: Filters) =>
  f.status.length +
  f.assignee.length +
  f.priority.length +
  f.label.length +
  Number(f.parent) +
  Number(f.sub) +
  Number(Boolean(f.query));

export function matches(task: Task, f: Filters, all: readonly Task[]) {
  if (f.status.length && !f.status.includes(task.status)) return false;
  if (f.assignee.length && !f.assignee.includes(task.assignee ?? "none")) return false;
  if (f.priority.length && !f.priority.includes(task.priority)) return false;
  if (f.label.length && !task.labels.some((l) => f.label.includes(l))) return false;
  if (f.parent && !task.parent) return false;
  if (f.sub && !all.some((x) => x.parent === task.id)) return false;
  if (f.query && !`${task.key} ${task.title}`.toLowerCase().includes(f.query.toLowerCase())) return false;
  return true;
}
