"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { PageContainer } from "@/components/page-container";
import { Skeleton } from "@/components/skeleton";
import { AuthGate } from "@/components/auth-gate";
import {
  answerExamAttempt,
  ApiError,
  firstError,
  getExam,
  getExamAttempt,
  submitExamAttempt,
  type Exam,
  type ExamAttempt,
  type PaperQuestion,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD_RAISED } from "@/lib/styles";
import { AttemptHeader } from "./attempt-header";
import { SlotNavigator } from "./slot-navigator";
import { QuestionCard } from "./question-card";
import { Results } from "./results";
import { accrueSlotTime } from "./helpers";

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
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  // Per-slot cumulative seconds for time_taken, and last-entered stamp.
  const slotTimes = useRef(new Map<number, number>());
  const slotSince = useRef(0);
  const submittedRef = useRef(false);
  const autoSubmitRef = useRef(false);
  const requestKey = `${examId}/${attemptId}`;

  const paper = attempt?.paper ?? [];
  const current: PaperQuestion | undefined = paper[idx];
  const inProgress = attempt?.status === "in_progress";
  const tutor = attempt?.mode === "tutor";

  /* ---------- data ---------- */

  const refreshAttempt = useCallback(async () => {
    try {
      const a = await getExamAttempt(examId, attemptId);
      setAttempt(a);
      return a;
    } catch {
      return null;
    }
  }, [examId, attemptId]);

  useEffect(() => {
    let cancelled = false;
    let pending = 2;
    const finishLoad = () => {
      pending -= 1;
      if (!cancelled && pending === 0) setLoadedKey(requestKey);
    };
    submittedRef.current = false;
    autoSubmitRef.current = false;
    getExam(examId)
      .then((result) => {
        if (!cancelled) setExam(result);
      })
      .catch(() => {
        if (!cancelled) setError("Couldn't load the exam.");
      })
      .finally(finishLoad);
    getExamAttempt(examId, attemptId)
      .then((result) => {
        if (!cancelled) setAttempt(result);
      })
      .catch((e) =>
        !cancelled &&
        setError(
          e instanceof ApiError && e.status === 404
            ? "Attempt not found."
            : "Couldn't load this attempt."
        )
      )
      .finally(finishLoad);
    return () => {
      cancelled = true;
    };
  }, [examId, attemptId, reload, requestKey]);

  // Per-slot timing starts at mount (ref write inside an effect is allowed).
  useEffect(() => {
    slotSince.current = Date.now();
  }, []);

  /* ---------- submit ---------- */

  const doSubmit = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setBusy(true);
    setError(null);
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
      const latest = await refreshAttempt();
      if (latest?.status !== "completed") {
        submittedRef.current = false;
        const fallback =
          "Couldn't submit the exam. Your saved answers are safe; try again.";
        setError(
          e instanceof ApiError ? firstError(e.body, fallback) : fallback
        );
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
      if (left <= 0 && !autoSubmitRef.current) {
        autoSubmitRef.current = true;
        doSubmit();
      }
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

  if (error && (!attempt || !exam)) {
    return (
      <PageContainer className="py-16 text-center">
        <p role="alert" className="text-[15px] font-medium">
          {error}
        </p>
        <button
          onClick={() => {
            setExam(null);
            setAttempt(null);
            setError(null);
            setLoadedKey(null);
            setReload((value) => value + 1);
          }}
          className="mt-3 text-[14px] font-medium text-accent hover:text-accent-hover"
        >
          Try again
        </button>
        <Link
          href={`/exams/${examId}`}
          className="mt-3 block text-[14px] font-medium text-accent hover:text-accent-hover"
        >
          Back to exam
        </Link>
      </PageContainer>
    );
  }

  if (loadedKey !== requestKey || !attempt || !exam) {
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
      <AttemptHeader
        exam={exam}
        attempt={attempt}
        examId={examId}
        secLeft={secLeft}
        inProgress={inProgress}
        unanswered={paper.length - answered}
        confirming={confirming}
        busy={busy}
        onArmOrSubmit={() => (confirming ? doSubmit() : setConfirming(true))}
        onDisarm={() => setConfirming(false)}
      />

      {error && (
        <p
          role="alert"
          className="mb-3 flex items-center gap-1.5 rounded-xl bg-danger-soft px-3 py-2 text-[13px] font-medium text-danger"
        >
          <AlertTriangle size={14} /> {error}
        </p>
      )}

      <div className="flex flex-col gap-4 md:flex-row">
        <SlotNavigator
          paper={paper}
          idx={idx}
          answered={answered}
          inProgress={inProgress}
          onGoTo={goTo}
        />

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

export default function AttemptPage() {
  return (
    <AuthGate>
      <AppShell>
        <AttemptRunner />
      </AppShell>
    </AuthGate>
  );
}
