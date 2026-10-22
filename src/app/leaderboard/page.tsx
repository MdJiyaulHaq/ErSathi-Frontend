"use client";

import { useEffect, useState } from "react";
import { Loader2, Trophy } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { AuthGate, useAuth } from "@/components/auth-gate";
import { LoadMoreButton } from "@/components/load-more";
import { api, LeaderboardRow, Paginated } from "@/lib/api";
import { cn } from "@/lib/cn";

const PAGE_SIZE = 15;

const PERIODS = [
  { key: "weekly", label: "This week" },
  { key: "monthly", label: "This month" },
  { key: "all_time", label: "All time" },
] as const;

const MEDAL = [
  "bg-gold-soft text-gold",
  "bg-silver-soft text-silver",
  "bg-bronze-soft text-bronze",
] as const;

function Leaderboard() {
  const user = useAuth();
  const [period, setPeriod] = useState<string>("weekly");
  const [data, setData] = useState<{
    period: string;
    rows: LeaderboardRow[];
    page: number;
    hasMore: boolean;
  } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .get<Paginated<LeaderboardRow>>(
        `/gamification/leaderboard/?period=${period}&page_size=${PAGE_SIZE}`
      )
      .then((p) => {
        if (!cancelled) {
          setData({
            period,
            rows: p.results,
            page: 1,
            hasMore: p.next !== null,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setData({ period, rows: [], page: 1, hasMore: false });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [period]);

  async function loadMore() {
    if (!data) return;
    setLoadingMore(true);
    try {
      const p = await api.get<Paginated<LeaderboardRow>>(
        `/gamification/leaderboard/?period=${period}&page_size=${PAGE_SIZE}&page=${data.page + 1}`
      );
      setData(
        (d) =>
          d && {
            ...d,
            rows: [...d.rows, ...p.results],
            page: d.page + 1,
            hasMore: p.next !== null,
          }
      );
    } finally {
      setLoadingMore(false);
    }
  }

  const rows = data && data.period === period ? data.rows : null;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="flex items-center gap-2.5 text-[24px] font-semibold tracking-tight">
          <Trophy size={22} className="text-gold" />
          Leaderboard
        </h1>
      </div>

      {/* Period segmented control — macOS style */}
      <div className="mb-5 inline-flex rounded-xl bg-surface-raised p-1">
        {PERIODS.map((p) => (
          <button
            key={p.key}
            onClick={() => setPeriod(p.key)}
            className={cn(
              "rounded-lg px-4 py-2 text-[14px] font-medium transition-all",
              period === p.key
                ? "bg-surface text-ink shadow-card"
                : "text-ink-secondary hover:text-ink"
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      <section className="rounded-2xl border border-line bg-surface shadow-card">
        {rows === null ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={24} className="animate-spin text-accent" />
          </div>
        ) : rows.length === 0 ? (
          <p className="px-5 py-10 text-center text-[14px] text-ink-secondary">
            No scores in this period yet — be the first.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((row, i) => {
              const you = row.user === user?.id;
              return (
                <li
                  key={row.id}
                  className={cn(
                    "flex items-center gap-4 px-5 py-3.5",
                    you && "bg-accent-soft/50"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-bold",
                      MEDAL[i] ?? "bg-background text-ink-secondary"
                    )}
                  >
                    {i + 1}
                  </span>
                  <span
                    className={cn(
                      "flex-1 truncate text-[15px] font-medium",
                      you && "font-semibold text-accent"
                    )}
                  >
                    {you ? "You" : row.user_name}
                  </span>
                  <span className="text-[14px] font-semibold tabular-nums text-ink-secondary">
                    {row.total_points} XP
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {data?.hasMore && (
          <div className="flex justify-center border-t border-line px-5 py-3">
            <LoadMoreButton loading={loadingMore} onClick={loadMore} />
          </div>
        )}
      </section>
    </div>
  );
}

export default function LeaderboardPage() {
  return (
    <AuthGate>
      <AppShell>
        <Leaderboard />
      </AppShell>
    </AuthGate>
  );
}
