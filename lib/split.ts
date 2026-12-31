export type Money = number; // integer minor units (paise)

export const CURRENCY_SYMBOL = '\u20B9'; // ₹
export const GST_RATE = 0.05; // 5%

/** Format minor units (paise) to INR string with 2 decimals. */
export function formatInr(minorUnits: number): string {
  const rupees = minorUnits / 100;
  return `${CURRENCY_SYMBOL}${rupees.toFixed(2)}`;
}

/** Round a rupee amount to minor units (paise), half-up. */
export function toMinorUnits(rupees: number): number {
  return Math.round(rupees * 100);
}

/** Split an integer total across n people using largest-remainder so the per-person
 *  amounts sum exactly to the total. Returns an array of n minor-unit amounts. */
export function splitTotal(totalMinor: number, people: number): number[] {
  if (people <= 0) return [];
  const base = Math.floor(totalMinor / people);
  const remainder = totalMinor - base * people;
  const out: number[] = Array(people).fill(base);
  for (let i = 0; i < remainder; i += 1) {
    out[i] += 1;
  }
  return out;
}

/** Split an item subtotal among its sharers (largest-remainder), returning
 *  { personId -> minorUnits }. Falls back to a single payer when no sharers. */
export function splitItem(subtotalMinor: number, sharerIds: string[]): Record<string, number> {
  const payers = sharerIds.length > 0 ? sharerIds : ['__payer__'];
  const amounts = splitTotal(subtotalMinor, payers.length);
  const result: Record<string, number> = {};
  payers.forEach((id, i) => {
    result[id] = amounts[i];
  });
  return result;
}

/** Compute GST for a subtotal (minor units), rounded to minor units. */
export function computeGst(subtotalMinor: number): number {
  return Math.round(subtotalMinor * GST_RATE);
}

/** Bill breakdown for a set of items.
 *  items: { id, subtotalMinor, sharerIds[] }
 *  Returns per-person breakdown (personId -> { itemShares, gstShare, total }) plus totals.
 */
export interface BillItem {
  id: string;
  subtotalMinor: number;
  sharerIds: string[];
}

export interface PersonBreakdown {
  personId: string;
  itemShares: number; // minor units
  gstShare: number; // minor units
  total: number; // minor units
}

export interface BillBreakdown {
  subtotalMinor: number;
  gstMinor: number;
  grandTotalMinor: number;
  perPerson: PersonBreakdown[];
}

export function computeBillBreakdown(items: BillItem[]): BillBreakdown {
  const subtotalMinor = items.reduce((acc, it) => acc + it.subtotalMinor, 0);
  const gstMinor = computeGst(subtotalMinor);
  const grandTotalMinor = subtotalMinor + gstMinor;

  // Allocate GST proportionally to each item's subtotal, largest-remainder so
  // per-item GST sums to gstMinor.
  const gstByItem: Record<string, number> = {};
  if (items.length > 0) {
    const bases = items.map((it) => Math.floor((gstMinor * it.subtotalMinor) / subtotalMinor));
    let remaining = gstMinor - bases.reduce((a, b) => a + b, 0);
    // distribute remaining to largest fractional parts first
    const order = items
      .map((it, i) => ({ i, frac: (gstMinor * it.subtotalMinor) / subtotalMinor - bases[i] }))
      .sort((a, b) => b.frac - a.frac);
    items.forEach((it, i) => {
      gstByItem[it.id] = bases[i];
    });
    for (const { i } of order) {
      if (remaining <= 0) break;
      gstByItem[items[i].id] += 1;
      remaining -= 1;
    }
  }

  const personMap: Map<string, PersonBreakdown> = new Map();
  const addPerson = (id: string): PersonBreakdown => {
    let p = personMap.get(id);
    if (!p) {
      p = { personId: id, itemShares: 0, gstShare: 0, total: 0 };
      personMap.set(id, p);
    }
    return p;
  };

  items.forEach((it) => {
    const shares = splitItem(it.subtotalMinor, it.sharerIds);
    const itemGst = gstByItem[it.id] ?? 0;
    // Allocate this item's GST across its sharers proportional to their item share.
    const shareValues = Object.values(shares);
    const itemSubtotal = shareValues.reduce((a, b) => a + b, 0);
    Object.entries(shares).forEach(([personId, shareMinor]) => {
      const p = addPerson(personId);
      p.itemShares += shareMinor;
      p.gstShare +=
        itemSubtotal > 0 ? Math.round((itemGst * shareMinor) / itemSubtotal) : 0;
      p.total = p.itemShares + p.gstShare;
    });
  });

  // Fix rounding drift so per-person totals sum exactly to grandTotalMinor.
  const perPerson = Array.from(personMap.values());
  const sumTotals = perPerson.reduce((a, b) => a + b.total, 0);
  let drift = grandTotalMinor - sumTotals;
  if (drift !== 0 && perPerson.length > 0) {
    const step = drift > 0 ? 1 : -1;
    let i = 0;
    while (drift !== 0) {
      perPerson[i % perPerson.length].total += step;
      drift -= step;
      i += 1;
    }
  }

  perPerson.sort((a, b) => b.total - a.total);
  return {
    subtotalMinor,
    gstMinor,
    grandTotalMinor,
    perPerson,
  };
}
