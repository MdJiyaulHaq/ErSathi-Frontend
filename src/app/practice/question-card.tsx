"use client";

import { CheckCircle2, ChevronRight, Loader2, XCircle } from "lucide-react";
import { PageContainer } from "@/components/page-container";
import { BookmarkButton } from "@/components/bookmark-button";
import { ReportButton } from "@/components/report-button";
import { cn } from "@/lib/cn";
import { CARD } from "@/lib/styles";
import type { Question } from "@/lib/api";
import { LETTERS } from "@/lib/letters";
import type { Result, Scope } from "./types";

/** Live session — header progress, question, options, submit/next. */
export function QuestionCard({
  scope,
  index,
  total,
  correct,
  question: q,
  selected,
  result,
  submitting,
  error,
  onSelect,
  onSubmit,
  onNext,
  onExit,
}: {
  scope: Scope;
  index: number;
  total: number;
  correct: number;
  question: Question;
  selected: number | null;
  result: Result | null;
  submitting: boolean;
  error: string | null;
  onSelect: (id: number) => void;
  onSubmit: () => void;
  onNext: () => void;
  onExit: () => void;
}) {
  const revealed = result !== null;
  return (
    <PageContainer>
      {/* Session header */}
      <div className="mb-4 flex items-center justify-between text-[13px] font-medium text-ink-secondary">
        <span className="truncate">
          {scope.label} · {index + 1} of {total}
        </span>
        <span className="flex shrink-0 items-center gap-3">
          <span className="rounded-full bg-mint-soft px-2.5 py-1 text-mint-text">
            {correct} correct
          </span>
          {/* Answers already posted server-side — leaving just exits the UI. */}
          <button
            onClick={onExit}
            className="rounded-lg border border-danger/50 px-2.5 py-1 text-danger transition-colors hover:bg-danger-soft"
          >
            Exit
          </button>
        </span>
      </div>
      <div className="mb-5 h-1.5 overflow-hidden rounded-full bg-surface-raised">
        <div
          className="h-full rounded-full bg-accent transition-all"
          style={{ width: `${(index / total) * 100}%` }}
        />
      </div>

      <section className={cn(CARD, "p-6")}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-accent">
              {q.difficulty}
            </span>
            <span className="text-[12px] font-medium text-ink-tertiary">
              {q.marks} mark{q.marks === 1 ? "" : "s"}
            </span>
          </div>
          <span className="flex items-center gap-1">
            <ReportButton questionId={q.id} />
            <BookmarkButton model="question" objectId={q.id} />
          </span>
        </div>

        <h2 className="mt-4 text-[18px] font-medium leading-relaxed tracking-tight">
          {q.text}
        </h2>

        {/* Options */}
        <div className="mt-5 flex flex-col gap-2.5">
          {q.options.map((o, i) => {
            const isPicked = selected === o.id;
            const isRight = revealed && o.id === result.correctOptionId;
            const isWrongPick = revealed && isPicked && !isRight;
            return (
              <button
                key={o.id}
                disabled={revealed}
                onClick={() => onSelect(o.id)}
                aria-pressed={isPicked}
                className={cn(
                  "flex items-center gap-3 rounded-xl border px-4 py-3.5 text-left text-[15px] transition-all",
                  !revealed && isPicked
                    ? "border-accent bg-accent-soft"
                    : "border-line bg-background hover:border-accent/50",
                  isRight && "border-mint bg-mint-soft",
                  isWrongPick && "border-danger bg-danger-soft"
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold",
                    isRight
                      ? "bg-mint text-white"
                      : isWrongPick
                        ? "bg-danger text-white"
                        : isPicked
                          ? "bg-accent text-accent-text"
                          : "bg-surface-raised text-ink-secondary"
                  )}
                >
                  {isRight ? (
                    <CheckCircle2 size={15} />
                  ) : isWrongPick ? (
                    <XCircle size={15} />
                  ) : (
                    LETTERS[i] ?? i + 1
                  )}
                </span>
                <span className="flex-1">{o.text}</span>
              </button>
            );
          })}
        </div>

        {/* Explanation after submit */}
        {result && (
          <div
            className={cn(
              "mt-5 rounded-xl px-4 py-3.5 text-[14px] leading-relaxed",
              result.attempt.is_correct
                ? "bg-mint-soft text-ink"
                : "bg-danger-soft text-ink"
            )}
          >
            <p className="font-semibold">
              {result.attempt.is_correct ? "Correct" : "Incorrect"}
            </p>
            {q.explanation && (
              <p className="mt-1 text-ink-secondary">{q.explanation}</p>
            )}
          </div>
        )}

        {error && (
          <p className="mt-4 text-[13px] font-medium text-danger">{error}</p>
        )}

        {/* Actions */}
        <div className="mt-6 flex justify-end gap-2">
          {!result ? (
            <button
              onClick={onSubmit}
              disabled={selected === null || submitting}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-6 text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              {submitting && <Loader2 size={16} className="animate-spin" />}
              Submit
            </button>
          ) : (
            <button
              onClick={onNext}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-accent px-6 text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover"
            >
              {index + 1 === total ? "Finish" : "Next"}
              <ChevronRight size={17} />
            </button>
          )}
        </div>
      </section>
    </PageContainer>
  );
}
