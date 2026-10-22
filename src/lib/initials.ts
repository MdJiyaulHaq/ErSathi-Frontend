/**
 * Two-character display initials: first letter of the first word +
 * first letter of the last word ("Shankar Kharel" -> "SK").
 * Single-word names fall back to their first two characters ("md" -> "MD").
 */
export function initialsOf(
  first?: string | null,
  last?: string | null
): string {
  const words = [first, last]
    .map((w) => w?.trim())
    .filter(Boolean)
    .join(" ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[words.length - 1][0]).toUpperCase();
  }
  return (words[0]?.slice(0, 2) || "?").toUpperCase();
}
