"use client";

import { useEffect, useState } from "react";
import { Crown, Trophy } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { PageContainer } from "@/components/page-container";
import { Skeleton } from "@/components/skeleton";
import { PageHeader } from "@/components/page-header";
import { AuthGate, useAuth } from "@/components/auth-gate";
import { LoadMoreButton } from "@/components/load-more";
import { SegmentedControl } from "@/components/segmented-control";
import { api, LeaderboardRow, Paginated } from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD } from "@/lib/styles";
import { initialsOf } from "@/lib/initials";

const PAGE_SIZE = 15;
// Fetch 3 extra so the podium's top-3 leave a full PAGE_SIZE in the list.
// Page size must stay constant across load-more or page offsets desync.
const FETCH_SIZE = PAGE_SIZE + 3;

const PERIODS = [
  { key: "weekly", label: "This week" },
  { key: "monthly", label: "This month" },
  { key: "all_time", label: "All time" },
] as const;

// Podium step styling by rank — #1 tallest, gold; #2 silver; #3 bronze.
const STEP = [
  "h-20 bg-gold-soft text-gold",
  "h-14 bg-silver-soft text-silver",
  "h-10 bg-bronze-soft text-bronze",
] as const;
const RING = ["ring-gold", "ring-silver", "ring-bronze"] as const;
const MEDAL_EMOJI = ["🥇", "🥈", "🥉"] as const;

function Leaderboard() {
  const user = useAuth();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["key"]>(
    "weekly"
  );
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
        `/gamification/leaderboard/?period=${period}&page_size=${FETCH_SIZE}`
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
        `/gamification/leaderboard/?period=${period}&page_size=${FETCH_SIZE}&page=${data.page + 1}`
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
  // Top 3 leave the list for the podium; rendered 2nd–1st–3rd left→right.
  const podium = rows ? rows.slice(0, 3) : [];
  const podiumOrder = [podium[1], podium[0], podium[2]].filter(
    (r): r is LeaderboardRow => r !== undefined
  );
  const rest = rows ? rows.slice(3) : [];

  return (
    <PageContainer>
      <div className="mb-6 flex items-center justify-between">
        <PageHeader icon={Trophy} title="Leaderboard" iconClassName="text-gold" />
      </div>

      {/* Period segmented control — macOS style */}
      <SegmentedControl
        className="mb-5"
        options={PERIODS}
        value={period}
        onChange={setPeriod}
      />

      <section className={CARD}>
        {rows === null ? (
          <div className="divide-y divide-line">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-3.5">
                <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
                <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="ml-auto h-3 w-10" />
              </div>
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="px-5 py-10 text-center text-[14px] text-ink-secondary">
            No scores in this period yet — be the first.
          </p>
        ) : (
          <>
            {/* Podium — top 3, silver left / gold center / bronze right */}
            <div className="grid grid-cols-3 items-end gap-3 px-6 pb-0 pt-6">
              {podiumOrder.map((row) => {
                const rank = podium.indexOf(row) + 1;
                const you = row.user === user?.id;
                return (
                  <div
                    key={row.id}
                    className="flex flex-col items-center gap-1.5"
                  >
                    <div className="relative">
                      {rank === 1 && (
                        <Crown
                          size={17}
                          className="absolute -top-3.5 left-1/2 -translate-x-1/2 -rotate-12 fill-gold-soft text-gold"
                        />
                      )}
                      {row.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={row.avatar_url}
                          alt=""
                          className={cn(
                            "shrink-0 rounded-full object-cover ring-2",
                            RING[rank - 1],
                            rank === 1 ? "h-16 w-16" : "h-12 w-12"
                          )}
                        />
                      ) : (
                        <span
                          className={cn(
                            "flex shrink-0 items-center justify-center rounded-full bg-surface-raised font-semibold text-ink-secondary ring-2",
                            RING[rank - 1],
                            rank === 1
                              ? "h-16 w-16 text-[16px]"
                              : "h-12 w-12 text-[13px]"
                          )}
                        >
                          {initialsOf(row.user_name)}
                        </span>
                      )}
                    </div>
                    <p
                      className={cn(
                        "max-w-full truncate text-[13px] font-medium",
                        you && "font-semibold text-accent"
                      )}
                    >
                      {you ? "You" : row.user_name}
                    </p>
                    <p className="text-[12px] tabular-nums text-ink-secondary">
                      {row.total_points} XP
                    </p>
                    <div
                      className={cn(
                        "flex w-full items-center justify-center rounded-t-xl",
                        STEP[rank - 1]
                      )}
                    >
                      <span className="text-[28px] leading-none">
                        {MEDAL_EMOJI[rank - 1]}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {rest.length > 0 && (
              <ul className="divide-y divide-line border-t border-line">
                {rest.map((row, i) => {
                  const you = row.user === user?.id;
                  return (
                    <li
                      key={row.id}
                      className={cn(
                        "flex items-center gap-4 px-5 py-3.5",
                        you && "bg-accent-soft/50"
                      )}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-background text-[13px] font-bold text-ink-secondary">
                        {i + 4}
                      </span>
                      {row.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={row.avatar_url}
                          alt=""
                          className="h-8 w-8 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-raised text-[11px] font-semibold text-ink-secondary">
                          {initialsOf(row.user_name)}
                        </span>
                      )}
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
          </>
        )}
        {data?.hasMore && (
          <div className="flex justify-center border-t border-line px-5 py-3">
            <LoadMoreButton loading={loadingMore} onClick={loadMore} />
          </div>
        )}
      </section>
    </PageContainer>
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
