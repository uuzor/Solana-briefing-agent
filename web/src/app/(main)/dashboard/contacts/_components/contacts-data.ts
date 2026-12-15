import { CONTACT_STAGES, type ContactStage, type LabelId, type TaskStatus } from "@/data/crm";
import { DEMO_NOW } from "@/lib/demo-clock";
import { formatDate } from "@/lib/utils";

/*
 * The contact book: the people from the previous Contacts board, each at one of the five
 * accounts the sidebar links to, with a stage, an owner from TEAM, labels, open tasks and
 * the last time someone touched them. Days are counted back from DEMO_NOW.
 */

export const COMPANIES = [
  { id: "acme-corp", name: "Acme Corp" },
  { id: "globex", name: "Globex" },
  { id: "northwind", name: "Northwind" },
  { id: "initech", name: "Initech" },
  { id: "umbrella", name: "Umbrella Co" },
] as const;
export type CompanyId = (typeof COMPANIES)[number]["id"];
export const companyOf = (id: CompanyId) => COMPANIES.find((c) => c.id === id) ?? COMPANIES[0];
export const isCompany = (value: string | null): value is CompanyId => COMPANIES.some((c) => c.id === value);
export const isStage = (value: string | null): value is ContactStage => CONTACT_STAGES.some((s) => s === value);

export type Touch = "call" | "email" | "meeting";

export type Contact = {
  readonly id: string;
  readonly name: string;
  readonly initials: string;
  readonly tone: string;
  readonly avatar?: string;
  readonly title: string;
  readonly company: CompanyId;
  readonly email: string;
  readonly phone: string;
  readonly location: string;
  readonly stage: ContactStage;
  /** A TEAM member id. */
  readonly owner: string;
  readonly labels: readonly LabelId[];
  /** Days since anyone last called, emailed, met or noted them. */
  readonly touched: number;
  /** Days since they were added. */
  readonly since: number;
  /** How they were last touched, for the activity feed. */
  readonly how: Touch;
  /** Open task ids, see TASKS. */
  readonly tasks: readonly string[];
  /** The latest note on them, shown in their activity. */
  readonly note?: { readonly who: string; readonly text: string; readonly daysAgo: number };
};

const TONES = [
  "bg-tone-orange-solid",
  "bg-tone-cyan-solid",
  "bg-tone-green-solid",
  "bg-tone-violet-solid",
  "bg-tone-blue-solid",
] as const;

export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

export const slugOf = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

type Seed = Omit<Contact, "id" | "initials" | "tone" | "avatar" | "email"> & { readonly email?: string };

function contact(seed: Seed, index: number): Contact {
  const id = slugOf(seed.name);
  return {
    ...seed,
    id,
    initials: initialsOf(seed.name),
    tone: TONES[index % TONES.length],
    avatar: `/avatars/${id}.png`,
    email: seed.email ?? `${id.replace(/-/g, "")}@example.com`,
  };
}

