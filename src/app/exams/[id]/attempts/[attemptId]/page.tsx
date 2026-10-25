"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleSlash,
  Clock,
  Flag,
  Loader2,
  Timer,
  XCircle,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { PageContainer } from "@/components/page-container";
import { Skeleton } from "@/components/skeleton";
import { AuthGate } from "@/components/auth-gate";
import {
  answerExamAttempt,
  ApiError,
  Exam,
  ExamAttempt,
  getExam,
  getExamAttempt,
  PaperQuestion,
  submitExamAttempt,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD_RAISED } from "@/lib/styles";

const LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

function formatClock(total: number): string {
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
}

/** First human-readable message out of a DRF error body. */
function firstError(body: unknown): string {
  if (body && typeof body === "object") {
    for (const v of Object.values(body)) {
      const m = Array.isArray(v) ? v[0] : v;
      if (typeof m === "string") return m;
    }
  }
  return "Something went wrong.";
}

/** Accumulate seconds spent on a slot into `times`; `since` holds the
 *  last timestamp. Event-handler bookkeeping — impure by design. */
function accrueSlotTime(
  times: Map<number, number>,
  since: { current: number },
  slot: number | undefined
) {
  if (slot === undefined) return;
  const now = Date.now();
  if (since.current > 0) {
    times.set(slot, (times.get(slot) ?? 0) + (now - since.current) / 1000);
  }
  since.current = now;
}

