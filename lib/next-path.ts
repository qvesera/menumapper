/**
 * Normalises a "next" redirect target to a same-origin path.
 * Accepts relative paths ("/venue/kora-bistro") and absolute URLs on any host
 * (we keep only pathname + search, so an attacker can't bounce users off-site).
 */
export function sanitizeNextPath(raw: string | null | undefined, fallback = '/venues'): string {
  if (!raw) return fallback;
  const value = raw.trim();
  if (!value) return fallback;

  if (value.startsWith('/')) {
    // protocol-relative ("//evil.com") and backslash tricks are rejected
    if (value.startsWith('//') || value.startsWith('/\\')) return fallback;
    return value;
  }

  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return fallback;
    return `${url.pathname}${url.search}`;
  } catch {
    return fallback;
  }
}
