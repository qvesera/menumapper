/** Parses a rupee string ("320", "320.50", "₹1,250") into integer paise. */
export function parseRupeesToMinor(input: string): number | null {
  const cleaned = input.replace(/[₹,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [rupees, paise = ''] = cleaned.split('.');
  const minor = Number(rupees) * 100 + Number((paise + '00').slice(0, 2));
  return Number.isSafeInteger(minor) ? minor : null;
}

/** Formats integer paise for a price input ("32000" -> "320", "32550" -> "325.50"). */
export function minorToRupeeInput(minor: number): string {
  return (minor / 100).toFixed(2).replace(/\.00$/, '');
}
