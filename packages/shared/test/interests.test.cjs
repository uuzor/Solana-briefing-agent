const test = require('node:test');
const assert = require('node:assert/strict');
const {
  BriefSectionTypeSchema,
  UpdateUserInterestProfileRequestSchema,
  UserInterestProfileSchema,
} = require('../dist');

test('defaults an empty interest profile', () => {
  const result = UserInterestProfileSchema.safeParse({});
  assert.equal(result.success, true);
  assert.equal(result.data.preferences.timezone, 'UTC');
  assert.equal(result.data.preferences.maxItems, 8);
  assert.deepEqual(result.data.interests, []);
  assert.deepEqual(result.data.tokens, []);
  assert.deepEqual(result.data.exclusions, []);
});

test('accepts declared tags, specific tokens, and exclusions', () => {
  const result = UserInterestProfileSchema.safeParse({
    preferences: {
      timezone: 'Africa/Nairobi',
      language: 'en',
      briefFrequency: 'daily',
      maxItems: 10,
      riskAppetite: 'aggressive',
    },
    interests: [
      { tagId: 'asset_class:memecoin', weight: 0.9 },
      { tagId: 'ecosystem:solana', weight: 1 },
      { tagId: 'sector:ecommerce', weight: 0.4 },
    ],
    tokens: [
      {
        network: 'solana',
        address: 'So11111111111111111111111111111111111111112',
        symbol: 'SOL',
        weight: 1,
      },
    ],
    exclusions: [{ kind: 'tag', value: 'asset_class:stablecoin' }],
  });
  assert.equal(result.success, true, result.success ? '' : result.error.message);
});

test('rejects an interest weight above one', () => {
  const result = UserInterestProfileSchema.safeParse({
    interests: [{ tagId: 'asset_class:memecoin', weight: 1.5 }],
  });
  assert.equal(result.success, false);
});

test('accepts partial profile updates', () => {
  const result = UpdateUserInterestProfileRequestSchema.safeParse({
    preferences: { maxItems: 6 },
    interests: [{ tagId: 'theme:rwa' }],
  });
  assert.equal(result.success, true);
});

test('accepts the new personalized brief sections', () => {
  for (const section of ['wallet', 'interests', 'discovery']) {
    assert.equal(BriefSectionTypeSchema.safeParse(section).success, true);
  }
});
