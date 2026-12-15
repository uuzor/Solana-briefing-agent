import { z } from 'zod';

export const INTEREST_KINDS = [
  'asset_class',
  'ecosystem',
  'sector',
  'theme',
  'rwa_underlying',
  'rwa_issuer',
  'token',
] as const;
export const InterestKindSchema = z.enum(INTEREST_KINDS);
export type InterestKind = z.infer<typeof InterestKindSchema>;

export const INTEREST_SOURCES = [
  'declared',
  'inferred_wallet',
  'inferred_behavior',
  'default',
] as const;
export const InterestSourceSchema = z.enum(INTEREST_SOURCES);
export type InterestSource = z.infer<typeof InterestSourceSchema>;

export const InterestTagSchema = z.object({
  id: z.string().min(1).max(80),
  kind: InterestKindSchema,
  label: z.string().min(1).max(80),
  parentId: z.string().max(80).nullable().optional(),
  metadata: z.record(z.unknown()).optional(),
});
export type InterestTag = z.infer<typeof InterestTagSchema>;

export const UserInterestSchema = z.object({
  tagId: z.string().min(1).max(80),
  weight: z.number().min(0).max(1).default(1),
  source: InterestSourceSchema.default('declared'),
  tag: InterestTagSchema.optional(),
});
export type UserInterest = z.infer<typeof UserInterestSchema>;

export const UserTokenInterestSchema = z.object({
  network: z.string().min(1).max(32).default('solana'),
  address: z.string().min(1).max(128),
  coinId: z.string().max(120).optional(),
  symbol: z.string().max(32).optional(),
  name: z.string().max(120).optional(),
  weight: z.number().min(0).max(1).default(1),
  source: InterestSourceSchema.default('declared'),
});
export type UserTokenInterest = z.infer<typeof UserTokenInterestSchema>;

export const USER_EXCLUSION_KINDS = ['tag', 'token', 'topic'] as const;
export const UserExclusionKindSchema = z.enum(USER_EXCLUSION_KINDS);
export type UserExclusionKind = z.infer<typeof UserExclusionKindSchema>;

export const UserExclusionSchema = z.object({
  kind: UserExclusionKindSchema,
  value: z.string().min(1).max(120),
});
export type UserExclusion = z.infer<typeof UserExclusionSchema>;

export const USER_PREFERENCES_DEFAULTS = {
  timezone: 'UTC',
  language: 'en',
  briefFrequency: 'daily',
  maxItems: 8,
  riskAppetite: 'balanced',
} as const;

export const UserPreferencesSchema = z.object({
  timezone: z.string().min(1).max(64).default(USER_PREFERENCES_DEFAULTS.timezone),
  language: z.string().min(2).max(16).default(USER_PREFERENCES_DEFAULTS.language),
  briefFrequency: z
    .enum(['daily', 'weekly', 'off'])
    .default(USER_PREFERENCES_DEFAULTS.briefFrequency),
  maxItems: z.number().int().min(3).max(20).default(USER_PREFERENCES_DEFAULTS.maxItems),
  riskAppetite: z
    .enum(['conservative', 'balanced', 'aggressive'])
    .default(USER_PREFERENCES_DEFAULTS.riskAppetite),
});
export type UserPreferences = z.infer<typeof UserPreferencesSchema>;

export const UserInterestProfileSchema = z.object({
  preferences: UserPreferencesSchema.default(USER_PREFERENCES_DEFAULTS),
  interests: z.array(UserInterestSchema).default([]),
  tokens: z.array(UserTokenInterestSchema).default([]),
  exclusions: z.array(UserExclusionSchema).default([]),
});
export type UserInterestProfile = z.infer<typeof UserInterestProfileSchema>;

export const UpdateUserInterestProfileRequestSchema = z.object({
  preferences: UserPreferencesSchema.partial().optional(),
  interests: z.array(UserInterestSchema).optional(),
  tokens: z.array(UserTokenInterestSchema).optional(),
  exclusions: z.array(UserExclusionSchema).optional(),
});
export type UpdateUserInterestProfileRequest = z.infer<
  typeof UpdateUserInterestProfileRequestSchema
>;

export const InterestTaxonomyResponseSchema = z.object({
  tags: z.array(InterestTagSchema),
});
export type InterestTaxonomyResponse = z.infer<typeof InterestTaxonomyResponseSchema>;

export const BriefPersonalizationSchema = z.object({
  tagIds: z.array(z.string().max(80)).default([]),
  tokenAddresses: z.array(z.string().max(128)).default([]),
  exclusions: z.array(z.string().max(120)).default([]),
  source: z.enum(['declared', 'inferred', 'mixed', 'default']).default('declared'),
});
export type BriefPersonalization = z.infer<typeof BriefPersonalizationSchema>;
