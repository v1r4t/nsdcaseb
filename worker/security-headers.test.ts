// @vitest-environment node
/**
 * The CSP builder is the single place that decides who may frame a document.
 * Ordinary pages must never be framed; only the static admin console, which
 * the desktop shell embeds in an iframe, opts into same-origin framing. These
 * assertions lock both variants so the broader policy cannot come back.
 */
import { describe, expect, it } from 'vitest';
import type { Env } from './auth-helpers';
import { applySecurityHeaders, contentSecurityPolicy } from './security-headers';

/** No Supabase URL: img-src stays at its self/data/blob baseline. */
const env = {} as Env;

const BASE = [
  "default-src 'self'",
  "script-src 'self' https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
];

const ORDINARY_POLICY = [
  ...BASE,
  "frame-ancestors 'none'",
  "frame-src 'self' https://www.youtube-nocookie.com",
].join('; ');

const ADMIN_POLICY = [...BASE, "frame-ancestors 'self'"].join('; ');

describe('contentSecurityPolicy', () => {
  it('forbids framing on ordinary pages and keeps archive video embeds', () => {
    expect(contentSecurityPolicy(env)).toBe(ORDINARY_POLICY);
    expect(contentSecurityPolicy(env)).toContain("frame-ancestors 'none'");
    expect(contentSecurityPolicy(env)).toContain(
      "frame-src 'self' https://www.youtube-nocookie.com",
    );
  });

  it('allows same-origin framing only for the admin document', () => {
    const policy = contentSecurityPolicy(env, { allowSameOriginFraming: true });
    expect(policy).toBe(ADMIN_POLICY);
    expect(policy).toContain("frame-ancestors 'self'");
    expect(policy).not.toContain('youtube-nocookie.com');
  });

  it('applies the admin variant through the response helper', () => {
    const html = new Response('<!doctype html>', {
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });
    const res = applySecurityHeaders(html, env, { allowSameOriginFraming: true });
    expect(res.headers.get('content-security-policy')).toBe(ADMIN_POLICY);
  });

  it('leaves non-HTML responses untouched', () => {
    const asset = new Response('body', { headers: { 'content-type': 'image/png' } });
    expect(applySecurityHeaders(asset, env)).toBe(asset);
  });
});
