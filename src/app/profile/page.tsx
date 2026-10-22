"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Flame,
  Loader2,
  LogOut,
  Target,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { AuthGate, useAuth } from "@/components/auth-gate";
import {
  api,
  LeaderboardRow,
  Paginated,
  Streak,
  clearTokens,
} from "@/lib/api";
import { cn } from "@/lib/cn";

interface StudyGoal {
  id: number;
  daily_question_target: number;
  is_active: boolean;
}

function Profile() {
  const user = useAuth();
  const router = useRouter();
  const [streak, setStreak] = useState<Streak | null>(null);
  const [xp, setXp] = useState<number | null>(null);
  const [goal, setGoal] = useState<StudyGoal | null>(null);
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
        const g = p.results[0] ?? null;
        setGoal(g);
        if (g) setTarget(String(g.daily_question_target));
      })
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

  const initials = (user?.first_name || user?.username || "?")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="mx-auto max-w-2xl">
      {/* Identity card */}
      <section className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-6 shadow-card">
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent text-[22px] font-bold text-accent-text">
          {initials}
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-[22px] font-semibold tracking-tight">
            {user?.first_name || user?.username}
          </h1>
          <p className="truncate text-[14px] text-ink-secondary">
            @{user?.username} · {user?.email}
          </p>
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

      {/* Daily goal editor */}
      <section className="mt-4 rounded-2xl border border-line bg-surface p-6 shadow-card">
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

      {/* Sign out */}
      <button
        onClick={signOut}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-line bg-surface py-3.5 text-[15px] font-semibold text-danger shadow-card transition-colors hover:bg-danger-soft"
      >
        <LogOut size={17} />
        Sign out
      </button>
    </div>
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
