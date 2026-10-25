"use client";

import { useState } from "react";
import { ALargeSmall, Monitor, Moon, Sun } from "lucide-react";
import {
  FontSizePref,
  getFontSize,
  getTheme,
  setFontSize,
  setTheme,
  ThemePref,
} from "@/lib/ui-prefs";
import { cn } from "@/lib/cn";
import { Section } from "./section";

/** Theme & text size — device-level prefs applied instantly on
 *  click. Lazy initializers read localStorage (the helpers default
 *  safely on the server where it doesn't exist). */
export function AppearanceSection() {
  const [theme, setThemePref] = useState<ThemePref>(() => getTheme());
  const [fontSize, setFontSizePref] = useState<FontSizePref>(() =>
    getFontSize()
  );

  function chooseTheme(t: ThemePref) {
    setThemePref(t);
    setTheme(t); // applies to <html> + persists — live preview
  }

  function chooseFontSize(s: FontSizePref) {
    setFontSizePref(s);
    setFontSize(s);
  }

  return (
    <Section
      id="appearance"
      icon={Monitor}
      title="Theme & text"
      hint="Applied instantly, remembered on this device"
    >
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            { v: "system", label: "System", Icon: Monitor },
            { v: "light", label: "Light", Icon: Sun },
            { v: "dark", label: "Dark", Icon: Moon },
          ] as const
        ).map(({ v, label, Icon }) => (
          <button
            type="button"
            key={v}
            onClick={() => chooseTheme(v)}
            aria-pressed={theme === v}
            className={cn(
              "flex flex-col items-center gap-1.5 rounded-xl border py-3 text-[13px] font-medium transition-colors",
              theme === v
                ? "border-accent bg-accent-soft text-accent"
                : "border-line bg-background text-ink-secondary hover:border-accent/50 hover:text-ink"
            )}
          >
            <Icon size={18} />
            {label}
          </button>
        ))}
      </div>
      <p className="mt-4 mb-2 text-[13px] font-medium text-ink-secondary">
        Text size
      </p>
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            { v: "sm", label: "Small", sz: "text-[12px]" },
            { v: "md", label: "Default", sz: "text-[15px]" },
            { v: "lg", label: "Large", sz: "text-[18px]" },
          ] as const
        ).map(({ v, label, sz }) => (
          <button
            type="button"
            key={v}
            onClick={() => chooseFontSize(v)}
            aria-pressed={fontSize === v}
            className={cn(
              "flex flex-col items-center gap-1 rounded-xl border py-3 font-medium transition-colors",
              fontSize === v
                ? "border-accent bg-accent-soft text-accent"
                : "border-line bg-background text-ink-secondary hover:border-accent/50 hover:text-ink"
            )}
          >
            <ALargeSmall size={18} />
            <span className={sz}>{label}</span>
          </button>
        ))}
      </div>
    </Section>
  );
}
