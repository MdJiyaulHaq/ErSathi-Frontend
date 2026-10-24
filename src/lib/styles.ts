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

/** Compact CTA pill — shared shape, tone comes from the variants below.
 *  Use for action links/buttons next to copy, e.g. contributor card. */
export const BUTTON =
  "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 " +
  "rounded-xl px-4 text-[14px] font-semibold transition-colors";

/** Primary accent fill — the one action we want the eye on. */
export const BUTTON_PRIMARY =
  BUTTON + " bg-accent text-accent-text hover:bg-accent-hover";

/** Quieter outline — secondary action next to a primary one. */
export const BUTTON_OUTLINE =
  BUTTON + " border border-line bg-background text-ink hover:border-accent/50";
