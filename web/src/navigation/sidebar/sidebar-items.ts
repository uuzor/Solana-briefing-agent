import type { ComponentType, SVGProps } from "react";

import {
  Bell,
  Box,
  ClipboardCheck,
  Cloud,
  FileText,
  Globe,
  Grid2x2,
  Plane,
  Rocket,
  Search,
  Sparkle,
} from "@keyline-icons/react";

/*
 * Everything the sidebar draws, in one place: the rail's spaces, the panel's quick rows,
 * the workspace sections with their sub-views, and the key accounts. Swap these lists and
 * the rail, the panel, the collapsed icons and the ⌘K menu all follow.
 */

export type NavIcon = ComponentType<SVGProps<SVGSVGElement>>;

/** A page in the app; ⌘K "Go to" and the breadcrumb read this list. */
export type SidebarLink = { id: string; title: string; url: string; icon: NavIcon };

/** Sub-view under a workspace row (a tab or a saved filter of that page). */
export type SubView = { id: string; title: string; url: string };

/** A workspace row: a page, optional sub-views that fold under it, an optional count and create link. */
export type WorkspaceItem = SidebarLink & { count?: number; create?: string; children?: SubView[] };

export type SidebarSection = { id: number; label: string; items: SidebarLink[] };

export const overview: SidebarLink = { id: "overview", title: "Overview", url: "/dashboard/default", icon: Grid2x2 };

export const workspaceNav: WorkspaceItem[] = [
  {
    id: "chat",
    title: "CoinDayTime",
    url: "/dashboard/chat",
    icon: Sparkle,
  },
  {
    id: "agent",
    title: "Agent runs",
    url: "/dashboard/agent",
    icon: Sparkle,
  },
  {
    id: "search",
    title: "Search",
    url: "/dashboard/search",
    icon: Search,
    children: [
      { id: "search:coins", title: "Coins", url: "/dashboard/search" },
      { id: "search:rwa", title: "RWA", url: "/dashboard/search?q=tokenized" },
    ],
  },
  {
    id: "watchlist",
    title: "Watchlist",
    url: "/dashboard/watchlist",
    icon: ClipboardCheck,
    create: "/dashboard/watchlist?new=1",
  },
  {
    id: "briefs",
    title: "Briefs",
    url: "/dashboard/briefs",
    icon: FileText,
    create: "/dashboard/briefs?new=1",
  },
  { id: "alerts", title: "Alerts", url: "/dashboard/alerts", icon: Bell },
];

/** Every page once, for the breadcrumb, the 404 and ⌘K. */
export const sidebarItems: SidebarSection[] = [
  {
    id: 1,
    label: "Pages",
    items: [overview, ...workspaceNav.map(({ id, title, url, icon }) => ({ id, title, url, icon }))],
  },
];

/** "New brief" quick row. */
export const myTasks = {
  title: "New brief",
  url: "/dashboard/briefs",
  icon: Sparkle,
  create: "/dashboard/briefs?new=1",
};

/** Account tiles take the tone hues, so they keep their weight in dark mode. */
export const ACCOUNT_TONES = ["blue", "violet", "green", "cyan", "orange"] as const;
export type AccountTone = (typeof ACCOUNT_TONES)[number];

export type Account = {
  id: string;
  name: string;
  icon: NavIcon;
  tone: AccountTone;
  /** Open deals, shown when the account unfolds. */
  deals: { name: string; value: string }[];
};

export const accounts: Account[] = [
  {
    id: "bonk",
    name: "BONK",
    icon: Rocket,
    tone: "orange",
    deals: [{ name: "Memecoin", value: "watch" }],
  },
  { id: "jup", name: "JUP", icon: Globe, tone: "violet", deals: [{ name: "DeFi", value: "watch" }] },
  { id: "usdc", name: "USDC", icon: Plane, tone: "blue", deals: [{ name: "Stablecoin", value: "watch" }] },
  { id: "rwa", name: "RWA", icon: Box, tone: "green", deals: [] },
  { id: "sol", name: "SOL", icon: Cloud, tone: "cyan", deals: [{ name: "Layer 1", value: "watch" }] },
];

export const accountUrl = (id: string) => `/dashboard/search?q=${encodeURIComponent(id)}`;