export const CONTACTS: readonly Contact[] = (
  [
    // Leads
    {
      name: "Leslie Alexander",
      title: "Procurement Lead",
      company: "acme-corp",
      phone: "(217) 555-0113",
      location: "Chicago",
      stage: "lead",
      owner: "panelo-guy",
      labels: ["pipeline", "urgent"],
      touched: 0,
      since: 12,
      how: "call",
      tasks: ["acme-security-review"],
      note: {
        who: "panelo-guy",
        text: "Security questionnaire is the last blocker before they sign. Legal wants it by Friday.",
        daysAgo: 0,
      },
    },
    {
      name: "Kristin Watson",
      title: "Head of Operations",
      company: "initech",
      phone: "(671) 555-0110",
      location: "Austin",
      stage: "lead",
      owner: "robert-fox",
      labels: ["pipeline"],
      touched: 1,
      since: 9,
      how: "meeting",
      tasks: ["send-initech-proposal"],
    },
    {
      name: "Esther Howard",
      title: "VP Marketing",
      company: "globex",
      phone: "(205) 555-0100",
      location: "Denver",
      stage: "lead",
      owner: "floyd-miles",
      labels: ["pipeline", "marketing"],
      touched: 3,
      since: 16,
      how: "email",
      tasks: ["globex-discovery-call"],
    },
    {
      name: "Guy Hawkins",
      title: "IT Director",
      company: "umbrella",
      phone: "(629) 555-0129",
      location: "Seattle",
      stage: "lead",
      owner: "cameron-williamson",
      labels: ["pipeline"],
      touched: 9,
      since: 20,
      how: "email",
      tasks: [],
    },
    {
      name: "Savannah Nguyen",
      title: "Founder",
      company: "northwind",
      phone: "(303) 555-0105",
      location: "Portland",
      stage: "lead",
      owner: "robert-fox",
      labels: [],
      touched: 21,
      since: 40,
      how: "email",
      tasks: [],
    },
    {
      name: "Ronald Richards",
      title: "Finance Manager",
      company: "initech",
      phone: "(406) 555-0120",
      location: "Boise",
      stage: "lead",
      owner: "floyd-miles",
      labels: [],
      touched: 34,
      since: 52,
      how: "call",
      tasks: [],
    },
    // Customers
    {
      name: "Cody Fisher",
      title: "Product Manager",
      company: "acme-corp",
      email: "codyfisher@example.com",
      phone: "(671) 555-0110",
      location: "Austin",
      stage: "customer",
      owner: "dianne-russell",
      labels: ["onboarding"],
      touched: 2,
      since: 64,
      how: "meeting",
      tasks: ["onboarding-checklist"],
      note: {
        who: "dianne-russell",
        text: "Kickoff went well. Their admins want a second training slot for the EU team.",
        daysAgo: 2,
      },
    },
    {
      name: "Jenny Wilson",
      title: "Head of Sales",
      company: "globex",
      email: "jennywilson@example.com",
      phone: "(671) 555-0114",
      location: "Austin",
      stage: "customer",
      owner: "dianne-russell",
      labels: ["renewal", "urgent"],
      touched: 1,
      since: 210,
      how: "call",
      tasks: ["globex-escalation"],
      note: {
        who: "floyd-miles",
        text: "Double-billed in August. Finance is issuing the credit; she wants it confirmed in writing.",
        daysAgo: 1,
      },
    },
    {
      name: "Albert Flores",
      title: "Customer Success Lead",
      company: "northwind",
      email: "albertflores@example.com",
      phone: "(671) 555-0117",
      location: "Austin",
      stage: "customer",
      owner: "panelo-guy",
      labels: ["renewal"],
      touched: 5,
      since: 340,
      how: "email",
      tasks: ["northwind-renewal"],
    },
    {
      name: "Kathryn Murphy",
      title: "COO",
      company: "acme-corp",
      email: "kathrynmurphy@example.com",
      phone: "(671) 555-0119",
      location: "Austin",
      stage: "customer",
      owner: "panelo-guy",
      labels: ["renewal"],
      touched: 7,
      since: 410,
      how: "meeting",
      tasks: ["acme-qbr"],
    },
    {
      name: "Devon Lane",
      title: "Engineering Manager",
      company: "umbrella",
      email: "devonlane@example.com",
      phone: "(671) 555-0112",
      location: "Austin",
      stage: "customer",
      owner: "brooklyn-simmons",
      labels: ["onboarding"],
      touched: 12,
      since: 30,
      how: "call",
      tasks: ["umbrella-sso-setup"],
    },
    {
      name: "Theresa Webb",
      title: "Operations Analyst",
      company: "northwind",
      phone: "(808) 555-0111",
      location: "Honolulu",
      stage: "customer",
      owner: "cameron-williamson",
      labels: [],
      touched: 18,
      since: 150,
      how: "email",
      tasks: [],
    },
    // Partners
    {
      name: "Arlene McCoy",
      title: "Partnerships Director",
      company: "globex",
      email: "arlenecoy@example.com",
      phone: "(671) 555-0115",
      location: "Austin",
      stage: "partner",
      owner: "annette-black",
      labels: ["marketing"],
      touched: 4,
      since: 260,
      how: "meeting",
      tasks: ["q4-webinar-plan"],
    },
    {
      name: "Jacob Jones",
      title: "Solutions Architect",
      company: "initech",
      email: "jacobjones@example.com",
      phone: "(671) 555-0116",
      location: "Austin",
      stage: "partner",
      owner: "brooklyn-simmons",
      labels: ["internal"],
      touched: 6,
      since: 120,
      how: "call",
      tasks: ["initech-integration-demo"],
    },
    {
      name: "Wade Warren",
      title: "Channel Manager",
      company: "umbrella",
      email: "wadewarren@example.com",
      phone: "(671) 555-0118",
      location: "Austin",
      stage: "partner",
      owner: "floyd-miles",
      labels: ["marketing"],
      touched: 15,
      since: 190,
      how: "email",
      tasks: ["launch-email"],
    },
    {
      name: "Darlene Robertson",
      title: "Agency Lead",
      company: "northwind",
      phone: "(684) 555-0102",
      location: "San Diego",
      stage: "partner",
      owner: "annette-black",
      labels: [],
      touched: 26,
      since: 300,
      how: "email",
      tasks: [],
    },
  ] satisfies Seed[]
).map(contact);

