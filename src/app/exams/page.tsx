"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  CalendarClock,
  ChevronRight,
  Clock,
  GraduationCap,
  ListChecks,
  Loader2,
  Target,
  Timer,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { AuthGate } from "@/components/auth-gate";
import {
  Exam,
  examQuestionCount,
  ExamType,
  listExams,
  Paginated,
} from "@/lib/api";
import { cn } from "@/lib/cn";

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

  useEffect(() => {
    listExams()
      .then((p) => {
        setData(p);
        setHasMore(p.next !== null);
      })
      .catch(() => setError(true));
  }, []);

  async function loadMore() {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const p = await listExams(page + 1);
      setData((prev) =>
        prev ? { ...p, results: [...prev.results, ...p.results] } : p
      );
      setPage((x) => x + 1);
      setHasMore(p.next !== null);
    } finally {
      setLoadingMore(false);
    }
  }

  const rows = (data?.results ?? []).filter(
    (e) => filter === "all" || e.exam_type === filter
  );

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="flex items-center gap-2.5 text-[24px] font-semibold tracking-tight">
          <GraduationCap size={22} className="text-accent" />
          Exams
        </h1>
      </div>

      {/* Type filter — segmented control */}
      <div className="mb-5 inline-flex rounded-xl bg-surface-raised p-1">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors",
              filter === f.key
                ? "bg-accent-soft text-accent shadow-sm"
                : "text-ink-tertiary hover:text-ink"
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error ? (
        <p className="text-[14px] text-ink-tertiary">
          Couldn&apos;t load exams — check your connection and retry.
        </p>
      ) : data === null ? (
        <div className="flex justify-center py-16">
          <Loader2 size={22} className="animate-spin text-ink-tertiary" />
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl bg-surface-raised px-6 py-12 text-center shadow-card">
          <GraduationCap size={28} className="mx-auto mb-3 text-ink-tertiary" />
          <p className="text-[15px] font-medium">No exams available</p>
          <p className="mt-1 text-[13px] text-ink-tertiary">
            {filter === "all"
              ? "New exams will appear here when published."
              : "Try a different filter."}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-line rounded-2xl bg-surface-raised shadow-card">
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
          <button
            onClick={loadMore}
            disabled={loadingMore}
            className="rounded-xl bg-surface-raised px-4 py-2 text-[13px] font-medium text-accent shadow-card transition-colors hover:text-accent-hover disabled:opacity-50"
          >
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        </div>
      )}
    </div>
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
