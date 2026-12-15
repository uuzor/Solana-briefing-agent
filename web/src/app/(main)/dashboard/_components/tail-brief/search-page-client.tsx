"use client";

import { useSearchParams } from "next/navigation";

import { SearchPanel } from "./search-panel";

export function SearchPageClient() {
  const query = useSearchParams().get("q") ?? "";
  return <SearchPanel key={query} initialQuery={query} />;
}
