import { cn } from "@/lib/cn";

/**
 * macOS-style segmented control — the global pattern for inline
 * filter/mode tabs (period, type, exam kind).
 *
 * One selected style everywhere: accent-tinted pill on the raised
 * track. Richer pickers (icon + hint options) stay bespoke.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: readonly { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "inline-flex max-w-full overflow-x-auto rounded-xl bg-surface-raised p-1",
        className
      )}
    >
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          onClick={() => onChange(o.key)}
          aria-pressed={value === o.key}
          className={cn(
            "shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors",
            value === o.key
              ? "bg-accent-soft text-accent shadow-sm"
              : "text-ink-tertiary hover:text-ink"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
