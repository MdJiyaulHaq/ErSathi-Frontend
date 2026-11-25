"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  CalendarClock,
  ChevronRight,
  Clock,
  GraduationCap,
  ListChecks,
  Target,
  Timer,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { PageContainer } from "@/components/page-container";
import { Skeleton } from "@/components/skeleton";
import { SegmentedControl } from "@/components/segmented-control";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { AuthGate } from "@/components/auth-gate";
import {
  Exam,
  examQuestionCount,
  ExamType,
  listExams,
  Paginated,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD_RAISED } from "@/lib/styles";

const TYPE_META: Record<ExamType, { label: string; cls: string }> = {
  MOCK: { label: "Mock Test", cls: "bg-accent-soft text-accent" },
  SUBJECT: { label: "Subject Test", cls: "bg-mint-soft text-mint-text" },
  CHAPTER: { label: "Chapter Quiz", cls: "bg-warning-soft text-warning" },
  PAST: { label: "Past Paper", cls: "bg-gold-soft text-gold" },
  ENTRANCE: { label: "Entrance", cls: "bg-danger-soft text-danger" },
};

const FILTERS: { key: ExamType | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "MOCK", label: "Mock" },
  { key: "SUBJECT", label: "Subject" },
  { key: "CHAPTER", label: "Chapter" },
  { key: "PAST", label: "Past Paper" },
  { key: "ENTRANCE", label: "Entrance" },
];

function windowLabel(exam: Exam): { text: string; open: boolean } {
  if (exam.is_open) return { text: "Open", open: true };
  const now = Date.now();
  if (exam.opens_at && Date.parse(exam.opens_at) > now) {
    return {
      text: `Opens ${new Date(exam.opens_at).toLocaleDateString()}`,
      open: false,
    };
  }
  return { text: "Closed", open: false };
}

function Exams() {
  const [data, setData] = useState<Paginated<Exam> | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [filter, setFilter] = useState<ExamType | "all">("all");
  const [error, setError] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const [reload, setReload] = useState(0);
  const requestGeneration = useRef(0);
  const typeParam = filter === "all" ? undefined : filter;

  // Type filter is server-side — client-side filtering would only see
  // the pages already loaded (page_size=12), silently dropping exams
  // that live on later pages.
  useEffect(() => {
    const requestId = ++requestGeneration.current;
    let cancelled = false;
    listExams(1, typeParam)
      .then((p) => {
        if (cancelled || requestId !== requestGeneration.current) return;
        setData(p);
        setPage(1);
        setHasMore(p.next !== null);
        setError(false);
      })
      .catch(() => {
        if (!cancelled && requestId === requestGeneration.current) {
          setError(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [typeParam, reload]);

  async function loadMore() {
    if (loadingMore) return;
    const requestId = requestGeneration.current;
    const nextPage = page + 1;
    setLoadMoreError(false);
    setLoadingMore(true);
    try {
      const p = await listExams(nextPage, typeParam);
      if (requestId !== requestGeneration.current) return;
      setData((prev) =>
        prev ? { ...p, results: [...prev.results, ...p.results] } : p
      );
      setPage((x) => x + 1);
      setHasMore(p.next !== null);
    } catch {
      if (requestId === requestGeneration.current) setLoadMoreError(true);
    } finally {
      if (requestId === requestGeneration.current) setLoadingMore(false);
    }
  }

  const rows = data?.results ?? [];

  return (
    <PageContainer>
      <div className="mb-6 flex items-center justify-between">
        <PageHeader icon={GraduationCap} title="Exams" />
      </div>

      {/* Type filter */}
      <SegmentedControl
        className="mb-5"
        options={FILTERS}
        value={filter}
        onChange={(value) => {
          requestGeneration.current += 1;
          setData(null);
          setPage(1);
          setHasMore(false);
          setLoadingMore(false);
          setLoadMoreError(false);
          setError(false);
          setFilter(value);
        }}
      />

      {error ? (
        <div role="alert" className="rounded-xl bg-danger-soft p-4">
          <p className="text-[14px] text-ink-tertiary">
            Couldn&apos;t load exams — check your connection and retry.
          </p>
          <button
            onClick={() => setReload((value) => value + 1)}
            className="mt-3 text-[13px] font-medium text-accent hover:text-accent-hover"
          >
            Try again
          </button>
        </div>
      ) : data === null ? (
        <ul className={cn(CARD_RAISED, "divide-y divide-line")}>
          {Array.from({ length: 5 }).map((_, i) => (
            <li key={i} className="flex items-center gap-4 px-5 py-4">
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex gap-2">
                  <Skeleton className="h-4 w-14 rounded-md" />
                  <Skeleton className="h-4 w-16 rounded-md" />
                </div>
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="mt-0.5 h-3 w-1/4" />
              </div>
              <Skeleton className="h-4 w-4 shrink-0" />
            </li>
          ))}
        </ul>
      ) : rows.length === 0 ? (
        <EmptyState
          framed
          icon={GraduationCap}
          title="No exams available"
          body={
            filter === "all"
              ? "New exams will appear here when published."
              : "Try a different filter."
          }
        />
      ) : (
        <ul className={cn(CARD_RAISED, "divide-y divide-line")}>
          {rows.map((exam) => {
            const meta = TYPE_META[exam.exam_type];
            const win = windowLabel(exam);
            const qCount = examQuestionCount(exam);
            return (
              <li key={exam.id}>
                <Link
                  href={`/exams/${exam.id}`}
                  className="group flex items-center gap-4 px-5 py-4 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-md px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
                          meta.cls
                        )}
                      >
                        {meta.label}
                      </span>
                      <span
                        className={cn(
                          "text-[11px] font-medium",
                          win.open ? "text-mint-text" : "text-ink-tertiary"
                        )}
                      >
                        {win.text}
                      </span>
                    </div>
                    <p className="truncate text-[15px] font-medium transition-colors group-hover:text-accent">
                      {exam.title}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-ink-tertiary">
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} />
                        {exam.duration} min
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ListChecks size={12} />
                        {qCount} questions
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Target size={12} />
                        Pass {exam.pass_score}%
                      </span>
                      <span className="inline-flex items-center gap-1">
                        {exam.feedback_mode === "tutor" ? (
                          <>
                            <Zap size={12} /> Instant feedback
                          </>
                        ) : (
                          <>
                            <Timer size={12} /> Timed
                          </>
                        )}
                      </span>
                      {exam.closes_at && (
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock size={12} />
                          until{" "}
                          {new Date(exam.closes_at).toLocaleDateString()}
                        </span>
                      )}
                    </p>
                  </div>
                  <ChevronRight
                    size={16}
                    className="shrink-0 text-ink-tertiary transition-colors group-hover:text-accent"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {hasMore && (
        <div className="mt-4 flex justify-center">
          <div className="text-center">
            {loadMoreError && (
              <p role="alert" className="mb-2 text-[13px] text-danger">
                Couldn&apos;t load more exams.
              </p>
            )}
            <button
              onClick={loadMore}
              disabled={loadingMore}
              className="rounded-xl bg-surface-raised px-4 py-2 text-[13px] font-medium text-accent shadow-card transition-colors hover:text-accent-hover disabled:opacity-50"
            >
              {loadingMore
                ? "Loading…"
                : loadMoreError
                  ? "Try again"
                  : "Load more"}
            </button>
          </div>
        </div>
      )}
    </PageContainer>
  );
}

export default function ExamsPage() {
  return (
    <AuthGate>
      <AppShell>
        <Exams />
      </AppShell>
    </AuthGate>
  );
}
