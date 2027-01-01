export type PassportFilter = 'all' | 'top' | 'revisit';

export interface PassportLogLike {
  venueSlug: string;
  venueName: string;
  dishName: string;
  rating: number | null;
  note: string;
}

export interface PassportPlace {
  slug: string;
  name: string;
  dishes: { name: string; rating: number | null; note: string }[];
  avg: number | null;
}

/** Group a diner's logs into visited places, best average first. */
export function groupPassportPlaces(logs: PassportLogLike[]): PassportPlace[] {
  const map = new Map<string, PassportPlace>();
  for (const log of logs) {
    if (!log.venueSlug) continue;
    const place = map.get(log.venueSlug) ?? {
      slug: log.venueSlug,
      name: log.venueName,
      dishes: [],
      avg: null,
    };
    place.dishes.push({ name: log.dishName, rating: log.rating, note: log.note });
    map.set(log.venueSlug, place);
  }
  return Array.from(map.values())
    .map((place) => {
      const rated = place.dishes.filter((dish) => (dish.rating ?? 0) > 0);
      const avg = rated.length
        ? rated.reduce((sum, dish) => sum + (dish.rating ?? 0), 0) / rated.length
        : null;
      return { ...place, avg };
    })
    .sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0));
}

/** POC passport chips: All Places, 4.5 stars and up, Revisit (4 stars and up). */
export function filterPassportPlaces(
  places: PassportPlace[],
  filter: PassportFilter,
  query: string
): PassportPlace[] {
  const q = query.trim().toLowerCase();
  return places.filter((place) => {
    if (filter === 'top' && (place.avg ?? 0) < 4.5) return false;
    if (filter === 'revisit' && (place.avg ?? 0) < 4) return false;
    if (!q) return true;
    const hay = [place.name, ...place.dishes.map((dish) => `${dish.name} ${dish.note}`)]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}
