"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, CircleSlash, XCircle } from "lucide-react";
import {
  getCurrentUser,
  listMyFlags,
  type Exam,
  type ExamAttempt,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD_RAISED } from "@/lib/styles";
import { QuestionCard } from "./question-card";

/** Submitted attempt — score card + per-question review with a
 *  mistakes-only toggle (wrong + skipped are what a student re-learns). */
export function Results({ exam, attempt }: { exam: Exam; attempt: ExamAttempt }) {
  const [mistakesOnly, setMistakesOnly] = useState(false);
  // One bulk fetch for the whole paper — a per-card getMyFlag would
  // fire one request per question (papers run ~40 questions long).
  const [flagged, setFlagged] = useState<Set<number>>(new Set());

  useEffect(() => {
    let cancelled = false;
    getCurrentUser()
      .then((me) => listMyFlags(String(me.id)))
      .then((flags) => {
        if (cancelled) return;
        setFlagged(
          new Set(
            flags.map((f) => f.question).filter((id): id is number => id !== null)
          )
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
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
          manageable. */}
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
              reported={flagged.has(q.question_id)}
              onPick={() => {}}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
