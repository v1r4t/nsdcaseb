import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './auth-helpers';
import { keepSupabaseAlive } from './keepalive';

function kv(initial: string | null = null) {
  let value = initial;
  return {
    get: vi.fn(async () => value),
    put: vi.fn(async (_key: string, next: string) => {
      value = next;
    }),
  };
}

function env(store = kv()): Env {
  return {
    SUPABASE_URL: 'https://project.supabase.co/',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
    RATELIMIT_KV: store,
  } as unknown as Env;
}

describe('keepSupabaseAlive', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('pings the events endpoint once and writes the daily guard', async () => {
    const store = kv();
    const fetchMock = vi.fn().mockResolvedValue(new Response('[]', { status: 200 }));
    globalThis.fetch = fetchMock as typeof fetch;

    expect(await keepSupabaseAlive(env(store))).toBe('pinged');
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://project.supabase.co/rest/v1/events?select=id&limit=1',
    );
    expect(store.put).toHaveBeenCalledWith('supabase-keepalive', '1', {
      expirationTtl: 86_400,
    });
  });

  it('skips when the daily guard already exists', async () => {
    const store = kv('1');
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as typeof fetch;

    expect(await keepSupabaseAlive(env(store))).toBe('skipped');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('skips when Supabase is not configured', async () => {
    expect(
      await keepSupabaseAlive({ RATELIMIT_KV: kv() } as unknown as Env),
    ).toBe('skipped');
  });

  it('does not write the guard when Supabase rejects the ping', async () => {
    const store = kv();
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('', { status: 503 })) as typeof fetch;

    expect(await keepSupabaseAlive(env(store))).toBe('failed');
    expect(store.put).not.toHaveBeenCalled();
  });
});
