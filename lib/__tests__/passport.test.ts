import { describe, expect, it } from 'vitest';
import { filterPassportPlaces, groupPassportPlaces } from '@/lib/passport';

const logs = [
  { venueSlug: 'kora-bistro', venueName: 'Kora Bistro', dishName: 'Paneer Tikka', rating: 5, note: 'great char' },
  { venueSlug: 'kora-bistro', venueName: 'Kora Bistro', dishName: 'Dal Makhani', rating: 4, note: 'rich' },
  { venueSlug: 'other-place', venueName: 'Other Place', dishName: 'Chai', rating: 3, note: 'fine' },
  { venueSlug: '', venueName: 'No Venue', dishName: 'Mystery', rating: 5, note: '' },
];

describe('passport places', () => {
  it('groups by venue, best average first, skipping rows without a venue', () => {
    const places = groupPassportPlaces(logs);
    expect(places.map((p) => p.slug)).toEqual(['kora-bistro', 'other-place']);
    expect(places[0].dishes).toHaveLength(2);
    expect(places[0].avg).toBe(4.5);
    expect(places[1].avg).toBe(3);
  });

  it('filters by chip and query', () => {
    const places = groupPassportPlaces(logs);
    expect(filterPassportPlaces(places, 'top', '').map((p) => p.slug)).toEqual(['kora-bistro']);
    expect(filterPassportPlaces(places, 'revisit', '').map((p) => p.slug)).toEqual(['kora-bistro']);
    expect(filterPassportPlaces(places, 'all', 'rich').map((p) => p.slug)).toEqual(['kora-bistro']);
    expect(filterPassportPlaces(places, 'all', 'other place')).toHaveLength(1);
    expect(filterPassportPlaces(places, 'all', 'zzz')).toEqual([]);
  });
});
