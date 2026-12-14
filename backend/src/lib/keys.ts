import crypto from 'node:crypto';

export function generateApiKey(): string {
  return `sk_${crypto.randomBytes(24).toString('base64url')}`;
}

/** API keys are high-entropy random strings, so a fast hash is sufficient. */
export function hashApiKey(apiKey: string): string {
  return crypto.createHash('sha256').update(apiKey).digest('hex');
}
