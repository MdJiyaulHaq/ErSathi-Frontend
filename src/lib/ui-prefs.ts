/** Device-level UI preferences — persisted in localStorage, applied
 *  to <html>. No backend round-trip so they work before login. */

export type ThemePref = "system" | "light" | "dark";
export type FontSizePref = "sm" | "md" | "lg";

const THEME_KEY = "ersathi.theme";
const FONT_KEY = "ersathi.fontsize";

/** Text is sized in px across the app, so "font size" is a page
 *  zoom — scales text and chrome proportionally like iOS dynamic type. */
const ZOOM: Record<FontSizePref, string> = {
  sm: "0.92",
  md: "1",
  lg: "1.08",
};

function systemPrefersDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function getTheme(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === "dark" || v === "light" || v === "system") return v;
  } catch {}
  return "system";
}

export function getFontSize(): FontSizePref {
  try {
    const v = localStorage.getItem(FONT_KEY);
    if (v === "sm" || v === "md" || v === "lg") return v;
  } catch {}
  return "md";
}

export function applyTheme(pref: ThemePref): void {
  const dark = pref === "dark" || (pref === "system" && systemPrefersDark());
  document.documentElement.classList.toggle("dark", dark);
}

export function applyFontSize(pref: FontSizePref): void {
  document.documentElement.style.zoom = ZOOM[pref];
}

export function setTheme(pref: ThemePref): void {
  try {
    localStorage.setItem(THEME_KEY, pref);
  } catch {}
  applyTheme(pref);
}

export function setFontSize(pref: FontSizePref): void {
  try {
    localStorage.setItem(FONT_KEY, pref);
  } catch {}
  applyFontSize(pref);
}

/** Call once per app mount — reapplies prefs and follows OS theme
 *  changes while the user is on "system". */
export function initUIPrefs(): () => void {
  applyTheme(getTheme());
  applyFontSize(getFontSize());
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const onChange = () => {
    if (getTheme() === "system") applyTheme("system");
  };
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
