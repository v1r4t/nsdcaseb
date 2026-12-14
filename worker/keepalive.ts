import type { Env } from './auth-helpers';

const KEEPALIVE_KEY = 'supabase-keepalive';
const KEEPALIVE_TTL_SECONDS = 24 * 60 * 60;

export type KeepaliveResult = 'skipped' | 'pinged' | 'failed';

/**
 * Supabase free projects pause after a period with no activity. The Worker
 * already runs every 15 minutes, so make one lightweight read a day against the
 * existing project. The KV guard keeps the cron from pinging on every tick.
 */
export async function keepSupabaseAlive(env: Env): Promise<KeepaliveResult> {
  const base = env.SUPABASE_URL?.replace(/\/+$/, '');
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) return 'skipped';

  try {
    if (await env.RATELIMIT_KV.get(KEEPALIVE_KEY)) return 'skipped';

    const response = await fetch(`${base}/rest/v1/events?select=id&limit=1`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      console.error('[keepalive] Supabase ping failed', response.status);
      return 'failed';
    }

    await env.RATELIMIT_KV.put(KEEPALIVE_KEY, '1', {
      expirationTtl: KEEPALIVE_TTL_SECONDS,
    });
    return 'pinged';
  } catch (err) {
    console.error('[keepalive] Supabase ping threw', err);
    return 'failed';
  }
}
