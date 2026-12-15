const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "https://tail-brief-api.vercel.app";
const KEY_STORAGE = "tailbrief.apiKey";

export type SearchItem = {
  id: string;
  symbol: string;
  name: string;
  image: string | null;
  marketCapRank: number | null;
  priceUsd: number | null;
  change24hPct: number | null;
  marketCapUsd: number | null;
  match: "symbol" | "name" | "fuzzy";
};

export type SearchResponse = {
  query: string | null;
  symbol: string | null;
  count: number;
  bestMatch: SearchItem | null;
  items: SearchItem[];
  asOf: string;
  attribution: string;
  sources: { endpoint: string; fetchedAt: string }[];
};

export type WatchlistItem = {
  id: string;
  network: string;
  address: string;
  symbol?: string | null;
  name?: string | null;
  note?: string | null;
  createdAt: string;
  priceUsd?: number | null;
  alerts?: number;
};

export type Metric = {
  id: string;
  kind: string;
  label: string;
  value: number | string | boolean | null;
  unit?: string;
  citationId: string;
  asOf: string;
};

export type Citation = {
  id: string;
  endpoint: string;
  params: Record<string, string | number | boolean | null>;
  fetchedAt: string;
  sourceUrl?: string;
};

export type Brief = {
  id: string;
  kind: string;
  status: string;
  asOf: string;
  generatedAt: string;
  summary: string;
  narrative?: {
    summary: string;
    items: { metricId: string; why: string }[];
  };
  sections: {
    type: string;
    title: string;
    items: {
      id: string;
      symbol?: string;
      name?: string;
      title: string;
      why?: string;
      metricIds: string[];
      citationIds: string[];
    }[];
  }[];
  metrics: Metric[];
  citations: Citation[];
  attribution: string;
};

type ApiError = { error?: { code?: string; message?: string } };

function messageOf(body: unknown, fallback: string): string {
  const error = (body as ApiError | null)?.error;
  return error?.message ?? fallback;
}

async function request<T>(path: string, init: RequestInit = {}, key?: string): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("accept", "application/json");
  if (init.body) headers.set("content-type", "application/json");
  if (key) headers.set("authorization", `Bearer ${key}`);

  const response = await fetch(`${API_URL}${path}`, { ...init, headers, cache: "no-store" });
  const text = await response.text();
  const body = text ? (JSON.parse(text) as unknown) : null;
  if (!response.ok) throw new Error(messageOf(body, `Request failed (${response.status})`));
  return body as T;
}

export function getApiKey(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(KEY_STORAGE);
}

export function clearApiKey(): void {
  if (typeof window !== "undefined") window.localStorage.removeItem(KEY_STORAGE);
}

export async function ensureUser(): Promise<string> {
  const existing = getApiKey();
  if (existing) return existing;

  const created = await request<{ apiKey: string }>("/users", {
    method: "POST",
    body: JSON.stringify({ label: "CoinDayTime web" }),
  });
  window.localStorage.setItem(KEY_STORAGE, created.apiKey);
  return created.apiKey;
}

export async function searchCoins(query: string): Promise<SearchResponse> {
  const params = new URLSearchParams({ q: query, limit: "12" });
  return request<SearchResponse>(`/search?${params.toString()}`);
}

export async function listWatchlist(): Promise<{ items: WatchlistItem[] }> {
  const key = await ensureUser();
  return request<{ items: WatchlistItem[] }>("/watchlist?enrich=price", {}, key);
}

export async function addToWatchlist(symbol: string): Promise<WatchlistItem> {
  const key = await ensureUser();
  const response = await request<{ item: WatchlistItem }>(
    "/watchlist",
    {
      method: "POST",
      body: JSON.stringify({ symbol }),
    },
    key,
  );
  return response.item;
}

export async function removeFromWatchlist(id: string): Promise<void> {
  const key = await ensureUser();
  await request<null>(`/watchlist/${id}`, { method: "DELETE" }, key);
}

export async function createBrief(): Promise<Brief> {
  const key = await ensureUser();
  return request<Brief>(
    "/briefs",
    {
      method: "POST",
      body: JSON.stringify({ kind: "on_demand" }),
    },
    key,
  );
}

export async function narrateBrief(id: string): Promise<Brief> {
  const key = await ensureUser();
  const response = await request<{ brief: Brief }>(`/api/briefs/${id}/narrate`, {
    method: "POST",
    body: JSON.stringify({ apiKey: key }),
  });
  return response.brief;
}

export async function latestBrief(): Promise<Brief | null> {
  const key = await ensureUser();
  try {
    return await request<Brief>("/briefs/latest", {}, key);
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes("no briefs")) return null;
    throw error;
  }
}

export async function health(): Promise<{ ok: boolean; store: string; counts: Record<string, number> }> {
  return request<{ ok: boolean; store: string; counts: Record<string, number> }>("/health");
}

export { API_URL };
