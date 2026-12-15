import type {
  BriefItem,
  BriefSection,
  BriefSectionType,
  Citation,
  Metric,
} from '@tail-brief/shared';

export type CitationParam = string | number | boolean | null;

export const SECTION_TITLES: Record<BriefSectionType, string> = {
  wallet: 'Your wallet',
  movers: 'Movers',
  interests: 'Your interests',
  rwa: 'RWA',
  safety: 'Safety',
  news: 'News',
  macro: 'Market context',
  discovery: 'Discovery',
};

const SECTION_ORDER: BriefSectionType[] = [
  'wallet',
  'movers',
  'interests',
  'rwa',
  'safety',
  'news',
  'macro',
  'discovery',
];

/**
 * Small builder that keeps metric/citation ids stable and prevents orphaned
 * references. The Brief schema validates the final object, but keeping the
 * registry here makes the collector easier to reason about.
 */
export class BriefDraft {
  private citationSeq = 0;
  private metricSeq = 0;
  private itemSeq = 0;
  private readonly citations: Citation[] = [];
  private readonly metrics: Metric[] = [];
  private readonly sections = new Map<BriefSectionType, BriefItem[]>();
  private readonly used = new Set<string>();
  private readonly citationKeys = new Map<string, string>();

  addCitation(input: {
    endpoint: string;
    params?: Record<string, CitationParam>;
    fetchedAt: string;
    sourceUrl?: string;
    responseHash?: string;
  }): string {
    const params = input.params ?? {};
    const key = `${input.endpoint}|${JSON.stringify(params)}|${input.fetchedAt}`;
    const existing = this.citationKeys.get(key);
    if (existing) return existing;

    const id = `c${++this.citationSeq}`;
    this.citations.push({
      id,
      endpoint: input.endpoint,
      params,
      fetchedAt: input.fetchedAt,
      sourceUrl: input.sourceUrl,
      responseHash: input.responseHash,
    });
    this.citationKeys.set(key, id);
    return id;
  }

  addMetric(input: Omit<Metric, 'id'>): string {
    const id = `m${++this.metricSeq}`;
    this.metrics.push({ id, ...input });
    return id;
  }

  has(key: string): boolean {
    return this.used.has(key);
  }

  addItem(
    section: BriefSectionType,
    input: Omit<BriefItem, 'id'>,
    opts: { dedupeKey?: string } = {},
  ): string | undefined {
    if (opts.dedupeKey) {
      if (this.used.has(opts.dedupeKey)) return undefined;
      this.used.add(opts.dedupeKey);
    }
    if (input.metricIds.length === 0 || input.citationIds.length === 0) return undefined;

    const id = `i${++this.itemSeq}`;
    const item: BriefItem = { id, ...input };
    const list = this.sections.get(section) ?? [];
    list.push(item);
    this.sections.set(section, list);
    return id;
  }

  buildSections(): BriefSection[] {
    return SECTION_ORDER.filter((type) => (this.sections.get(type)?.length ?? 0) > 0).map(
      (type) => ({
        type,
        title: SECTION_TITLES[type],
        items: this.sections.get(type) ?? [],
      }),
    );
  }

  getMetrics(): Metric[] {
    return this.metrics;
  }

  getCitations(): Citation[] {
    return this.citations;
  }
}
