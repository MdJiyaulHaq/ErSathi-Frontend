"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Flame,
  Medal,
  Play,
  Target,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { AuthGate, useAuth } from "@/components/auth-gate";
import { Avatar } from "@/components/avatar";
import { ContributorCard } from "@/components/contributor-card";
import { ActivityGrid } from "@/components/activity-grid";
import { PageContainer } from "@/components/page-container";
import { Skeleton } from "@/components/skeleton";
import {
  api,
  ChapterProgress,
  getMyProfile,
  LeaderboardRow,
  Paginated,
  Streak,
  StudentProfile,
  TodayProgress,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD } from "@/lib/styles";
import { initialsOf } from "@/lib/initials";

interface DashboardData {
  streak: Streak | null;
  today: TodayProgress | null;
  allTime: LeaderboardRow | null;
  weeklyRank: number | null;
  leaders: LeaderboardRow[];
  courses: ChapterProgress[];
  me: StudentProfile | null;
}

function greeting(name: string) {
  const h = new Date().getHours();
  const part = h < 12 ? "morning" : h < 18 ? "afternoon" : "evening";
  return `Good ${part}, ${name}`;
}

const MEDAL = [
  "bg-gold-soft text-gold",
  "bg-silver-soft text-silver",
  "bg-bronze-soft text-bronze",
] as const;

const COURSE_TILES = [
  "bg-accent-soft text-accent",
  "bg-mint-soft text-mint-text",
  "bg-gold-soft text-gold",
  "bg-warning-soft text-warning",
] as const;

/** Loading placeholder mirroring the dashboard layout — shown until
 *  the first data batch resolves instead of flashing default values. */
