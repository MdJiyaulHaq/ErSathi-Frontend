/**
 * Shared class strings for patterns that are styling-only — composing
 * these with cn() keeps semantic elements (section/button/li) and
 * per-site layout classes without a wrapper component.
 *
 * Structural patterns (Select, SegmentedControl, Loading, EmptyState)
 * stay components; pure surfaces stay classes.
 */

/** Form inputs — settings/inputs, register, login all share this. */
export const INPUT =
  "h-11 w-full rounded-xl border border-line bg-background px-3 " +
  "text-[15px] text-ink outline-none transition-colors " +
  "focus:border-accent placeholder:text-ink-tertiary";

/** Card surface — bordered tone (border + surface). */
export const CARD =
  "rounded-2xl border border-line bg-surface shadow-card";

/** Card surface — raised tone (no border, surface-raised fill). */
export const CARD_RAISED = "rounded-2xl bg-surface-raised shadow-card";
