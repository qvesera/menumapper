import { describe, expect, it } from 'vitest';
import { placeLocation } from '@/lib/place';

describe('placeLocation', () => {
  it('joins area and city once', () => {
    expect(placeLocation('Koregaon Park', 'Pune')).toBe('Koregaon Park, Pune');
  });

  it('does not repeat a city the area already names', () => {
    expect(placeLocation('Pune, Maharashtra', 'Pune')).toBe('Pune, Maharashtra');
    expect(placeLocation('Pune, Maharashtra', 'pune')).toBe('Pune, Maharashtra');
  });

  it('handles missing parts', () => {
    expect(placeLocation('', 'Pune')).toBe('Pune');
    expect(placeLocation('Koregaon Park', '')).toBe('Koregaon Park');
    expect(placeLocation(null, undefined)).toBe('');
  });
});
