// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { normalizePhone } from './events';

describe('normalizePhone', () => {
  it('keeps a plain 10-digit mobile', () => {
    expect(normalizePhone('9876543210')).toBe('9876543210');
  });

  it('normalizes an Indian number with spaces and dashes', () => {
    expect(normalizePhone('+91 98765-43210')).toBe('+919876543210');
  });

  it('strips parentheses and spaces', () => {
    expect(normalizePhone('(080) 2345 6789')).toBe('08023456789');
  });

  it('rejects too few digits', () => {
    expect(normalizePhone('12345')).toBeNull();
  });

  it('rejects too many digits', () => {
    expect(normalizePhone('1234567890123456')).toBeNull();
  });

  it('rejects letters', () => {
    expect(normalizePhone('call me maybe')).toBeNull();
  });

  it('rejects empty and undefined', () => {
    expect(normalizePhone('')).toBeNull();
    expect(normalizePhone(undefined)).toBeNull();
  });
});
