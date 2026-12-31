import { describe, it, expect } from 'vitest';
import { sanitizeNextPath } from '../next-path';

describe('sanitizeNextPath', () => {
  it('keeps relative paths', () => {
    expect(sanitizeNextPath('/venue/kora-bistro')).toBe('/venue/kora-bistro');
    expect(sanitizeNextPath('/table/ABCDEF?x=1')).toBe('/table/ABCDEF?x=1');
  });

  it('falls back on empty input', () => {
    expect(sanitizeNextPath(null)).toBe('/venues');
    expect(sanitizeNextPath('')).toBe('/venues');
    expect(sanitizeNextPath('   ')).toBe('/venues');
  });

  it('rejects protocol-relative and backslash tricks', () => {
    expect(sanitizeNextPath('//evil.com/x')).toBe('/venues');
    expect(sanitizeNextPath('/\\evil.com')).toBe('/venues');
  });

  it('reduces absolute URLs to their path (never off-site)', () => {
    expect(sanitizeNextPath('https://menumapper.netlify.app/table/ABCDEF')).toBe('/table/ABCDEF');
    expect(sanitizeNextPath('https://evil.com/phish')).toBe('/phish');
  });

  it('rejects non-http schemes', () => {
    expect(sanitizeNextPath('javascript:alert(1)')).toBe('/venues');
    expect(sanitizeNextPath('data:text/html,hi')).toBe('/venues');
  });
});
