"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Award,
  CheckCircle2,
  Flame,
  Loader2,
  LogOut,
  Target,
  UserCog,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { ContributorCard } from "@/components/contributor-card";
import { ProfileForm } from "@/components/profile-form";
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
  clearTokens,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD } from "@/lib/styles";
import { initialsOf } from "@/lib/initials";

interface StudyGoal {
  id: number;
  user: number;
  daily_question_target: number;
  is_active: boolean;
}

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
  const [goal, setGoal] = useState<StudyGoal | null>(null);
  const [badges, setBadges] = useState<UserBadge[]>([]);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [confirmOut, setConfirmOut] = useState(false);
  const [target, setTarget] = useState("20");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!user) return;
    api
      .get<Paginated<Streak>>("/gamification/streaks/")
      .then((p) => setStreak(p.results[0] ?? null))
      .catch(() => {});
    api
      .get<Paginated<LeaderboardRow>>(
        `/gamification/leaderboard/?period=all_time&user=${user.id}`
      )
      .then((p) => setXp(p.results[0]?.total_points ?? 0))
      .catch(() => {});
    api
      .get<Paginated<StudyGoal>>("/progress/study-goals/")
      .then((p) => {
        const g = p.results.find((g) => g.user === user.id) ?? null;
        setGoal(g);
        if (g) setTarget(String(g.daily_question_target));
      })
      .catch(() => {});
    getMyProfile()
      .then(setProfile)
      .catch(() => {});
    api
      .get<Paginated<UserBadge>>(
        `/gamification/user-badges/?user=${user.id}&active=true`
      )
      .then((p) => setBadges(p.results))
      .catch(() => {});
  }, [user]);

  async function saveGoal() {
    const value = Math.max(1, Math.min(500, Number(target) || 20));
    setSaving(true);
    setSaved(false);
    try {
      const g = goal
        ? await api.patch<StudyGoal>(`/progress/study-goals/${goal.id}/`, {
            daily_question_target: value,
          })
        : await api.post<StudyGoal>("/progress/study-goals/", {
            daily_question_target: value,
          });
      setGoal(g);
      setTarget(String(g.daily_question_target));
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } finally {
      setSaving(false);
    }
  }

  function signOut() {
    clearTokens();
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
        {profile?.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={profile.avatar}
            alt=""
            className="h-16 w-16 rounded-2xl object-cover"
          />
        ) : (
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent text-[22px] font-bold text-accent-text">
            {initials}
          </span>
        )}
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
      </section>

      {/* Profile details — collapsible editor shared with settings;
          required fields gate contributor applications, the rest is
          optional personal info. */}
      <section className={cn(CARD, "mt-4 p-6")}>
        <h2 className="flex items-center gap-2 text-[17px] font-semibold tracking-tight">
          <UserCog size={18} className="text-accent" />
          Profile details
        </h2>
        <p className="mt-1 text-[13px] text-ink-secondary">
          Name, university, and phone are required for contributors —
          bio and birthday are optional.
        </p>
        <div className="mt-4">
          <ProfileForm
            profile={profile}
            onSaved={setProfile}
            collapsible
          />
        </div>
      </section>

      {/* Stats */}
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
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
      </div>
      {/* Badges */}
      <section className={cn(CARD, "mt-4 p-6")}>
        <h2 className="flex items-center gap-2 text-[17px] font-semibold tracking-tight">
          <Award size={18} className="text-gold" />
          Badges
        </h2>
        {badges.length === 0 ? (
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

      {/* Daily goal editor */}
      <section className={cn(CARD, "mt-4 p-6")}>
        <h2 className="flex items-center gap-2 text-[17px] font-semibold tracking-tight">
          <Target size={18} className="text-accent" />
          Daily question goal
        </h2>
        <p className="mt-1 text-[13px] text-ink-secondary">
          How many questions do you want to answer each day?
        </p>
        <div className="mt-4 flex items-center gap-3">
          <input
            type="number"
            min={1}
            max={500}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="h-11 w-28 rounded-xl border border-line bg-background px-3 text-[15px] font-medium text-ink outline-none transition-colors focus:border-accent"
          />
          <button
            onClick={saveGoal}
            disabled={saving}
            className={cn(
              "flex h-11 items-center gap-2 rounded-xl px-5 text-[15px] font-semibold transition-colors",
              saved
                ? "bg-mint text-white"
                : "bg-accent text-accent-text hover:bg-accent-hover",
              saving && "opacity-60"
            )}
          >
            {saving ? (
              <Loader2 size={16} className="animate-spin" />
            ) : saved ? (
              <CheckCircle2 size={16} />
            ) : null}
            {saved ? "Saved" : "Save"}
          </button>
        </div>
      </section>

      {/* Contributor workspace entry */}
      <ContributorCard />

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