function DashboardSkeleton() {
  return (
    <AppShell>
      <PageContainer className="flex w-full flex-col gap-6">
        {/* hero */}
        <Skeleton className="h-44 rounded-3xl md:h-52" />

        {/* stat tiles */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>

        {/* contributor card */}
        <Skeleton className="h-20 rounded-2xl" />

        {/* daily goal */}
        <section className={cn(CARD, "p-5")}>
          <Skeleton className="h-5 w-28" />
          <Skeleton className="mt-4 h-2.5 w-full rounded-full" />
          <Skeleton className="mt-2 h-3.5 w-40" />
        </section>

        {/* continue learning + leaders */}
        {[3, 2].map((rows, s) => (
          <section key={s} className={cn(CARD, "p-5")}>
            <div className="flex items-center justify-between">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-4 w-16" />
            </div>
            <div className="mt-4 space-y-2">
              {Array.from({ length: rows }, (_, i) => (
                <div key={i} className="flex items-center gap-3.5 px-3 py-2.5">
                  <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-3 w-1/3" />
                  </div>
                  <Skeleton className="h-3 w-10" />
                </div>
              ))}
            </div>
          </section>
        ))}
      </PageContainer>
    </AppShell>
  );
}

function Dashboard() {
  const user = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      const [streaks, today, allTime, weekly, courses, me] =
        await Promise.all([
          api
            .get<Paginated<Streak>>(`/gamification/streaks/?user=${user.id}`)
            .catch(() => null),
          api
            .get<TodayProgress>("/progress/study-goals/today/")
            .catch(() => null),
          api
            .get<Paginated<LeaderboardRow>>(
              `/gamification/leaderboard/?period=all_time&user=${user.id}`
            )
            .catch(() => null),
          api
            .get<Paginated<LeaderboardRow>>(
              "/gamification/leaderboard/?period=weekly&page_size=500"
            )
            .catch(() => null),
          api
            .get<Paginated<ChapterProgress>>(
              `/progress/chapter-progress/?ordering=-last_accessed&user=${user.id}&page_size=500`
            )
            .catch(() => null),
          getMyProfile().catch(() => null),
        ]);
      if (cancelled) return;

      const weeklyRows = weekly?.results ?? [];
      const weeklyIdx = weeklyRows.findIndex((r) => r.user === user.id);
      setData({
        streak: streaks?.results?.[0] ?? null,
        today,
        allTime: allTime?.results?.[0] ?? null,
        weeklyRank: weeklyIdx >= 0 ? weeklyIdx + 1 : null,
        leaders: weeklyRows.slice(0, 3),
        courses: (courses?.results ?? [])
          .filter((c) => c.completion_percentage < 100)
          .slice(0, 3),
        me,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Names live on StudentProfile — User.first_name is usually empty.
  const firstName =
    data?.me?.first_name || user?.first_name || user?.username || "Student";
  const goal = data?.today;
  const goalPct =
    goal && goal.target > 0
      ? Math.min(100, Math.round((goal.answered / goal.target) * 100))
      : 0;

  const stats = [
    {
      icon: Flame,
      label: "Day streak",
      value: data ? String(data.streak?.current_count ?? 0) : "—",
      tile: "bg-warning-soft text-warning",
    },
    {
      icon: Zap,
      label: "Total XP",
      value: data ? String(data.allTime?.total_points ?? 0) : "—",
      tile: "bg-mint-soft text-mint-text",
    },
    {
      icon: Target,
      label: "Today's goal",
      value: goal ? `${goal.answered} / ${goal.target}` : "—",
      tile: "bg-accent-soft text-accent",
    },
    {
      icon: Medal,
      label: "Weekly rank",
      value: data?.weeklyRank ? `#${data.weeklyRank}` : "—",
      tile: "bg-gold-soft text-gold",
    },
  ];

  if (!data) return <DashboardSkeleton />;

  return (
    <AppShell>
      <PageContainer className="flex w-full flex-col gap-6">
        {/* Gradient hero card — the palette's signature */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-accent via-accent-bright to-mint p-6 shadow-raised md:p-8">
          <div className="absolute -right-10 -top-14 h-44 w-44 rounded-full bg-white/10" />
          <div className="absolute -bottom-16 right-20 h-28 w-28 rounded-full bg-white/10" />
          <div className="relative">
            <h1 className="max-w-md text-[26px] font-semibold leading-tight tracking-tight text-white md:text-[30px]">
              {greeting(firstName)} — ready for today&apos;s practice?
            </h1>
            <Link
              href="/practice"
              className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 text-[15px] font-semibold text-accent shadow-card transition-transform hover:scale-[1.02] active:scale-[0.98]"
            >
              Continue practicing
              <ArrowRight size={17} />
            </Link>
          </div>
        </section>

        {/* Tinted stat tiles */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {stats.map((s) => (
            <div
              key={s.label}
              className={`rounded-2xl p-4 shadow-card transition-transform hover:-translate-y-0.5 ${s.tile}`}
            >
              <s.icon size={20} />
              <p className="mt-3 text-[24px] font-semibold leading-none tracking-tight">
                {s.value}
              </p>
              <p className="mt-1 text-[12px] font-medium opacity-80">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Activity heatmap — visual study history */}
        <ActivityGrid days={90} />

        {/* Contributor entry — card decides what state to show */}
        <ContributorCard />

        {/* Today's goal */}
        <section className={cn(CARD, "p-5")}>
          <div className="flex items-center justify-between">
            <h2 className="text-[17px] font-semibold tracking-tight">
              Daily goal
            </h2>
            {goal && (
              <span
                className={`rounded-full px-2.5 py-1 text-[12px] font-medium ${
                  goal.goal_met
                    ? "bg-mint-soft text-mint-text"
                    : "bg-accent-soft text-accent"
                }`}
              >
                {goal.goal_met ? "Goal met" : "On track"}
              </span>
            )}
          </div>
          <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-background">
            <div
              className="h-full rounded-full bg-gradient-to-r from-accent to-mint transition-all"
              style={{ width: `${goalPct}%` }}
            />
          </div>
          <div className="mt-2 flex justify-between text-[13px] text-ink-secondary">
            <span>
              {goal ? `${goal.answered} of ${goal.target} questions` : "—"}
            </span>
            <span>{goal ? `${goal.remaining} remaining` : ""}</span>
          </div>
        </section>

        {/* Continue learning */}
        <section className={cn(CARD, "p-5")}>
          <div className="flex items-center justify-between">
            <h2 className="text-[17px] font-semibold tracking-tight">
              Continue learning
            </h2>
            <Link
              href="/practice"
              className="text-[14px] font-medium text-accent hover:text-accent-hover"
            >
              View all
            </Link>
          </div>
          {data && data.courses.length === 0 ? (
            <p className="mt-4 text-[14px] text-ink-secondary">
              No chapters in progress yet — start practicing to see them here.
            </p>
          ) : (
            <ul className="mt-4 space-y-1.5">
              {(data?.courses ?? []).map((c, i) => (
                <li key={c.id}>
                  <Link
                    href={`/practice?chapter=${c.chapter}`}
                    className="group flex items-center gap-3.5 rounded-xl px-3 py-2.5 transition-colors hover:bg-surface-raised"
                  >
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors group-hover:bg-accent group-hover:text-accent-text ${
                        COURSE_TILES[i % COURSE_TILES.length]
                      }`}
                    >
                      <Play size={13} className="ml-0.5" fill="currentColor" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-medium group-hover:text-accent">
                        {c.chapter_title}
                      </p>
                      <p className="truncate text-[13px] text-ink-secondary">
                        {c.subject_name} · Chapter {c.chapter_number}
                      </p>
                    </div>
                    <div className="flex w-24 shrink-0 flex-col items-end gap-1.5">
                      <span className="text-[13px] font-semibold text-ink-secondary">
                        {c.completion_percentage}%
                      </span>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-raised">
                        <div
                          className="h-full rounded-full bg-accent transition-all"
                          style={{ width: `${c.completion_percentage}%` }}
                        />
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Leaderboard preview — medal colors */}
        <section className={cn(CARD, "p-5")}>
          <div className="flex items-center justify-between">
            <h2 className="text-[17px] font-semibold tracking-tight">
              This week&apos;s leaders
            </h2>
            <Link
              href="/leaderboard"
              className="text-[14px] font-medium text-accent hover:text-accent-hover"
            >
              Full board
            </Link>
          </div>
          {data && data.leaders.length === 0 ? (
            <p className="mt-4 text-[14px] text-ink-secondary">
              No one has scored this week — be the first.
            </p>
          ) : (
            <ul className="mt-4 space-y-2">
              {(data?.leaders ?? []).map((row, i) => {
                const you = row.user === user?.id;
                return (
                  <li
                    key={row.id}
                    className={`flex items-center gap-4 rounded-xl px-3 py-2.5 ${
                      you ? "bg-accent-soft ring-1 ring-accent/30" : ""
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${
                        MEDAL[i] ?? "bg-background text-ink-secondary"
                      }`}
                    >
                      {i + 1}
                    </span>
                    <Avatar
                      src={row.avatar_url}
                      initials={initialsOf(row.user_name)}
                      className="h-8 w-8 shrink-0 rounded-full"
                      fallbackClassName="bg-surface-raised text-[11px] font-semibold text-ink-secondary"
                    />
                    <span
                      className={`flex-1 text-[15px] ${
                        you ? "font-semibold text-accent" : "font-medium"
                      }`}
                    >
                      {you ? "You" : row.user_name}
                    </span>
                    <span className="text-[13px] font-medium text-ink-secondary">
                      {row.total_points} XP
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </PageContainer>
    </AppShell>
  );
}

export default function Home() {
  return (
    <AuthGate>
      <Dashboard />
    </AuthGate>
  );
}
