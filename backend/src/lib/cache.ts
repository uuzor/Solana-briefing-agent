interface Entry {
  value: unknown;
  expiresAt: number;
}

/**
 * Small in-process TTL cache with request coalescing: concurrent misses for the
 * same key share a single upstream call.
 */
export class TtlCache {
  private readonly map = new Map<string, Entry>();
  private readonly inflight = new Map<string, Promise<unknown>>();
  private hits = 0;
  private misses = 0;

  get<T>(key: string): T | undefined {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.map.delete(key);
      return undefined;
    }
    this.hits += 1;
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs: number): void {
    this.map.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  async getOrLoad<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
    const cached = this.get<T>(key);
    if (cached !== undefined) return cached;

    const pending = this.inflight.get(key);
    if (pending) return pending as Promise<T>;

    this.misses += 1;
    const promise = (async () => {
      const value = await loader();
      this.set(key, value, ttlMs);
      return value;
    })();

    this.inflight.set(key, promise);
    try {
      return await promise;
    } finally {
      this.inflight.delete(key);
    }
  }

  stats(): { entries: number; live: number; hits: number; misses: number } {
    const now = Date.now();
    let live = 0;
    for (const entry of this.map.values()) {
      if (entry.expiresAt > now) live += 1;
    }
    return { entries: this.map.size, live, hits: this.hits, misses: this.misses };
  }

  clear(): void {
    this.map.clear();
  }
}