/** The open tasks contacts link to; ids match `/dashboard/tasks?task=<id>`. */
export const TASKS: Record<string, { readonly title: string; readonly status: TaskStatus; readonly due: number }> = {
  "acme-security-review": { title: "Answer Acme security questionnaire", status: "review", due: 3 },
  "send-initech-proposal": { title: "Send pricing proposal to Initech", status: "todo", due: 2 },
  "globex-discovery-call": { title: "Discovery call with Globex marketing", status: "progress", due: 1 },
  "onboarding-checklist": { title: "Prepare Customer Onboarding Checklist", status: "progress", due: 30 },
  "globex-escalation": { title: "Resolve Globex invoice escalation", status: "progress", due: 0 },
  "northwind-renewal": { title: "Send Northwind renewal quote", status: "todo", due: 9 },
  "acme-qbr": { title: "Prepare Acme quarterly business review", status: "backlog", due: 21 },
  "umbrella-sso-setup": { title: "Set up SSO for Umbrella Co", status: "todo", due: 5 },
  "q4-webinar-plan": { title: "Plan Q4 Customer Webinar Series", status: "todo", due: 27 },
  "initech-integration-demo": { title: "Co-host integration demo with Initech", status: "backlog", due: 14 },
  "launch-email": { title: "Draft Launch Announcement Email", status: "review", due: 30 },
};

/* ------------------------------------------------------------------ Dates */

const DAY = 86_400_000;
export const daysAgo = (d: number) => new Date(DEMO_NOW.getTime() - d * DAY);
export const daysAhead = (d: number) => new Date(DEMO_NOW.getTime() + d * DAY);
/** "Today", "Yesterday", then "Sep 12". */
export const touchedLabel = (d: number) => {
  if (d === 0) return "Today";
  if (d === 1) return "Yesterday";
  return formatDate(daysAgo(d));
};
/** Quiet means nobody has touched them for two weeks or more. */
export const QUIET_DAYS = 14;

/* ------------------------------------------------------------ Paste input */

/** The address inside whatever was pasted ("Jane <JANE@x.com>", "mailto:jane@x.com"), lower-cased; null if none. */
export const emailFrom = (raw: string) =>
  raw.match(/[^\s<>"'(),;:]+@[^\s<>"'(),;:]+\.[a-z]{2,}/i)?.[0].toLowerCase() ?? null;

/** A pasted number with its spacing tidied ("+1 (555) 123-4567", "555.123.4567 ext 12"); null under 7 digits. */
export const phoneFrom = (raw: string) => {
  const tidy = raw.replace(/^tel:/i, "").replace(/\s+/g, " ").trim();
  const digits = tidy.match(/\d/g)?.length ?? 0;
  return digits >= 7 && /^[\d\s().+-]+(?:\s*(?:x|ext\.?)\s*\d+)?$/i.test(tidy) ? tidy : null;
};

/* ---------------------------------------------------------------- Filters */

export type Filters = {
  stage: ContactStage[];
  owner: string[];
  company: CompanyId[];
  label: LabelId[];
  /** Only contacts with open tasks. */
  tasks: boolean;
  /** Only contacts nobody has touched for QUIET_DAYS. */
  quiet: boolean;
  query: string;
};

export const NO_FILTERS: Filters = {
  stage: [],
  owner: [],
  company: [],
  label: [],
  tasks: false,
  quiet: false,
  query: "",
};

export function matches(c: Contact, f: Filters) {
  if (f.stage.length && !f.stage.includes(c.stage)) return false;
  if (f.owner.length && !f.owner.includes(c.owner)) return false;
  if (f.company.length && !f.company.includes(c.company)) return false;
  if (f.label.length && !c.labels.some((l) => f.label.includes(l))) return false;
  if (f.tasks && !c.tasks.length) return false;
  if (f.quiet && c.touched < QUIET_DAYS) return false;
  const q = f.query.trim().toLowerCase();
  if (q && !`${c.name} ${c.title} ${companyOf(c.company).name} ${c.email}`.toLowerCase().includes(q)) return false;
  return true;
}
