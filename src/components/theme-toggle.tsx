"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { setTheme } from "@/lib/ui-prefs";

function subscribeToTheme(onChange: () => void) {
  const obs = new MutationObserver(onChange);
  obs.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => obs.disconnect();
}

/** Sun/Moon toggle — flips .dark on <html>, persists to localStorage. */
export function ThemeToggle() {
  const dark = useSyncExternalStore(
    subscribeToTheme,
    () => document.documentElement.classList.contains("dark"),
    () => false
  );

  function toggle() {
    // Quick switch between explicit light/dark; the full
    // system/light/dark picker lives in Settings → Appearance.
    setTheme(dark ? "light" : "dark");
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="flex h-9 w-9 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink"
    >
      {dark ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
}
