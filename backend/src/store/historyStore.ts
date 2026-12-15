import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config';
import { markCoveredSeries, mergeSeries, seriesKey } from './historyMerge';
import type {
  HistoryDB,
  HistoryPoint,
  HistorySegment,
  HistorySeries,
  HistoryStoreLike,
} from './historyTypes';

export { missingRanges } from './historyMerge';

const FILE_VERSION = 1;

/**
 * Append-only time-series fallback. Closed history is merged once and reused;
 * only the open tail is refreshed by the service. PostgresHistoryStore is the
 * primary implementation; both share the same series/coverage contract.
 */
export class HistoryStore implements HistoryStoreLike {
  private readonly file: string;
  private db: HistoryDB;

  constructor(dir: string = config.dataDir) {
    fs.mkdirSync(dir, { recursive: true });
    this.file = path.join(dir, 'history.json');
    this.db = this.load();
  }

  private load(): HistoryDB {
    if (!fs.existsSync(this.file)) return { version: FILE_VERSION, series: {} };
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8')) as HistoryDB;
      if (raw.version !== FILE_VERSION || !raw.series || typeof raw.series !== 'object') {
        throw new Error('unsupported history store format');
      }
      return raw;
    } catch {
      const backup = `${this.file}.corrupt-${Date.now()}`;
      try {
        fs.renameSync(this.file, backup);
      } catch {
        // Best effort; an unreadable file is replaced by an empty store.
      }
      return { version: FILE_VERSION, series: {} };
    }
  }

  private save(): void {
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.db), 'utf8');
    fs.renameSync(tmp, this.file);
  }

  getSeries(
    kind: string,
    network: string,
    subject: string,
    interval: string,
  ): HistorySeries | undefined {
    return this.db.series[seriesKey(kind, network, subject, interval)];
  }

  getPoints(
    kind: string,
    network: string,
    subject: string,
    interval: string,
    from: number,
    to: number,
  ): HistoryPoint[] {
    const series = this.getSeries(kind, network, subject, interval);
    if (!series) return [];
    return series.points.filter((point) => point[0] >= from && point[0] <= to);
  }

  markCovered(
    kind: string,
    network: string,
    subject: string,
    interval: string,
    segment: HistorySegment,
    sourceEndpoint?: string,
  ): HistorySeries {
    const key = seriesKey(kind, network, subject, interval);
    const series: HistorySeries = this.db.series[key] ?? {
      kind,
      network,
      subject,
      interval,
      fields: [],
      points: [],
      segments: [],
      updatedAt: new Date().toISOString(),
    };
    const next = markCoveredSeries(series, segment, sourceEndpoint);
    this.db.series[key] = next;
    this.save();
    return next;
  }

  merge(
    kind: string,
    network: string,
    subject: string,
    interval: string,
    fields: string[],
    points: HistoryPoint[],
    sourceEndpoint?: string,
  ): HistorySeries | undefined {
    if (points.length === 0) return this.getSeries(kind, network, subject, interval);

    const key = seriesKey(kind, network, subject, interval);
    const series: HistorySeries = this.db.series[key] ?? {
      kind,
      network,
      subject,
      interval,
      fields,
      points: [],
      segments: [],
      updatedAt: new Date().toISOString(),
    };
    const next = mergeSeries(series, fields, points, sourceEndpoint);
    this.db.series[key] = next;
    this.save();
    return next;
  }

  stats(): { series: number; points: number; bytes: number } {
    let points = 0;
    for (const series of Object.values(this.db.series)) points += series.points.length;
    let bytes = 0;
    try {
      bytes = fs.statSync(this.file).size;
    } catch {
      // The file is created on the first merge.
    }
    return { series: Object.keys(this.db.series).length, points, bytes };
  }

  flush(): void {
    this.save();
  }
}
