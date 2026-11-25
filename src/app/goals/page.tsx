"use client";

import { useEffect, useState } from "react";
import { Flame, Loader2, Medal, Target, Zap } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { PageContainer } from "@/components/page-container";
import { Skeleton } from "@/components/skeleton";
import { PageHeader } from "@/components/page-header";
import { AuthGate, useAuth } from "@/components/auth-gate";
import { ActivityGrid } from "@/components/activity-grid";
import {
  api,
  LeaderboardRow,
  Paginated,
  Streak,
  TodayProgress,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD } from "@/lib/styles";

interface StudyGoal {
  id: number;
  daily_question_target: number;
  is_active: boolean;
}

function Goals() {
  const user = useAuth();
  const [today, setToday] = useState<TodayProgress | null>(null);
  const [goal, setGoal] = useState<StudyGoal | null>(null);
  const [streak, setStreak] = useState<Streak | null>(null);
  const [xp, setXp] = useState<number | null>(null);
  const [weeklyRank, setWeeklyRank] = useState<number | null>(null);
  const [target, setTarget] = useState("20");
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      api.get<TodayProgress>("/progress/study-goals/today/").catch(() => null),
      api
        // Critical: results[0] could be ANOTHER user's goal unscoped,
        // and saveGoal would then PATCH it.
        .get<Paginated<StudyGoal>>(`/progress/study-goals/?user=${user.id}`)
        .then((p) => p.results[0] ?? null)
        .catch(() => null),
      api
        .get<Paginated<Streak>>(`/gamification/streaks/?user=${user.id}`)
        .then((p) => p.results[0] ?? null)
        .catch(() => null),
      api
        .get<Paginated<LeaderboardRow>>(
          `/gamification/leaderboard/?period=all_time&user=${user.id}`
        )
        .then((p) => p.results[0]?.total_points ?? 0)
        .catch(() => null),
      api
        .get<Paginated<LeaderboardRow>>(
          "/gamification/leaderboard/?period=weekly&page_size=500"
        )
        .then((p) => {
          const idx = p.results.findIndex((r) => r.user === user.id);
          return idx >= 0 ? idx + 1 : null;
        })
        .catch(() => null),
    ]).then(([t, g, s, x, r]) => {
      setToday(t);
      setGoal(g);
      setStreak(s);
      setXp(x);
      setWeeklyRank(r);
      if (g) setTarget(String(g.daily_question_target));
      setLoading(false);
    });
  }, [user]);

  async function saveGoal() {
    const value = Math.max(1, Math.min(500, Number(target) || 20));
    setSaving(true);
    setSaveFailed(false);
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
      const t = await api
        .get<TodayProgress>("/progress/study-goals/today/")
        .catch(() => null);
      setToday(t);
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  }

  const pct =
    today && today.target > 0
      ? Math.min(100, Math.round((today.answered / today.target) * 100))
      : 0;
  if (loading) {
    return (
      <PageContainer className="flex flex-col gap-5">
        {[120, 160, 200].map((h) => (
          <div key={h} className={cn(CARD, "p-6")}>
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="mt-4" style={{ height: h - 56 }} />
          </div>
        ))}
      </PageContainer>
    );
  }

  return (
    <PageContainer className="flex flex-col gap-5">
      <PageHeader icon={Target} title="Goals" />

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <div className="rounded-2xl bg-warning-soft p-4 shadow-card">
          <Flame size={20} className="text-warning" />
          <p className="mt-2.5 text-[22px] font-semibold tracking-tight">
            {streak?.current_count ?? 0}
          </p>
          <p className="text-[12px] font-medium text-ink-secondary">
            Day streak
          </p>
        </div>
        <div className="rounded-2xl bg-mint-soft p-4 shadow-card">
          <Zap size={20} className="text-mint-text" />
          <p className="mt-2.5 text-[22px] font-semibold tracking-tight">
            {xp ?? 0}
          </p>
          <p className="text-[12px] font-medium text-ink-secondary">Total XP</p>
        </div>
        <div className="col-span-2 rounded-2xl bg-gold-soft p-4 shadow-card md:col-span-1">
          <Medal size={20} className="text-gold" />
          <p className="mt-2.5 text-[22px] font-semibold tracking-tight">
            {weeklyRank ? `#${weeklyRank}` : "—"}
          </p>
          <p className="text-[12px] font-medium text-ink-secondary">
            Weekly rank
          </p>
        </div>
      </div>

      {/* Today */}
      <section className={cn(CARD, "p-6")}>
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-semibold tracking-tight">
            Today&apos;s progress
          </h2>
          {today && (
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-[12px] font-medium",
                today.goal_met
                  ? "bg-mint-soft text-mint-text"
                  : "bg-accent-soft text-accent"
              )}
            >
              {today.goal_met ? "Goal met" : `${today.remaining} to go`}
            </span>
          )}
        </div>

        <div className="mt-4 flex items-end gap-1.5">
          <span className="text-[34px] font-semibold leading-none tracking-tight">
            {today?.answered ?? 0}
          </span>
          <span className="pb-0.5 text-[15px] text-ink-secondary">
            / {today?.target ?? 0} questions
          </span>
        </div>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-background">
          <div
            className="h-full rounded-full bg-gradient-to-r from-accent to-mint transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="mt-2 text-[13px] text-ink-secondary">
          {today ? `${today.correct} correct · ${pct}% of daily goal` : "—"}
        </p>
      </section>

      {/* Target editor */}
      <section className={cn(CARD, "p-6")}>
        <h2 className="text-[17px] font-semibold tracking-tight">
          Daily target
        </h2>
        <p className="mt-1 text-[13px] text-ink-secondary">
          Questions you want to answer each day (1–500).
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
            className="flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {saving && <Loader2 size={16} className="animate-spin" />}
            Save
          </button>
        </div>
        {saveFailed && (
          <p className="mt-2 text-[13px] text-danger">
            Couldn&apos;t save — check your connection and try again.
          </p>
        )}
      </section>

      {/* Activity heatmap — replaces verbose milestone tiles */}
      <ActivityGrid days={365} />
    </PageContainer>
  );
}

export default function GoalsPage() {
  return (
    <AuthGate>
      <AppShell>
        <Goals />
      </AppShell>
    </AuthGate>
  );
}
