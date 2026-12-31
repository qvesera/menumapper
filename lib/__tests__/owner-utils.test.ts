import { describe, it, expect } from 'vitest';
import { parseRupeesToMinor, minorToRupeeInput } from '../owner-utils';

describe('parseRupeesToMinor', () => {
  it('parses whole rupees', () => {
    expect(parseRupeesToMinor('320')).toBe(32000);
    expect(parseRupeesToMinor('0')).toBe(0);
  });
  it('parses paise and strips currency noise', () => {
    expect(parseRupeesToMinor('320.50')).toBe(32050);
    expect(parseRupeesToMinor('₹1,250')).toBe(125000);
    expect(parseRupeesToMinor(' 45.5 ')).toBe(4550);
  });
  it('rejects junk', () => {
    expect(parseRupeesToMinor('abc')).toBeNull();
    expect(parseRupeesToMinor('12.345')).toBeNull();
    expect(parseRupeesToMinor('-5')).toBeNull();
    expect(parseRupeesToMinor('')).toBeNull();
  });
});

describe('minorToRupeeInput', () => {
  it('round-trips through the parser', () => {
    expect(minorToRupeeInput(32000)).toBe('320');
    expect(minorToRupeeInput(32550)).toBe('325.50');
    expect(parseRupeesToMinor(minorToRupeeInput(32550))).toBe(32550);
    expect(parseRupeesToMinor(minorToRupeeInput(14000))).toBe(14000);
  });
});
