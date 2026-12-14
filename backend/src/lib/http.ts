import { HttpError } from './errors';
import { logger } from './logger';

export interface FetchOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  retries?: number;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function fetchJson<T>(url: string, opts: FetchOptions = {}): Promise<T> {
  const { headers = {}, timeoutMs = 15_000, retries = 2 } = opts;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { headers, signal: controller.signal });
      const text = await res.text();

      if (!res.ok) {
        const retriable = res.status === 429 || res.status >= 500;
        if (retriable && attempt < retries) {
          const retryAfter = Number(res.headers.get('retry-after'));
          const waitMs = Number.isFinite(retryAfter)
            ? retryAfter * 1000
            : Math.min(8000, 400 * 2 ** attempt) + Math.random() * 250;
          logger.warn('upstream.retry', { status: res.status, attempt, waitMs: Math.round(waitMs) });
          await sleep(waitMs);
          continue;
        }
        throw new HttpError(res.status, text.slice(0, 500), `Upstream responded ${res.status}`);
      }

      return (text ? JSON.parse(text) : {}) as T;
    } catch (err) {
      lastError = err;
      if (err instanceof HttpError) throw err;
      if (attempt < retries) {
        await sleep(300 * 2 ** attempt);
        continue;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Request failed');
}
