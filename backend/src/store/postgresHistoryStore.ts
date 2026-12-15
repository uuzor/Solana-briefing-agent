import type { Pool, PoolClient } from 'pg';
import { emptySeries, markCoveredSeries, mergeSeries, seriesKey } from './historyMerge';
import type {
  HistoryPoint,
  HistorySegment,
  HistorySeries,
  HistoryStats,
  HistoryStoreLike,
} from './historyTypes';

function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : new Date(String(value)).toISOString();
}

function json<T>(value: unknown, fallback: T): T {
  if (value == null) return fallback;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return value as T;
}

function mapHistoryRow(row: any): HistorySeries {
  return {
    kind: row.kind,
    network: row.network,
    subject: row.subject,
    interval: row.interval,
    fields: json<string[]>(row.fields, []),
    points: json<HistoryPoint[]>(row.points, []),
    segments: json<HistorySegment[]>(row.segments, []),
    sourceEndpoint: row.source_endpoint ?? undefined,
    updatedAt: iso(row.updated_at),
  };
}

export class PostgresHistoryStore implements HistoryStoreLike {
  constructor(private readonly pool: Pool) {}

  async getSeries(
    kind: string,
    network: string,
    subject: string,
    interval: string,
  ): Promise<HistorySeries | undefined> {
    const res = await this.pool.query('SELECT * FROM history_series WHERE key = $1', [
      seriesKey(kind, network, subject, interval),
    ]);
    return res.rows[0] ? mapHistoryRow(res.rows[0]) : undefined;
  }

  async getPoints(
    kind: string,
    network: string,
    subject: string,
    interval: string,
    from: number,
    to: number,
  ): Promise<HistoryPoint[]> {
    const series = await this.getSeries(kind, network, subject, interval);
    if (!series) return [];
    return series.points.filter((point) => point[0] >= from && point[0] <= to);
  }

  async merge(
    kind: string,
    network: string,
    subject: string,
    interval: string,
    fields: string[],
    points: HistoryPoint[],
    sourceEndpoint?: string,
  ): Promise<HistorySeries | undefined> {
    if (points.length === 0) return this.getSeries(kind, network, subject, interval);
    return this.withSeriesLock(kind, network, subject, interval, fields, (series) =>
      mergeSeries(series, fields, points, sourceEndpoint),
    );
  }

  async markCovered(
    kind: string,
    network: string,
    subject: string,
    interval: string,
    segment: HistorySegment,
    sourceEndpoint?: string,
  ): Promise<HistorySeries> {
    return this.withSeriesLock(kind, network, subject, interval, [], (series) =>
      markCoveredSeries(series, segment, sourceEndpoint),
    );
  }

  async stats(): Promise<HistoryStats> {
    const res = await this.pool.query(
      `SELECT count(*)::int AS series,
              COALESCE(sum(jsonb_array_length(points)), 0)::int AS points,
              pg_total_relation_size('history_series')::bigint AS bytes
       FROM history_series`,
    );
    const row = res.rows[0];
    return {
      series: Number(row.series),
      points: Number(row.points),
      bytes: Number(row.bytes),
    };
  }

  private async withSeriesLock(
    kind: string,
    network: string,
    subject: string,
    interval: string,
    fields: string[],
    update: (series: HistorySeries) => HistorySeries,
  ): Promise<HistorySeries> {
    const key = seriesKey(kind, network, subject, interval);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', [key]);
      const existing = await client.query('SELECT * FROM history_series WHERE key = $1', [key]);
      const series = existing.rows[0]
        ? mapHistoryRow(existing.rows[0])
        : emptySeries(kind, network, subject, interval, fields);
      const next = update(series);
      await this.upsert(client, next);
      await client.query('COMMIT');
      return next;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  private async upsert(client: Pool | PoolClient, series: HistorySeries): Promise<void> {
    await client.query(
      `INSERT INTO history_series
         (key, kind, network, subject, interval, fields, points, segments, source_endpoint, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9, $10)
       ON CONFLICT (key) DO UPDATE SET
         fields = EXCLUDED.fields, points = EXCLUDED.points, segments = EXCLUDED.segments,
         source_endpoint = EXCLUDED.source_endpoint, updated_at = EXCLUDED.updated_at`,
      [
        seriesKey(series.kind, series.network, series.subject, series.interval),
        series.kind,
        series.network,
        series.subject,
        series.interval,
        JSON.stringify(series.fields),
        JSON.stringify(series.points),
        JSON.stringify(series.segments),
        series.sourceEndpoint ?? null,
        series.updatedAt,
      ],
    );
  }
}
