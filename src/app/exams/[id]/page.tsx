"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  GraduationCap,
  ListChecks,
  Loader2,
  Minus,
  Play,
  RotateCcw,
  Target,
  Timer,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { AuthGate } from "@/components/auth-gate";
import { PageContainer } from "@/components/page-container";
import { Skeleton } from "@/components/skeleton";
import {
  ApiError,
  Exam,
  ExamAttempt,
  examQuestionCount,
  FeedbackMode,
  firstError,
  getExam,
  listExamAttempts,
  startExam,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD_RAISED } from "@/lib/styles";

const STATUS_LABEL: Record<ExamAttempt["status"], string> = {
  in_progress: "In progress",
  completed: "Completed",
  abandoned: "Abandoned",
};

function ExamDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [exam, setExam] = useState<Exam | null>(null);
  const [attempts, setAttempts] = useState<ExamAttempt[] | null>(null);
  const [mode, setMode] = useState<FeedbackMode>("timed");
  const [starting, setStarting] = useState(false);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attemptsError, setAttemptsError] = useState(false);
  const [reload, setReload] = useState(0);
  const startLock = useRef(false);

  useEffect(() => {
    let cancelled = false;
    getExam(id)
      .then((e) => {
        if (cancelled) return;
        setExam(e);
        setMode(e.feedback_mode);
        setLoadedId(id);
      })
      .catch((e) => {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 404) setNotFound(true);
        else setError("Couldn't load this exam.");
        setLoadedId(id);
      });
    listExamAttempts(id)
      .then((result) => {
        if (!cancelled) setAttempts(result);
      })
      .catch(() => {
        if (!cancelled) setAttemptsError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [id, reload]);

  function retryLoad() {
    setExam(null);
    setAttempts(null);
    setLoadedId(null);
    setNotFound(false);
    setError(null);
    setAttemptsError(false);
    setReload((value) => value + 1);
  }

  async function start() {
    if (startLock.current || !canStart) return;
    startLock.current = true;
    setStarting(true);
    setError(null);
    try {
      const attempt = await startExam(id, mode);
      router.push(`/exams/${id}/attempts/${attempt.id}`);
    } catch (e) {
      setError(
        e instanceof ApiError ? firstError(e.body) : "Couldn't start the exam."
      );
      startLock.current = false;
      setStarting(false);
    }
  }

  if (loadedId === id && notFound) {
    return (
      <PageContainer className="py-16 text-center">
        <p className="text-[15px] font-medium">Exam not found</p>
        <Link
          href="/exams"
          className="mt-2 inline-block text-[14px] font-medium text-accent hover:text-accent-hover"
        >
          Back to exams
        </Link>
      </PageContainer>
    );
  }

  if (loadedId === id && error && !exam) {
    return (
      <PageContainer className="py-16 text-center">
        <p role="alert" className="text-[15px] font-medium">
          {error}
        </p>
        <button
          onClick={retryLoad}
          className="mt-3 text-[14px] font-medium text-accent hover:text-accent-hover"
        >
          Try again
        </button>
      </PageContainer>
    );
  }

  if (loadedId !== id || !exam) {
    return (
      <PageContainer>
        <div className={cn(CARD_RAISED, "p-6")}>
          <Skeleton className="h-5 w-24" />
          <Skeleton className="mt-3 h-6 w-1/2" />
          <Skeleton className="mt-2 h-4 w-2/3" />
          <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14 rounded-xl" />
            ))}
          </div>
        </div>
      </PageContainer>
    );
  }

  const inProgress = attempts?.find((a) => a.status === "in_progress");
  const finished =
    attempts?.filter((a) => a.status !== "in_progress") ?? [];
  const attemptsUsed = attempts?.length ?? 0;
  const capped = attemptsUsed >= exam.max_attempts && !inProgress;
  const canStart =
    exam.is_open && attempts !== null && !attemptsError && !capped && !inProgress;
  const qCount = examQuestionCount(exam);

  return (
    <PageContainer>
      <Link
        href="/exams"
        className="mb-4 inline-flex items-center gap-1 text-[13px] font-medium text-ink-tertiary transition-colors hover:text-accent"
      >
        <ChevronLeft size={15} />
        Exams
      </Link>

      <div className={cn(CARD_RAISED, "p-6")}>
        <div className="mb-1 flex items-center gap-2">
          <GraduationCap size={20} className="text-accent" />
          <h1 className="text-[20px] font-semibold tracking-tight">
            {exam.title}
          </h1>
        </div>
        {exam.description && (
          <p className="mb-4 text-[13px] leading-relaxed text-ink-tertiary">
            {exam.description}
          </p>
        )}

        {/* Key stats */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { icon: Clock, label: "Duration", value: `${exam.duration} min` },
            { icon: ListChecks, label: "Questions", value: String(qCount) },
            {
              icon: Target,
              label: "Pass mark",
              value: `${exam.pass_score}%`,
            },
            {
              icon: Minus,
              label: "Negative",
              value:
                exam.scoring_rule === "partial_negative"
                  ? `${Math.round(parseFloat(exam.negative_fraction) * 100)}%`
                  : "None",
            },
          ].map((s) => (
            <div
              key={s.label}
              className="rounded-xl bg-surface px-3 py-2.5 text-center"
            >
              <s.icon size={15} className="mx-auto mb-1 text-ink-tertiary" />
              <p className="text-[14px] font-semibold">{s.value}</p>
              <p className="text-[11px] text-ink-tertiary">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Sections */}
        {exam.sections.length > 0 && (
          <div className="mt-5">
            <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-ink-tertiary">
              Sections
            </p>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {exam.sections.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between px-4 py-2.5"
                >
                  <span className="text-[14px] font-medium">{s.title}</span>
                  <span className="text-[12px] text-ink-tertiary">
                    {s.kind === "fixed"
                      ? `${s.items.length} questions`
                      : `${s.pools.reduce((a, p) => a + p.draw_count, 0)} drawn`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Mode pick + start */}
        <div className="mt-6">
          <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-ink-tertiary">
            Mode
          </p>
          <div className="inline-flex rounded-xl bg-surface p-1">
            {(
              [
                {
                  key: "timed" as const,
                  label: "Timed",
                  hint: "Results at the end",
                  icon: Timer,
                },
                {
                  key: "tutor" as const,
                  label: "Tutor",
                  hint: "Instant feedback",
                  icon: Zap,
                },
              ] as const
            ).map((m) => (
              <button
                key={m.key}
                onClick={() => setMode(m.key)}
                className={cn(
                  "flex flex-col items-start rounded-lg px-4 py-2 text-left transition-colors",
                  mode === m.key
                    ? "bg-surface-raised shadow-sm"
                    : "text-ink-tertiary hover:text-ink"
                )}
              >
                <span className="flex items-center gap-1.5 text-[13px] font-semibold">
                  <m.icon size={13} />
                  {m.label}
                </span>
                <span className="text-[11px] text-ink-tertiary">{m.hint}</span>
              </button>
            ))}
          </div>

          {error && (
            <p className="mt-3 text-[13px] font-medium text-danger">{error}</p>
          )}

          {attemptsError && (
            <div
              role="alert"
              className="mt-3 rounded-xl border border-danger/30 bg-danger-soft p-3"
            >
              <p className="text-[13px] text-ink">
                Couldn&apos;t load your attempts. Retry before starting.
              </p>
              <button
                onClick={retryLoad}
                className="mt-2 text-[13px] font-medium text-accent hover:text-accent-hover"
              >
                Try again
              </button>
            </div>
          )}

          <div className="mt-4 flex items-center gap-3">
            {inProgress ? (
              <Link
                href={`/exams/${id}/attempts/${inProgress.id}`}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover"
              >
                <RotateCcw size={16} />
                Resume attempt {inProgress.attempt_no}
              </Link>
            ) : (
              <button
                onClick={start}
                disabled={!canStart || starting}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                {starting ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Play size={16} />
                )}
                {starting
                  ? "Starting…"
                  : attempts === null && !attemptsError
                    ? "Loading attempts…"
                    : "Start exam"}
              </button>
            )}
            <span className="text-[12px] text-ink-tertiary">
              {attemptsError
                ? "Your attempt limit could not be verified."
                : attempts === null
                ? "Loading your attempts…"
                : !exam.is_open
                ? "This exam isn't open right now."
                : capped
                  ? `All ${exam.max_attempts} attempt${exam.max_attempts > 1 ? "s" : ""} used.`
                  : `${Math.max(0, exam.max_attempts - attemptsUsed)} of ${exam.max_attempts} attempt${exam.max_attempts > 1 ? "s" : ""} left`}
            </span>
          </div>
        </div>
      </div>

      {/* Attempt history */}
      {finished.length > 0 && (
        <div className="mt-6">
          <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-ink-tertiary">
            Your attempts
          </p>
          <ul className={cn(CARD_RAISED, "divide-y divide-line")}>
            {finished.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/exams/${id}/attempts/${a.id}`}
                  className="group flex items-center gap-4 px-5 py-3.5"
                >
                  <span
                    className={cn(
                      "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[13px] font-bold",
                      a.status === "completed"
                        ? a.score_percentage >= exam.pass_score
                          ? "bg-mint-soft text-mint-text"
                          : "bg-danger-soft text-danger"
                        : "bg-surface text-ink-tertiary"
                    )}
                  >
                    {a.status === "completed"
                      ? `${Math.round(a.score_percentage)}%`
                      : "—"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium">
                      Attempt {a.attempt_no}
                      <span className="ml-2 text-[12px] font-normal capitalize text-ink-tertiary">
                        {a.mode} · {STATUS_LABEL[a.status].toLowerCase()}
                      </span>
                    </p>
                    <p className="text-[12px] text-ink-tertiary">
                      {a.submitted_at
                        ? new Date(a.submitted_at).toLocaleString()
                        : new Date(a.started_at).toLocaleString()}
                      {a.status === "completed" &&
                        a.raw_score !== null &&
                        ` · ${a.raw_score} / ${a.total_marks} marks`}
                    </p>
                  </div>
                  <ChevronRight
                    size={16}
                    className="shrink-0 text-ink-tertiary transition-colors group-hover:text-accent"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </PageContainer>
  );
}

export default function ExamDetailPage() {
  return (
    <AuthGate>
      <AppShell>
        <ExamDetail />
      </AppShell>
    </AuthGate>
  );
}
