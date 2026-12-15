import type { AiRun, Brief, BriefNarrative, UserInterestProfile } from '@tail-brief/shared';

export interface BriefListOptions {
  limit?: number;
  status?: string;
  kind?: string;
}

export interface BriefNarrativeInput {
  narrative: BriefNarrative;
  model?: string;
  promptVersion?: string;
}

/**
 * Brief and personalization persistence. Kept separate from `Store` because the
 * brief domain is JSON-shaped (canonical payload) rather than entity-shaped.
 */
export interface BriefStore {
  getInterestProfile(userId: string): Promise<UserInterestProfile>;
  saveBrief(brief: Brief): Promise<void>;
  getBrief(userId: string, id: string): Promise<Brief | undefined>;
  getLatestBrief(userId: string): Promise<Brief | undefined>;
  listBriefs(userId: string, opts?: BriefListOptions): Promise<Brief[]>;
  updateBriefNarrative(
    userId: string,
    id: string,
    input: BriefNarrativeInput,
  ): Promise<Brief | undefined>;
  saveAiRun(run: AiRun): Promise<void>;
}
