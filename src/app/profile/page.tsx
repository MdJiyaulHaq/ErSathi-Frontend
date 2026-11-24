"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Award,
  Flame,
  LogOut,
  UserCog,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Avatar } from "@/components/avatar";
import { SummaryList } from "@/components/form-bits";
import { ActivityGrid } from "@/components/activity-grid";
import { Skeleton } from "@/components/skeleton";
import { PageContainer } from "@/components/page-container";
import { AuthGate, useAuth } from "@/components/auth-gate";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  api,
  getMyProfile,
  LeaderboardRow,
  Paginated,
  Streak,
  StudentProfile,
  logout,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD } from "@/lib/styles";
import { initialsOf } from "@/lib/initials";

interface UserBadge {
  id: number;
  badge_name: string;
  badge_description: string;
  badge_icon: string | null;
  awarded_at: string;
}

function Profile() {
  const user = useAuth();
  const router = useRouter();
  const [streak, setStreak] = useState<Streak | null>(null);
  const [xp, setXp] = useState<number | null>(null);
  const [statsReady, setStatsReady] = useState(false);
  // null = loading; [] = loaded-empty (or fetch failure fallback)
  const [badges, setBadges] = useState<UserBadge[] | null>(null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [profileFailed, setProfileFailed] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);

  useEffect(() => {
    if (!user) return;
    const streaks = api
      .get<Paginated<Streak>>(`/gamification/streaks/?user=${user.id}`)
      .then((p) => setStreak(p.results[0] ?? null))
      .catch(() => {});
    const board = api
      .get<Paginated<LeaderboardRow>>(
        `/gamification/leaderboard/?period=all_time&user=${user.id}`
      )
      .then((p) => setXp(p.results[0]?.total_points ?? 0))
      .catch(() => {});
    // Tiles swap in once both settle — failures land on the same
    // "0" fallbacks the page already showed.
    void Promise.all([streaks, board]).then(() => setStatsReady(true));
    getMyProfile()
      .then(setProfile)
      .catch(() => setProfileFailed(true));
    api
      .get<Paginated<UserBadge>>(
        `/gamification/user-badges/?user=${user.id}&active=true`
      )
      .then((p) => setBadges(p.results))
      .catch(() => setBadges([]));
  }, [user]);

  function signOut() {
    logout();
    router.replace("/login");
  }

  // Names live on StudentProfile — User.first_name is empty for most
  // accounts (settings writes names to the profile, not the user).
  const initials = initialsOf(
    profile?.first_name || user?.first_name || user?.username,
    profile?.last_name || user?.last_name
  );
  const fullName =
    [profile?.first_name, profile?.last_name]
      .filter(Boolean)
      .join(" ") ||
    [user?.first_name, user?.last_name].filter(Boolean).join(" ");

  return (
    <PageContainer>
      {/* Identity card */}
      <section className={cn(CARD, "flex items-center gap-4 p-6")}>
        <Avatar
          src={profile?.avatar}
          initials={initials}
          className="h-16 w-16 rounded-2xl"
          fallbackClassName="bg-accent text-[22px] font-bold text-accent-text"
        />
        {profile === null && !profileFailed ? (
          // Loading — skeleton instead of flashing the raw username
          // before the display name arrives.
          <div className="min-w-0 flex-1">
            <Skeleton className="h-7 w-44" />
            <Skeleton className="mt-2 h-4 w-28" />
          </div>
        ) : (
        <div className="min-w-0">
          <h1 className="truncate text-[22px] font-semibold tracking-tight">
            {fullName || user?.username}
          </h1>
          {fullName && (
            <p className="truncate text-[14px] text-ink-secondary">
              @{user?.username}
            </p>
          )}
          {(profile?.program_name || profile?.university) && (
            <p className="truncate text-[13px] text-ink-tertiary">
              {[profile?.program_name, profile?.university]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
        </div>
        )}
      </section>

      {/* Profile details — read-only; editing lives in
          Settings → Account (one source of truth). */}
      <section className={cn(CARD, "mt-4 p-6")}>
        <h2 className="flex items-center gap-2 text-[17px] font-semibold tracking-tight">
          <UserCog size={18} className="text-accent" />
          Profile details
        </h2>
        <div className="mt-4">
          {profile === null && !profileFailed ? (
            <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <Skeleton className="h-9" />
              <Skeleton className="h-9" />
              <Skeleton className="h-9" />
              <Skeleton className="h-9" />
            </div>
          ) : (
            <SummaryList
              rows={[
                { label: "First name", value: profile?.first_name },
                { label: "Last name", value: profile?.last_name },
                { label: "University", value: profile?.university },
                { label: "Phone", value: profile?.phone },
                { label: "Date of birth", value: profile?.date_of_birth },
                { label: "Bio", value: profile?.bio, wide: true },
              ]}
            />
          )}
        </div>
      </section>

      {/* Stats */}
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
        {!statsReady ? (
          <>
            <Skeleton className="h-[92px] rounded-2xl" />
            <Skeleton className="h-[92px] rounded-2xl" />
            <Skeleton className="col-span-2 h-[92px] rounded-2xl md:col-span-1" />
          </>
        ) : (
          <>
        <div className="rounded-2xl bg-warning-soft p-4 shadow-card">
          <Flame size={20} className="text-warning" />
          <p className="mt-2.5 text-[22px] font-semibold tracking-tight">
            {streak?.current_count ?? 0}
          </p>
          <p className="text-[12px] font-medium text-ink-secondary">
            Day streak
          </p>
        </div>
        <div className="rounded-2xl bg-gold-soft p-4 shadow-card">
          <Flame size={20} className="text-gold" />
          <p className="mt-2.5 text-[22px] font-semibold tracking-tight">
            {streak?.longest_count ?? 0}
          </p>
          <p className="text-[12px] font-medium text-ink-secondary">
            Longest streak
          </p>
        </div>
        <div className="col-span-2 rounded-2xl bg-mint-soft p-4 shadow-card md:col-span-1">
          <Zap size={20} className="text-mint-text" />
          <p className="mt-2.5 text-[22px] font-semibold tracking-tight">
            {xp ?? 0}
          </p>
          <p className="text-[12px] font-medium text-ink-secondary">Total XP</p>
        </div>
          </>
        )}
      </div>

      {/* Activity heatmap */}
      <ActivityGrid days={365} className="mt-4" />

      {/* Badges */}
      <section className={cn(CARD, "mt-4 p-6")}>
        <h2 className="flex items-center gap-2 text-[17px] font-semibold tracking-tight">
          <Award size={18} className="text-gold" />
          Badges
        </h2>
        {badges === null ? (
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
            <Skeleton className="h-14 rounded-xl" />
            <Skeleton className="h-14 rounded-xl" />
          </div>
        ) : badges.length === 0 ? (
          <p className="mt-2 text-[13px] text-ink-secondary">
            No badges yet — they&apos;re earned through streaks and XP
            milestones.
          </p>
        ) : (
          <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
            {badges.map((b) => (
              <li
                key={b.id}
                title={b.badge_description}
                className="flex items-center gap-3 rounded-xl bg-gold-soft px-3 py-3"
              >
                {b.badge_icon ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={b.badge_icon}
                    alt=""
                    className="h-8 w-8 rounded-lg object-cover"
                  />
                ) : (
                  <Award size={20} className="shrink-0 text-gold" />
                )}
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold">
                    {b.badge_name}
                  </p>
                  <p className="text-[11px] text-ink-tertiary">
                    {new Date(b.awarded_at).toLocaleDateString()}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Sign out */}
      <button
        onClick={() => setConfirmOut(true)}
        className={cn(
          CARD,
          "mt-4 flex w-full items-center justify-center gap-2 py-3.5 text-[15px] font-semibold text-danger transition-colors hover:bg-danger-soft"
        )}
      >
        <LogOut size={17} />
        Sign out
      </button>

      <ConfirmDialog
        open={confirmOut}
        title="Sign out?"
        message="You'll need to sign back in to continue your sessions and streaks."
        confirmLabel="Sign out"
        onConfirm={signOut}
        onCancel={() => setConfirmOut(false)}
      />
    </PageContainer>
  );
}

export default function ProfilePage() {
  return (
    <AuthGate>
      <AppShell>
        <Profile />
      </AppShell>
    </AuthGate>
  );
}
