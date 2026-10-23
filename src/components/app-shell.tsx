"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Bookmark,
  BookOpen,
  GraduationCap,
  Home,
  Settings,
  Target,
  Trophy,
  User,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { getMyProfile, StudentProfile } from "@/lib/api";
import { initialsOf } from "@/lib/initials";
import { initUIPrefs } from "@/lib/ui-prefs";
import { useAuth } from "@/components/auth-gate";
import { NotificationBell } from "@/components/notification-bell";
import { ThemeToggle } from "@/components/theme-toggle";

const NAV = [
  { href: "/", label: "Home", icon: Home },
  { href: "/practice", label: "Practice", icon: BookOpen },
  { href: "/exams", label: "Exams", icon: GraduationCap },
  { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
  { href: "/goals", label: "Goals", icon: Target },
  { href: "/profile", label: "Profile", icon: User },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

const SIDEBAR_NAV = [
  ...NAV.slice(0, 4),
  { href: "/bookmarks", label: "Bookmarks", icon: Bookmark },
  // Settings is pinned below the divider (see render) — not in the list.
] as const;

function NavItem({
  href,
  label,
  icon: Icon,
  active,
  compact,
}: {
  href: string;
  label: string;
  icon: typeof Home;
  active: boolean;
  compact?: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex items-center gap-3 rounded-xl font-medium transition-colors",
        compact
          ? "flex-col gap-1 px-3 py-1.5 text-[11px]"
          : "px-3 py-2.5 text-[15px]",
        active
          ? "bg-accent-soft text-accent"
          : "text-ink-secondary hover:bg-surface-raised hover:text-ink"
      )}
    >
      <Icon
        size={compact ? 22 : 19}
        strokeWidth={active ? 2.4 : 2}
        className={cn(active ? "text-accent" : "text-ink-tertiary group-hover:text-ink")}
      />
      {label}
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const user = useAuth();

  // Reapply stored theme/font-size and follow OS changes on "system".
  useEffect(() => initUIPrefs(), []);
  // Topbar avatar photo — initials stay as the fallback. Names live
  // on StudentProfile (User.first_name is empty for most accounts).
  const [myProfile, setMyProfile] = useState<StudentProfile | null>(null);
  useEffect(() => {
    getMyProfile()
      .then(setMyProfile)
      .catch(() => {});
  }, []);
  const avatarUrl = myProfile?.avatar ?? null;
  const initials = initialsOf(
    myProfile?.first_name || user?.first_name || user?.username,
    myProfile?.last_name || user?.last_name
  );
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar — fixed so it always spans the full viewport,
          even when page zoom shrinks 100vh */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-surface px-3 py-5 md:flex">
        <Link href="/" className="mb-6 flex items-center gap-2.5 px-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent">
            <GraduationCap size={20} className="text-accent-text" />
          </span>
          <span className="text-[19px] font-semibold tracking-tight">
            ErSathi
          </span>
        </Link>

        <nav className="flex flex-1 flex-col gap-1">
          {SIDEBAR_NAV.map((item) => (
            <NavItem key={item.href} {...item} active={isActive(item.href)} />
          ))}
        </nav>
        <div className="border-t border-line pt-3">
          <NavItem
            href="/settings"
            label="Settings"
            icon={Settings}
            active={isActive("/settings")}
          />
        </div>
      </aside>

      {/* Main column — padded to clear the fixed sidebar */}
      <div className="flex min-w-0 flex-1 flex-col md:pl-60">
        {/* Glass topbar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-surface/80 px-4 backdrop-blur-xl md:px-6">
          <Link
            href="/"
            className="flex items-center gap-2 font-semibold tracking-tight md:hidden"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent">
              <GraduationCap size={17} className="text-accent-text" />
            </span>
            ErSathi
          </Link>
          <div className="hidden text-[15px] font-semibold tracking-tight md:block" />
          <div className="flex items-center gap-1">
            <NotificationBell />
            <ThemeToggle />
            <Link
              href="/profile"
              aria-label="Profile"
              className={cn(
                "ml-1 flex h-9 w-9 items-center justify-center overflow-hidden rounded-full text-[12px] font-semibold transition-shadow",
                isActive("/profile")
                  ? "bg-accent text-accent-text ring-2 ring-accent/40"
                  : "bg-accent-soft text-accent hover:ring-2 hover:ring-accent/30"
              )}
            >
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt=""
                  className="h-full w-full rounded-full object-cover"
                />
              ) : (
                initials
              )}
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-6 md:px-8 md:pb-10">
          {children}
        </main>

        {/* Mobile bottom tab bar */}
        <nav className="fixed inset-x-0 bottom-0 z-20 flex justify-around border-t border-line bg-surface/90 pb-[env(safe-area-inset-bottom)] pt-1 backdrop-blur-xl md:hidden">
          {NAV.map((item) => (
            <NavItem
              key={item.href}
              {...item}
              active={isActive(item.href)}
              compact
            />
          ))}
        </nav>
      </div>
    </div>
  );
}
