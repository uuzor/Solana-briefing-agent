export type HistoryPoint = [ts: number, ...values: number[]];

export interface HistorySegment {
  from: number;
  to: number;
}

export interface HistorySeries {
  kind: string;
  network: string;
  subject: string;
  interval: string;
  fields: string[];
  points: HistoryPoint[];
  segments: HistorySegment[];
  sourceEndpoint?: string;
  updatedAt: string;
}

export interface HistoryDB {
  version: 1;
  series: Record<string, HistorySeries>;
}

export interface HistoryStats {
  series: number;
  points: number;
  bytes: number;
}

export interface HistoryStoreLike {
  getSeries(
    kind: string,
    network: string,
    subject: string,
    interval: string,
  ): HistorySeries | undefined | Promise<HistorySeries | undefined>;
  getPoints(
    kind: string,
    network: string,
    subject: string,
    interval: string,
    from: number,
    to: number,
  ): HistoryPoint[] | Promise<HistoryPoint[]>;
  markCovered(
    kind: string,
    network: string,
    subject: string,
    interval: string,
    segment: HistorySegment,
    sourceEndpoint?: string,
  ): HistorySeries | Promise<HistorySeries>;
  merge(
    kind: string,
    network: string,
    subject: string,
    interval: string,
    fields: string[],
    points: HistoryPoint[],
    sourceEndpoint?: string,
  ): HistorySeries | undefined | Promise<HistorySeries | undefined>;
  stats(): HistoryStats | Promise<HistoryStats>;
}
