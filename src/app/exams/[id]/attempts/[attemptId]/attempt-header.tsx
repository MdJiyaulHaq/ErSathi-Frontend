"use client";

import Link from "next/link";
import {
  ChevronLeft,
  Clock,
  Flag,
  Loader2,
  Timer,
  Zap,
} from "lucide-react";
import type { Exam, ExamAttempt } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatClock } from "./helpers";

/** Header bar — exam link, attempt mode chip, countdown, and the
 *  two-step submit button (click once to arm, again to submit). */
export function AttemptHeader({
  exam,
  attempt,
  examId,
  secLeft,
  inProgress,
  unanswered,
  confirming,
  busy,
  onArmOrSubmit,
  onDisarm,
}: {
  exam: Exam;
  attempt: ExamAttempt;
  examId: string;
  secLeft: number | null;
  inProgress: boolean;
  unanswered: number;
  confirming: boolean;
  busy: boolean;
  onArmOrSubmit: () => void;
  onDisarm: () => void;
}) {
  const tutor = attempt.mode === "tutor";
  return (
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
            onClick={onArmOrSubmit}
            onBlur={onDisarm}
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
            {confirming ? `Submit with ${unanswered} unanswered?` : "Submit"}
          </button>
        )}
      </div>
    </div>
  );
}
