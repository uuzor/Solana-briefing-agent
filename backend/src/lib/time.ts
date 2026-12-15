import { AppError } from './errors';

/** Accepts ISO 8601 or epoch seconds/milliseconds; returns epoch seconds. */
export function parseEpochSeconds(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === '') return fallback;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) {
    const n = Number(trimmed);
    if (!Number.isFinite(n)) {
      throw new AppError(400, 'Invalid timestamp', 'invalid_timestamp');
    }
    return n > 100_000_000_000 ? Math.floor(n / 1000) : Math.floor(n);
  }
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) {
    throw new AppError(400, 'Invalid timestamp; use ISO 8601 or epoch seconds', 'invalid_timestamp');
  }
  return Math.floor(ms / 1000);
}
