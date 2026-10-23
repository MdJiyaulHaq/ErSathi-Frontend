"use client";

import { ReactNode, useEffect, useRef, useState } from "react";
import { ChevronDown, Search } from "lucide-react";

import { cn } from "@/lib/cn";

/** The single dropdown for the whole app — native <select> can't cap
 *  visible rows, style its popover, or host a search field, so every
 *  picker (country codes, programs, future filters) goes through here.
 *
 *  Search appears automatically once the list is long enough to need
 *  it ("auto" = more than SEARCH_THRESHOLD options), or force it with
 *  searchable={true|false}. */

export interface SelectOption<T> {
  value: T;
  label: ReactNode;
  /** Extra text matched by the in-menu search (e.g. name + dial code). */
  searchText?: string;
}

const SEARCH_THRESHOLD = 8;

export function Select<T>({
  options,
  value,
  onChange,
  placeholder = "Select…",
  searchable = "auto",
  searchPlaceholder = "Search…",
  ariaLabel,
  disabled,
  className,
  menuClassName,
  containerClassName,
}: {
  options: readonly SelectOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  placeholder?: string;
  searchable?: boolean | "auto";
  searchPlaceholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  /** Trigger classes — sizing/typography overrides the form defaults. */
  className?: string;
  /** Popover classes — e.g. a fixed width narrower than the trigger. */
  menuClassName?: string;
  /** Outer wrapper classes — e.g. shrink-0 inside a flex row. */
  containerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const withSearch =
    searchable === true ||
    (searchable === "auto" && options.length > SEARCH_THRESHOLD);

  const haystack = (o: SelectOption<T>) =>
    (o.searchText ?? (typeof o.label === "string" ? o.label : ""))
      .toLowerCase();
  const q = query.trim().toLowerCase();
  const filtered = q
    ? options.filter((o) => haystack(o).includes(q))
    : options;

  const selected = options.find((o) => o.value === value) ?? null;

  /** Single close/open path — resets search + highlight on every
   *  transition so the menu always opens fresh. */
  function setMenuOpen(next: boolean) {
    setOpen(next);
    setQuery("");
    setHighlight(0);
  }

  // Outside pointer closes; Escape closes + returns focus implicitly.
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  // Keep the keyboard-highlighted option in view.
  useEffect(() => {
    listRef.current
      ?.querySelector('[data-highlighted="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [highlight]);

  function pick(v: T) {
    onChange(v);
    setMenuOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setMenuOpen(true);
      }
      return;
    }
    if (e.key === "Escape") {
      setMenuOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const opt = filtered[highlight];
      if (opt) pick(opt.value);
    }
  }

  return (
    <div
      ref={ref}
      className={cn("relative", containerClassName)}
      onKeyDown={onKeyDown}
    >
      <button
        type="button"
        onClick={() => setMenuOpen(!open)}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        className={cn(
          "flex h-11 w-full items-center justify-between gap-1.5 rounded-xl border border-line bg-background px-3 text-[15px] text-ink outline-none transition-colors focus:border-accent disabled:opacity-50",
          className
        )}
      >
        <span className={cn("truncate", !selected && "text-ink-tertiary")}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          size={16}
          className={cn(
            "shrink-0 text-ink-tertiary transition-transform",
            open && "rotate-180"
          )}
        />
      </button>

      {open && (
        <ul
          ref={listRef}
          role="listbox"
          className={cn(
            "absolute z-40 mt-1 max-h-[360px] w-full overflow-y-auto rounded-xl border border-line bg-surface py-1 shadow-raised",
            menuClassName
          )}
        >
          {withSearch && (
            <li className="sticky top-0 border-b border-line bg-surface px-2 pb-1.5 pt-1">
              <div className="relative">
                <Search
                  size={13}
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-tertiary"
                />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlight(0);
                  }}
                  placeholder={searchPlaceholder}
                  className="h-8 w-full rounded-lg bg-background pl-7 pr-2 text-[13px] text-ink outline-none placeholder:text-ink-tertiary"
                />
              </div>
            </li>
          )}
          {filtered.length === 0 ? (
            <li className="px-3 py-2 text-[13px] text-ink-tertiary">
              No matches
            </li>
          ) : (
            filtered.map((o, i) => (
              <li key={i} role="option" aria-selected={o.value === value}>
                <button
                  type="button"
                  data-highlighted={i === highlight}
                  onClick={() => pick(o.value)}
                  onMouseEnter={() => setHighlight(i)}
                  className={cn(
                    "flex w-full items-center px-3 py-2 text-left text-[14px] transition-colors",
                    o.value === value
                      ? "text-accent"
                      : "text-ink hover:bg-accent-soft",
                    i === highlight && "bg-accent-soft"
                  )}
                >
                  {o.label}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
