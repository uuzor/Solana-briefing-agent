import { ClipboardCheck, FileText, Search } from "@keyline-icons/react";

import type { NavIcon } from "@/navigation/sidebar/sidebar-items";

export type ResultKind = "tasks" | "notes" | "contacts";

export const RESULT_KINDS: Record<ResultKind, { label: string; icon: NavIcon }> = {
  tasks: { label: "Search", icon: Search },
  notes: { label: "Briefs", icon: FileText },
  contacts: { label: "Watchlist", icon: ClipboardCheck },
};

export type SearchResult = {
  id: string;
  kind: ResultKind;
  title: string;
  description: string;
  path: string;
  meta: string;
  href: string;
};

export const searchIndex: SearchResult[] = [
  {
    id: "s-1",
    kind: "tasks",
    title: "Search CoinGecko",
    description: "Find any token by ticker or name, including long-tail and RWA assets.",
    path: "Search / Coins",
    meta: "Live CoinGecko data",
    href: "/dashboard/search",
  },
  {
    id: "s-2",
    kind: "tasks",
    title: "Tokenized stocks",
    description: "Search the RWA long tail: tokenized equities, ETFs, and treasuries.",
    path: "Search / RWA",
    meta: "CoinGecko categories",
    href: "/dashboard/search?q=tokenized",
  },
  {
    id: "w-1",
    kind: "contacts",
    title: "Add BONK to watchlist",
    description: "Watch a Solana token and let Tail Brief track its price and safety.",
    path: "Watchlist",
    meta: "Solana mainnet",
    href: "/dashboard/watchlist",
  },
  {
    id: "b-1",
    kind: "notes",
    title: "Create a cited brief",
    description: "Collect wallet, watchlist, movers, and RWA sections with a citation per number.",
    path: "Briefs",
    meta: "On demand",
    href: "/dashboard/briefs",
  },
  {
    id: "a-1",
    kind: "notes",
    title: "Price and safety alerts",
    description: "Mint authority, freeze authority, holder concentration, and liquidity rules.",
    path: "Alerts",
    meta: "Solana-native",
    href: "/dashboard/alerts",
  },
  {
    id: "p-1",
    kind: "contacts",
    title: "Billing and plan",
    description: "USDC-billed Pro credits and account settings.",
    path: "Settings",
    meta: "USDC on Solana",
    href: "/dashboard/settings",
  },
];

export function searchWorkspace(query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  return searchIndex.filter((r) =>
    [r.title, r.description, r.path, r.meta].some((field) => field.toLowerCase().includes(needle)),
  );
}
