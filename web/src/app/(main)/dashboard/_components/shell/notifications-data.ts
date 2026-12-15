import { TEAM } from "@/data/crm";

export type Notification = {
  readonly id: string;
  /** Teammate id from `TEAM`. */
  readonly who: string;
  readonly what: string;
  readonly subject: string;
  readonly to?: string;
  readonly when: string;
  readonly href: string;
  readonly unread: boolean;
};

export const NOTIFICATIONS: readonly Notification[] = [
  {
    id: "n1",
    who: "floyd-miles",
    what: "triggered",
    subject: "BONK price alert",
    when: "12m",
    href: "/dashboard/alerts",
    unread: true,
  },
  {
    id: "n2",
    who: "dianne-russell",
    what: "published",
    subject: "Your cited Solana brief",
    when: "1h",
    href: "/dashboard/briefs",
    unread: true,
  },
  {
    id: "n3",
    who: "robert-fox",
    what: "flagged",
    subject: "Mint authority changed",
    when: "3h",
    href: "/dashboard/alerts",
    unread: true,
  },
  {
    id: "n4",
    who: "brooklyn-simmons",
    what: "added",
    subject: "Tokenized stocks to RWA coverage",
    when: "Yesterday",
    href: "/dashboard/search?q=tokenized",
    unread: false,
  },
  {
    id: "n5",
    who: "cameron-williamson",
    what: "settled",
    subject: "USDC Pro payment",
    when: "Yesterday",
    href: "/dashboard/settings",
    unread: false,
  },
];

export const whoOf = (id: string) => TEAM.find((p) => p.id === id) ?? TEAM[0];
