export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export function stdev(values: number[]): number {
  if (values.length < 2) return 0;
  const avg = mean(values);
  const variance = values.reduce((sum, value) => sum + (value - avg) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index];
}

export function round(value: number, digits = 4): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Deterministic 32-bit hash for reproducible Monte Carlo seeds. */
export function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Mulberry32: small, fast, deterministic PRNG. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface BootstrapCI {
  n: number;
  method: 'bootstrap';
  ciLowPct: number;
  ciHighPct: number;
  level: number;
}

export function bootstrapMeanCI(values: number[], seed: number, level = 0.95, samples = 1200): BootstrapCI {
  if (values.length === 0) {
    return { n: 0, method: 'bootstrap', ciLowPct: 0, ciHighPct: 0, level };
  }
  const random = seededRandom(seed);
  const means: number[] = [];
  for (let i = 0; i < samples; i += 1) {
    let sum = 0;
    for (let j = 0; j < values.length; j += 1) {
      sum += values[Math.floor(random() * values.length)];
    }
    means.push(sum / values.length);
  }
  const alpha = (1 - level) / 2;
  return {
    n: values.length,
    method: 'bootstrap',
    ciLowPct: round(percentile(means, alpha * 100), 4),
    ciHighPct: round(percentile(means, (1 - alpha) * 100), 4),
    level,
  };
}

export function bootstrapDifferenceCI(
  a: number[],
  b: number[],
  seed: number,
  level = 0.95,
  samples = 1200,
): BootstrapCI {
  const n = Math.min(a.length, b.length);
  if (n === 0) return { n: 0, method: 'bootstrap', ciLowPct: 0, ciHighPct: 0, level };
  const random = seededRandom(seed);
  const diffs: number[] = [];
  for (let i = 0; i < samples; i += 1) {
    let sum = 0;
    for (let j = 0; j < n; j += 1) {
      sum += a[Math.floor(random() * n)] - b[Math.floor(random() * n)];
    }
    diffs.push(sum / n);
  }
  const alpha = (1 - level) / 2;
  return {
    n,
    method: 'bootstrap',
    ciLowPct: round(percentile(diffs, alpha * 100), 4),
    ciHighPct: round(percentile(diffs, (1 - alpha) * 100), 4),
    level,
  };
}

export function maxDrawdownPct(equity: number[]): number {
  let peak = equity[0] ?? 0;
  let worst = 0;
  for (const value of equity) {
    if (value > peak) peak = value;
    if (peak > 0) worst = Math.min(worst, ((value - peak) / peak) * 100);
  }
  return Math.abs(worst);
}
