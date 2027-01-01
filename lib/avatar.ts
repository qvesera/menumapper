const TONES = ['bg-accent', 'bg-[#2E7D6F]', 'bg-[#B78428]'] as const;

/** Stable avatar colour for a member id or handle. Hash, never random. */
export function avatarTone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return TONES[hash % TONES.length];
}

/** Avatar text: "Aarav Sharma" -> "AS", single word -> first letter, empty -> "?". */
export function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return parts
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');
}
