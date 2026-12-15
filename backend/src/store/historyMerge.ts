import { config } from '../config';
import type { HistoryPoint, HistorySegment, HistorySeries } from './historyTypes';

export function seriesKey(kind: string, network: string, subject: string, interval: string): string {
  return `${kind}:${network}:${subject}:${interval}`;
}

export function coalesceSegments(segments: HistorySegment[]): HistorySegment[] {
  if (segments.length === 0) return [];
  const sorted = [...segments].sort((a, b) => a.from - b.from);
  const out: HistorySegment[] = [];
  for (const seg of sorted) {
    const last = out[out.length - 1];
    if (!last || seg.from > last.to + 1) {
      out.push({ ...seg });
    } else if (seg.to > last.to) {
      last.to = seg.to;
    }
  }
  return out;
}

/** Ranges inside [from, to] that are not covered by any stored segment. */
export function missingRanges(
  segments: HistorySegment[],
  from: number,
  to: number,
): HistorySegment[] {
  if (from > to) return [];
  const gaps: HistorySegment[] = [];
  let cursor = from;
  for (const seg of [...segments].sort((a, b) => a.from - b.from)) {
    if (seg.to < cursor) continue;
    if (seg.from > to) break;
    if (seg.from > cursor) gaps.push({ from: cursor, to: Math.min(seg.from - 1, to) });
    cursor = Math.max(cursor, seg.to + 1);
    if (cursor > to) break;
  }
  if (cursor <= to) gaps.push({ from: cursor, to });
  return gaps;
}

export function emptySeries(
  kind: string,
  network: string,
  subject: string,
  interval: string,
  fields: string[] = [],
): HistorySeries {
  return {
    kind,
    network,
    subject,
    interval,
    fields,
    points: [],
    segments: [],
    updatedAt: new Date().toISOString(),
  };
}

export function markCoveredSeries(
  series: HistorySeries,
  segment: HistorySegment,
  sourceEndpoint?: string,
): HistorySeries {
  const next: HistorySeries = {
    ...series,
    segments: coalesceSegments([...series.segments, segment]),
    updatedAt: new Date().toISOString(),
  };
  if (sourceEndpoint) next.sourceEndpoint = sourceEndpoint;
  return next;
}

export function mergeSeries(
  series: HistorySeries,
  fields: string[],
  points: HistoryPoint[],
  sourceEndpoint?: string,
): HistorySeries {
  const next: HistorySeries = {
    ...series,
    fields: series.fields.length === 0 ? fields : series.fields,
    points: [...series.points],
    segments: series.segments.map((seg) => ({ ...seg })),
  };

  const byTs = new Map<number, HistoryPoint>();
  for (const point of next.points) byTs.set(point[0], point);
  for (const point of points) byTs.set(point[0], point);

  let merged = [...byTs.values()].sort((a, b) => a[0] - b[0]);
  if (merged.length > config.historyMaxPointsPerSeries) {
    merged = merged.slice(merged.length - config.historyMaxPointsPerSeries);
    const earliest = merged[0][0];
    next.segments = next.segments
      .map((seg) => ({ from: Math.max(seg.from, earliest), to: seg.to }))
      .filter((seg) => seg.from <= seg.to);
  }
  next.points = merged;

  const fetchedFrom = points.reduce((min, point) => Math.min(min, point[0]), Infinity);
  const fetchedTo = points.reduce((max, point) => Math.max(max, point[0]), -Infinity);
  next.segments = coalesceSegments([...next.segments, { from: fetchedFrom, to: fetchedTo }]);
  if (sourceEndpoint) next.sourceEndpoint = sourceEndpoint;
  next.updatedAt = new Date().toISOString();
  return next;
}