function AttemptRunner() {
  const { id: examId, attemptId } = useParams<{
    id: string;
    attemptId: string;
  }>();
  const [exam, setExam] = useState<Exam | null>(null);
  const [attempt, setAttempt] = useState<ExamAttempt | null>(null);
  const [idx, setIdx] = useState(0);
  const [secLeft, setSecLeft] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Per-slot cumulative seconds for time_taken, and last-entered stamp.
  const slotTimes = useRef(new Map<number, number>());
  const slotSince = useRef(0);
  const submittedRef = useRef(false);

  const paper = attempt?.paper ?? [];
  const current: PaperQuestion | undefined = paper[idx];
  const inProgress = attempt?.status === "in_progress";
  const tutor = attempt?.mode === "tutor";

  /* ---------- data ---------- */

  const refreshAttempt = useCallback(async () => {
    try {
      const a = await getExamAttempt(examId, attemptId);
      setAttempt(a);
    } catch {
      /* stale view is better than a crash */
    }
  }, [examId, attemptId]);

  useEffect(() => {
    getExam(examId)
      .then(setExam)
      .catch(() => setError("Couldn't load the exam."));
    getExamAttempt(examId, attemptId)
      .then(setAttempt)
      .catch((e) =>
        setError(
          e instanceof ApiError && e.status === 404
            ? "Attempt not found."
            : "Couldn't load this attempt."
        )
      );
  }, [examId, attemptId]);

  // Per-slot timing starts at mount (ref write inside an effect is allowed).
  useEffect(() => {
    slotSince.current = Date.now();
  }, []);

  /* ---------- submit ---------- */

  const doSubmit = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setBusy(true);
    // Flush dwell on the open slot — pick()/goTo() only accrue on
    // answer/navigation, so the interval between the last event and
    // Submit would otherwise be dropped from time_taken. Re-answering
    // the same option is idempotent server-side.
    accrueSlotTime(slotTimes.current, slotSince, current?.slot);
    if (current?.answered_at != null) {
      try {
        await answerExamAttempt(examId, attemptId, {
          slot: current.slot,
          selected_option: current.selected_option,
          time_taken: Math.round(slotTimes.current.get(current.slot) ?? 0),
        });
      } catch {
        // Best effort — a failed flush must not block the submit.
      }
    }
    try {
      setAttempt(await submitExamAttempt(examId, attemptId));
    } catch (e) {
      // Deadline may have auto-submitted server-side on an earlier
      // action — refetch to land on the results view either way.
      await refreshAttempt();
      if (e instanceof ApiError && e.status !== 400) {
        setError(firstError(e.body));
      }
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }, [current, examId, attemptId, refreshAttempt]);

  /* ---------- countdown ---------- */

  useEffect(() => {
    if (!inProgress || !attempt?.deadline) return;
    const deadline = Date.parse(attempt.deadline);
    const tick = () => {
      const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      setSecLeft(left);
      if (left <= 0) doSubmit();
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [attempt?.deadline, inProgress, doSubmit]);

  /* ---------- slot timing ---------- */

  function goTo(next: number) {
    accrueSlotTime(slotTimes.current, slotSince, current?.slot);
    setIdx(Math.min(Math.max(next, 0), paper.length - 1));
  }

  /* ---------- answering ---------- */

  function patchSlot(slot: number, patch: Partial<PaperQuestion>) {
    setAttempt((prev) =>
      prev
        ? {
            ...prev,
            paper: prev.paper.map((q) =>
              q.slot === slot ? { ...q, ...patch } : q
            ),
          }
        : prev
    );
  }

  async function pick(optionId: number | null) {
    if (!attempt || !current || !inProgress || busy) return;
    // Tutor slots lock once grading is revealed.
    if (tutor && current.is_correct !== null) return;
    // Timed: re-clicking the selected option clears it.
    const next = !tutor && current.selected_option === optionId ? null : optionId;

    accrueSlotTime(slotTimes.current, slotSince, current.slot);
    setError(null);
    patchSlot(current.slot, { selected_option: next });
    try {
      const res = await answerExamAttempt(examId, attemptId, {
        slot: current.slot,
        selected_option: next,
        time_taken: Math.round(slotTimes.current.get(current.slot) ?? 0),
      });
      const patch: Partial<PaperQuestion> = { answered_at: res.answered_at };
      if (res.is_correct !== undefined) {
        patch.is_correct = res.is_correct;
        patch.correct_option = res.correct_option ?? null;
        patch.explanation = res.explanation ?? null;
      }
      patchSlot(current.slot, patch);
    } catch (e) {
      await refreshAttempt();
      setError(e instanceof ApiError ? firstError(e.body) : "Answer failed.");
    }
  }

  /* ---------- render ---------- */

  if (error && !attempt) {
    return (
      <PageContainer className="py-16 text-center">
        <p className="text-[15px] font-medium">{error}</p>
        <Link
          href={`/exams/${examId}`}
          className="mt-2 inline-block text-[14px] font-medium text-accent hover:text-accent-hover"
        >
          Back to exam
        </Link>
      </PageContainer>
    );
  }

  if (!attempt || !exam) {
    return (
      <PageContainer>
        <div className={cn(CARD_RAISED, "p-6")}>
          <Skeleton className="h-3 w-1/4" />
          <Skeleton className="mt-3 h-5 w-full" />
          <Skeleton className="mt-2 h-5 w-2/3" />
          <div className="mt-6 space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-12 rounded-xl" />
            ))}
          </div>
        </div>
      </PageContainer>
    );
  }

  const answered = paper.filter((q) => q.selected_option !== null).length;
  const locked = !inProgress || (tutor && current?.is_correct !== null);

  return (
    <PageContainer>
      {/* Header: title · timer · submit */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Link
            href={`/exams/${examId}`}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-ink-tertiary transition-colors hover:text-accent"
          >
            <ChevronLeft size={13} />
            {exam.title}
          </Link>
          <h1 className="mt-0.5 flex items-center gap-2 text-[17px] font-semibold">
            Attempt {attempt.attempt_no}
            <span className="inline-flex items-center gap-1 rounded-md bg-surface-raised px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-ink-tertiary">
              {tutor ? <Zap size={11} /> : <Timer size={11} />}
              {attempt.mode}
            </span>
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {inProgress && secLeft !== null && (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-[14px] font-semibold tabular-nums",
                secLeft <= 300
                  ? "bg-danger-soft text-danger"
                  : "bg-surface-raised text-ink shadow-card"
              )}
            >
              <Clock size={14} />
              {formatClock(secLeft)}
            </span>
          )}
          {inProgress && (
            <button
              onClick={() => (confirming ? doSubmit() : setConfirming(true))}
              onBlur={() => setConfirming(false)}
              disabled={busy}
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold transition-colors disabled:opacity-50",
                confirming
                  ? "bg-danger text-white hover:opacity-90"
                  : "bg-surface-raised text-accent shadow-card hover:text-accent-hover"
              )}
            >
              {busy ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Flag size={14} />
              )}
              {confirming
                ? `Submit with ${paper.length - answered} unanswered?`
                : "Submit"}
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="mb-3 flex items-center gap-1.5 rounded-xl bg-danger-soft px-3 py-2 text-[13px] font-medium text-danger">
          <AlertTriangle size={14} /> {error}
        </p>
      )}

      <div className="flex flex-col gap-4 md:flex-row">
        {/* Slot navigator */}
        <div className="order-2 md:order-1 md:w-52 md:shrink-0">
          <div className={cn(CARD_RAISED, "p-3")}>
            <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-ink-tertiary">
              {answered} / {paper.length} answered
            </p>
            <div className="grid grid-cols-8 gap-1.5 md:grid-cols-4">
              {paper.map((q, i) => {
                const revealed = q.is_correct !== null;
                const answeredQ = q.selected_option !== null;
                return (
                  <button
                    key={q.slot}
                    onClick={() => goTo(i)}
                    className={cn(
                      "flex h-8 items-center justify-center rounded-lg text-[12px] font-semibold transition-colors",
                      i === idx && "ring-2 ring-accent",
                      revealed
                        ? q.is_correct
                          ? "bg-mint-soft text-mint-text"
                          : "bg-danger-soft text-danger"
                        : answeredQ
                          ? "bg-accent-soft text-accent"
                          : inProgress
                            ? "bg-surface text-ink-tertiary"
                            : "bg-surface text-ink-tertiary line-through"
                    )}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Question card */}
        <div className="order-1 min-w-0 flex-1 md:order-2">
          {inProgress || attempt.status === "completed" ? (
            !current ? (
              <div className={cn(CARD_RAISED, "p-8 text-center")}>
                <p className="text-[14px] text-ink-tertiary">
                  This paper has no questions.
                </p>
              </div>
            ) : !inProgress ? (
              <Results exam={exam} attempt={attempt} />
            ) : (
              <QuestionCard
                q={current}
                idx={idx}
                total={paper.length}
                locked={!!locked}
                onPick={pick}
              />
            )
          ) : (
            <div className={cn(CARD_RAISED, "p-8 text-center")}>
              <p className="text-[14px] text-ink-tertiary">
                This attempt is {attempt.status}.
              </p>
            </div>
          )}

          {inProgress && current && (
            <div className="mt-3 flex items-center justify-between">
              <button
                onClick={() => goTo(idx - 1)}
                disabled={idx === 0}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-surface-raised px-3.5 text-[13px] font-medium text-ink shadow-card transition-colors hover:text-accent disabled:opacity-40"
              >
                <ChevronLeft size={15} /> Previous
              </button>
              <button
                onClick={() => goTo(idx + 1)}
                disabled={idx === paper.length - 1}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-surface-raised px-3.5 text-[13px] font-medium text-ink shadow-card transition-colors hover:text-accent disabled:opacity-40"
              >
                Next <ChevronRight size={15} />
              </button>
            </div>
          )}
        </div>
      </div>
    </PageContainer>
  );
}

/* ============================ question card ============================ */

function QuestionCard({
  q,
  idx,
  total,
  locked,
  onPick,
}: {
  q: PaperQuestion;
  idx: number;
  total: number;
  locked: boolean;
  onPick: (optionId: number | null) => void;
}) {
  return (
    <div className={cn(CARD_RAISED, "p-5")}>
      <div className="mb-3 flex items-center justify-between text-[12px] text-ink-tertiary">
        <span>
          Question {idx + 1} of {total}
        </span>
        <span className="capitalize">
          {q.difficulty} · {q.marks} mark{q.marks === "1.00" ? "" : "s"}
        </span>
      </div>

      <p className="mb-4 text-[15px] font-medium leading-relaxed">{q.text}</p>

      <ul className="space-y-2">
        {q.options.map((opt, i) => {
          const selected = q.selected_option === opt.id;
          const isCorrectOpt = q.correct_option === opt.id;
          const revealed = q.correct_option !== null;
          return (
            <li key={opt.id}>
              <button
                onClick={() => onPick(opt.id)}
                disabled={locked}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-[14px] transition-colors",
                  revealed && isCorrectOpt
                    ? "border-mint bg-mint-soft font-medium"
                    : revealed && selected
                      ? "border-danger bg-danger-soft"
                      : selected
                        ? "border-accent bg-accent-soft font-medium"
                        : "border-line bg-surface hover:border-accent/40",
                  locked && "cursor-default"
                )}
              >
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-bold",
                    revealed && isCorrectOpt
                      ? "bg-mint text-white"
                      : revealed && selected
                        ? "bg-danger text-white"
                        : selected
                          ? "bg-accent text-accent-text"
                          : "bg-surface-raised text-ink-tertiary"
                  )}
                >
                  {LETTERS[i]}
                </span>
                <span className="min-w-0 flex-1">{opt.text}</span>
                {revealed && isCorrectOpt && (
                  <CheckCircle2 size={16} className="shrink-0 text-mint-text" />
                )}
                {revealed && selected && !isCorrectOpt && (
                  <XCircle size={16} className="shrink-0 text-danger" />
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {q.correct_option !== null && (
        <p
          className={cn(
            "mt-3 flex items-center gap-1.5 text-[13px] font-medium",
            q.is_correct === true
              ? "text-mint-text"
              : q.is_correct === false
                ? "text-danger"
                : "text-ink-tertiary"
          )}
        >
          {q.is_correct === true ? (
            <>
              <CheckCircle2 size={14} /> Correct
            </>
          ) : q.is_correct === false ? (
            <>
              <XCircle size={14} /> Incorrect
            </>
          ) : (
            <>
              <CircleSlash size={14} /> Skipped
            </>
          )}
          {q.marks_awarded !== null && (
            <span className="ml-1 font-normal text-ink-tertiary">
              ({parseFloat(q.marks_awarded) > 0 ? "+" : ""}
              {q.marks_awarded})
            </span>
          )}
        </p>
      )}

      {q.correct_option !== null && q.explanation && (
        <div className="mt-3 rounded-xl bg-surface px-4 py-3 text-[13px] leading-relaxed text-ink-secondary">
          <span className="font-semibold text-ink">Explanation: </span>
          {q.explanation}
        </div>
      )}
    </div>
  );
}

/* ============================== results ============================== */

function Results({ exam, attempt }: { exam: Exam; attempt: ExamAttempt }) {
  const [mistakesOnly, setMistakesOnly] = useState(false);
  const passed = attempt.score_percentage >= exam.pass_score;
  const correct = attempt.paper.filter((q) => q.is_correct === true).length;
  const skipped = attempt.paper.filter(
    (q) => q.selected_option === null
  ).length;
  // "Mistakes" = wrong + skipped — what a student actually reviews.
  const mistakes = attempt.paper.length - correct;
  const reviewList = mistakesOnly
    ? attempt.paper.filter((q) => q.is_correct !== true)
    : attempt.paper;

  return (
    <div className="space-y-4">
      {/* Score card */}
      <div className={cn(CARD_RAISED, "p-6 text-center")}>
        <p
          className={cn(
            "text-[13px] font-semibold uppercase tracking-wide",
            passed ? "text-mint-text" : "text-danger"
          )}
        >
          {passed ? "Passed" : "Not passed"}
        </p>
        <p className="mt-1 text-[36px] font-bold tabular-nums leading-tight">
          {Math.round(attempt.score_percentage)}
          <span className="text-[20px] text-ink-tertiary">%</span>
        </p>
        <p className="text-[13px] text-ink-tertiary">
          {attempt.raw_score ?? "0"} of {attempt.total_marks} marks · pass at{" "}
          {exam.pass_score}%
        </p>
        <div className="mt-3 flex justify-center gap-4 text-[12px] text-ink-tertiary">
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 size={13} className="text-mint-text" />
            {correct} correct
          </span>
          <span className="inline-flex items-center gap-1">
            <XCircle size={13} className="text-danger" />
            {attempt.paper.length - correct - skipped} wrong
          </span>
          <span className="inline-flex items-center gap-1">
            <CircleSlash size={13} />
            {skipped} skipped
          </span>
        </div>
        <Link
          href={`/exams/${exam.id}`}
          className="mt-4 inline-block text-[13px] font-medium text-accent hover:text-accent-hover"
        >
          Back to exam
        </Link>
      </div>

      {/* Per-question review — the mistakes toggle keeps long papers
          manageable; wrong + skipped are what a student re-learns. */}
      <div className="flex items-center justify-between">
        <p className="text-[12px] font-semibold uppercase tracking-wide text-ink-tertiary">
          Review
        </p>
        {mistakes > 0 && (
          <button
            onClick={() => setMistakesOnly((v) => !v)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-colors",
              mistakesOnly
                ? "bg-danger-soft text-danger"
                : "bg-surface-raised text-ink-secondary shadow-card hover:text-accent"
            )}
          >
            {mistakesOnly ? "Showing mistakes" : `Mistakes only (${mistakes})`}
          </button>
        )}
      </div>
      <ul className="space-y-3">
        {reviewList.map((q) => (
          <li key={q.slot}>
            <QuestionCard
              q={q}
              idx={attempt.paper.indexOf(q)}
              total={attempt.paper.length}
              locked
              onPick={() => {}}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function AttemptPage() {
  return (
    <AuthGate>
      <AppShell>
        <AttemptRunner />
      </AppShell>
    </AuthGate>
  );
}
