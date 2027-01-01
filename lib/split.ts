export type Money = number; // integer minor units (paise)

export const CURRENCY_SYMBOL = '\u20B9'; // ₹
export const GST_RATE = 0.05; // legacy default tax rate (5%)

/** Format minor units (paise) to INR string with 2 decimals. */
export function formatInr(minorUnits: number): string {
  const rupees = minorUnits / 100;
  return `${CURRENCY_SYMBOL}${rupees.toFixed(2)}`;
}

/** Menu prices drop the ".00" tail so a list reads like the printed card. */
export function formatMenuPrice(minorUnits: number): string {
  const rupees = minorUnits / 100;
  return Number.isInteger(rupees)
    ? `${CURRENCY_SYMBOL}${rupees}`
    : `${CURRENCY_SYMBOL}${rupees.toFixed(2)}`;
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
 *  rates: venue tax + service charge percentages (tax defaults to 5%).
 *  Per-person totals always reconcile to the grand total.
 */
export interface BillItem {
  id: string;
  subtotalMinor: number;
  sharerIds: string[];
}

export interface BillRates {
  taxRatePercent?: number;
  serviceChargeRatePercent?: number;
}

export interface PersonBreakdown {
  personId: string;
  itemsMinor: number;
  feesMinor: number;
  totalMinor: number;
}

export interface BillBreakdown {
  subtotalMinor: number;
  taxMinor: number;
  serviceMinor: number;
  feesMinor: number;
  grandTotalMinor: number;
  perPerson: PersonBreakdown[];
}

export function computeBillBreakdown(
  items: BillItem[],
  rates: BillRates = {}
): BillBreakdown {
  const taxRate = rates.taxRatePercent ?? 5;
  const serviceRate = rates.serviceChargeRatePercent ?? 0;

  const subtotalMinor = items.reduce((acc, it) => acc + it.subtotalMinor, 0);
  const taxMinor = Math.round((subtotalMinor * taxRate) / 100);
  const serviceMinor = Math.round((subtotalMinor * serviceRate) / 100);
  const feesMinor = taxMinor + serviceMinor;
  const grandTotalMinor = subtotalMinor + feesMinor;

  const map = new Map<string, PersonBreakdown>();
  const addPerson = (id: string): PersonBreakdown => {
    let p = map.get(id);
    if (!p) {
      p = { personId: id, itemsMinor: 0, feesMinor: 0, totalMinor: 0 };
      map.set(id, p);
    }
    return p;
  };

  let allocatedItems = 0;
  items.forEach((it) => {
    const shares = splitItem(it.subtotalMinor, it.sharerIds);
    Object.entries(shares).forEach(([personId, shareMinor]) => {
      addPerson(personId).itemsMinor += shareMinor;
      allocatedItems += shareMinor;
    });
  });

  // Fees (tax + service) follow each member's item share, largest-remainder.
  const people = Array.from(map.values());
  if (feesMinor > 0 && allocatedItems > 0) {
    let assigned = 0;
    const parts = people.map((p, index) => {
      const exact = (feesMinor * p.itemsMinor) / allocatedItems;
      const base = Math.floor(exact);
      assigned += base;
      return { index, base, frac: exact - base };
    });
    parts.forEach(({ index, base }) => {
      people[index].feesMinor = base;
    });
    let remaining = feesMinor - assigned;
    const order = [...parts].sort((a, b) => b.frac - a.frac || a.index - b.index);
    for (const { index } of order) {
      if (remaining <= 0) break;
      people[index].feesMinor += 1;
      remaining -= 1;
    }
  }

  people.forEach((p) => {
    p.totalMinor = p.itemsMinor + p.feesMinor;
  });

  // Fix rounding drift so per-person totals sum exactly to grandTotalMinor.
  const sumTotals = people.reduce((a, b) => a + b.totalMinor, 0);
  let drift = grandTotalMinor - sumTotals;
  let i = 0;
  while (drift !== 0 && people.length > 0) {
    const step = drift > 0 ? 1 : -1;
    people[i % people.length].totalMinor += step;
    drift -= step;
    i += 1;
  }

  people.sort((a, b) => b.totalMinor - a.totalMinor);
  return { subtotalMinor, taxMinor, serviceMinor, feesMinor, grandTotalMinor, perPerson: people };
}


export interface SplitPreviewPerson {
  personId: string;
  itemsMinor: number;
  feesMinor: number;
  totalMinor: number;
}

export interface PerItemPreviewInput {
  id: string;
  subtotalMinor: number;
  payerId: string;
}

/** POC split mode 1: entire bill (items + fees) split equally, largest remainder. */
export function previewEqualSplit(
  memberIds: string[],
  subtotalMinor: number,
  feesMinor: number
): SplitPreviewPerson[] {
  if (memberIds.length === 0) return [];
  const itemShares = splitTotal(subtotalMinor, memberIds.length);
  const feeShares = splitTotal(feesMinor, memberIds.length);
  const totalShares = splitTotal(subtotalMinor + feesMinor, memberIds.length);
  return memberIds.map((personId, index) => ({
    personId,
    itemsMinor: itemShares[index],
    feesMinor: feeShares[index],
    totalMinor: totalShares[index],
  }));
}

/** POC split mode 2: each person pays for what they ordered, fees split equally. */
export function previewPerItemSplit(
  memberIds: string[],
  items: PerItemPreviewInput[],
  feesMinor: number
): SplitPreviewPerson[] {
  if (memberIds.length === 0) return [];
  const own = new Map<string, number>(memberIds.map((id) => [id, 0]));
  for (const item of items) {
    const payer = own.has(item.payerId) ? item.payerId : memberIds[0];
    own.set(payer, (own.get(payer) ?? 0) + item.subtotalMinor);
  }
  const feeShares = splitTotal(feesMinor, memberIds.length);
  return memberIds.map((personId, index) => {
    const itemsMinor = own.get(personId) ?? 0;
    const fee = feeShares[index];
    return { personId, itemsMinor, feesMinor: fee, totalMinor: itemsMinor + fee };
  });
}
