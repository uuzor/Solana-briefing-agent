import fs from 'node:fs';
import jwt from 'jsonwebtoken';
import { logger, maskToken } from '../lib/logger';

export interface PushMessage {
  token: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface PushResult {
  ok: boolean;
  dryRun: boolean;
  id?: string;
  error?: string;
}

export interface FcmClient {
  send(message: PushMessage): Promise<PushResult>;
}

/** Used when no service account is configured: logs instead of sending. */
class DryRunClient implements FcmClient {
  async send(message: PushMessage): Promise<PushResult> {
    logger.info('push.dryRun', {
      token: maskToken(message.token),
      title: message.title,
      body: message.body,
    });
    return { ok: true, dryRun: true };
  }
}

interface ServiceAccount {
  project_id?: string;
  client_email: string;
  private_key: string;
}

/**
 * Minimal FCM HTTP v1 sender. Signs a service-account JWT with jsonwebtoken and
 * exchanges it for an access token, so we do not need firebase-admin.
 */
class FcmV1Client implements FcmClient {
  private cached?: { value: string; expiresAt: number };

  constructor(
    private readonly serviceAccount: ServiceAccount,
    private readonly projectId: string,
  ) {}

  private async accessToken(): Promise<string> {
    if (this.cached && Date.now() < this.cached.expiresAt - 60_000) {
      return this.cached.value;
    }
    const now = Math.floor(Date.now() / 1000);
    const assertion = jwt.sign(
      {
        iss: this.serviceAccount.client_email,
        scope: 'https://www.googleapis.com/auth/firebase.messaging',
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600,
      },
      this.serviceAccount.private_key,
      { algorithm: 'RS256' },
    );

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`FCM token exchange failed ${res.status}: ${text.slice(0, 200)}`);
    }
    const json = (await res.json()) as { access_token: string; expires_in: number };
    this.cached = { value: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
    return json.access_token;
  }

  async send(message: PushMessage): Promise<PushResult> {
    try {
      const accessToken = await this.accessToken();
      const res = await fetch(
        `https://fcm.googleapis.com/v1/projects/${this.projectId}/messages:send`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${accessToken}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            message: {
              token: message.token,
              notification: { title: message.title, body: message.body },
              data: message.data ?? {},
              android: { priority: 'high' },
            },
          }),
        },
      );
      if (!res.ok) {
        const text = await res.text();
        return { ok: false, dryRun: false, error: `FCM ${res.status}: ${text.slice(0, 200)}` };
      }
      const json = (await res.json()) as { name?: string };
      return { ok: true, dryRun: false, id: json.name };
    } catch (err) {
      return { ok: false, dryRun: false, error: err instanceof Error ? err.message : String(err) };
    }
  }
}

export function createFcmClient(
  serviceAccountJson: string,
  projectId: string,
): { client: FcmClient; mode: 'enabled' | 'dry-run' } {
  if (!serviceAccountJson) {
    logger.info('push.disabled', { reason: 'FCM_SERVICE_ACCOUNT_JSON not set' });
    return { client: new DryRunClient(), mode: 'dry-run' };
  }
  try {
    const raw = serviceAccountJson.trim().startsWith('{')
      ? serviceAccountJson
      : fs.readFileSync(serviceAccountJson, 'utf8');
    const serviceAccount = JSON.parse(raw) as ServiceAccount;
    const pid = projectId || serviceAccount.project_id;
    if (!pid) throw new Error('missing project_id');
    if (!serviceAccount.client_email || !serviceAccount.private_key) {
      throw new Error('service account is missing client_email/private_key');
    }
    logger.info('push.enabled', { projectId: pid });
    return { client: new FcmV1Client(serviceAccount, pid), mode: 'enabled' };
  } catch (err) {
    logger.warn('push.init_failed', {
      error: err instanceof Error ? err.message : String(err),
    });
    return { client: new DryRunClient(), mode: 'dry-run' };
  }
}
