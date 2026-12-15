/*
 * The CRM's shared cast and vocabulary. Every screen reads people, task statuses,
 * priorities and labels from here, so the same person, colour and word mean the
 * same thing on the Overview, the board, the contact list and the notes.
 */

export type Person = {
  readonly id: string;
  readonly name: string;
  readonly initials: string;
  /** Face fill when there is no photo, from the tone tokens. */
  readonly tone: string;
  readonly avatar?: string;
  readonly email: string;
  readonly role: string;
};

const TONES = [
  "bg-tone-orange-solid",
  "bg-tone-cyan-solid",
  "bg-tone-green-solid",
  "bg-tone-violet-solid",
  "bg-tone-blue-solid",
  "bg-tone-yellow-solid",
] as const;

const person = (name: string, role: string, index: number, photo = true): Person => {
  const slug = name.toLowerCase().replace(/\s+/g, "-");
  return {
    id: slug,
    name,
    initials: name
      .split(" ")
      .map((part) => part[0])
      .join("")
      .slice(0, 2),
    tone: TONES[index % TONES.length],
    avatar: photo ? `/avatars/${slug}.png` : undefined,
    email: `${slug.replace(/-/g, "")}@example.com`,
    role,
  };
};

/** The signed-in user. */
export const ME: Person = {
  ...person("Tail Brief Demo", "Solana analyst", 4, false),
  id: "panelo-guy",
  email: "demo@tailbrief.xyz",
};

/** Teammates who own tasks, notes and accounts. */
export const TEAM: readonly Person[] = [
  ME,
  person("Floyd Miles", "Account Executive", 0),
  person("Dianne Russell", "Customer Success", 1),
  person("Robert Fox", "Sales Development", 2),
  person("Annette Black", "Marketing", 3, false),
  person("Brooklyn Simmons", "Solutions Engineer", 5),
  person("Cameron Williamson", "Account Executive", 1),
];

export const personOf = (id?: string) => TEAM.find((p) => p.id === id);

/* ------------------------------------------------------------------ Tasks */

export const TASK_STATUSES = ["review", "progress", "todo", "backlog", "done", "canceled"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

/** Group pills are the status tone at a fraction, so each reads at a glance and still holds in dark. */
export const TASK_STATUS: Record<TaskStatus, { label: string; pill: string; icon: string }> = {
  review: { label: "In review", pill: "bg-tone-blue-solid/25", icon: "text-tone-blue-solid" },
  progress: { label: "In progress", pill: "bg-tone-yellow-solid/40", icon: "text-tone-yellow-solid" },
  todo: { label: "Todo", pill: "bg-foreground/[0.07]", icon: "text-muted-foreground" },
  backlog: { label: "Backlog", pill: "bg-tone-yellow-solid/20", icon: "text-muted-foreground" },
  done: { label: "Done", pill: "bg-tone-green-solid/25", icon: "text-tone-green-solid" },
  canceled: { label: "Canceled", pill: "bg-foreground/[0.07]", icon: "text-muted-foreground/70" },
};

export const PRIORITIES = ["urgent", "high", "medium", "low", "none"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY: Record<Priority, string> = {
  urgent: "Urgent",
  high: "High",
  medium: "Medium",
  low: "Low",
  none: "No priority",
};

/** Labels are 6px dots on a neutral chip; only the dot carries colour. */
export const LABELS = [
  { id: "pipeline", name: "Pipeline", dot: "bg-tone-blue-solid" },
  { id: "onboarding", name: "Onboarding", dot: "bg-tone-green-solid" },
  { id: "renewal", name: "Renewal", dot: "bg-tone-violet-solid" },
  { id: "marketing", name: "Marketing", dot: "bg-tone-yellow-solid" },
  { id: "urgent", name: "Escalation", dot: "bg-tone-orange-solid" },
  { id: "internal", name: "Internal", dot: "bg-muted-foreground/60" },
] as const;
export type LabelId = (typeof LABELS)[number]["id"];
export const labelOf = (id: LabelId) => LABELS.find((l) => l.id === id) ?? LABELS[0];

/* --------------------------------------------------------------- Contacts */

/** Where a contact sits in the relationship, drawn like a task status so lists group the same way. */
export const CONTACT_STAGES = ["lead", "customer", "partner"] as const;
export type ContactStage = (typeof CONTACT_STAGES)[number];
export const CONTACT_STAGE: Record<ContactStage, { label: string; pill: string; dot: string }> = {
  lead: { label: "Leads", pill: "bg-tone-yellow-solid/30", dot: "bg-tone-yellow-solid" },
  customer: { label: "Customers", pill: "bg-tone-green-solid/25", dot: "bg-tone-green-solid" },
  partner: { label: "Partners", pill: "bg-tone-violet-solid/20", dot: "bg-tone-violet-solid" },
};
