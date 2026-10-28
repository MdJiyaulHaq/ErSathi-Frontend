"use client";

import { CheckCircle2, CircleSlash, XCircle } from "lucide-react";
import { ReportButton } from "@/components/report-button";
import type { PaperQuestion } from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD_RAISED } from "@/lib/styles";
import { LETTERS } from "@/lib/letters";

/** One paper question — options selectable while unlocked; grading,
 *  marks and explanation render once the server reveals them. */
export function QuestionCard({
  q,
  idx,
  total,
  locked,
  reported,
  onPick,
}: {
  q: PaperQuestion;
  idx: number;
  total: number;
  locked: boolean;
  /** Caller-known flag state (bulk-fetched lists) — ReportButton
      self-fetches when this is omitted. */
  reported?: boolean;
  onPick: (optionId: number | null) => void;
}) {
  return (
    <div className={cn(CARD_RAISED, "p-5")}>
      <div className="mb-3 flex items-center justify-between text-[12px] text-ink-tertiary">
        <span>
          Question {idx + 1} of {total}
        </span>
        <span className="flex items-center gap-1 capitalize">
          {q.difficulty} · {q.marks} mark{q.marks === "1.00" ? "" : "s"}
          {/* Review-only — flagging mid-attempt is a distraction. */}
          {locked && (
            <ReportButton questionId={q.question_id} reported={reported} />
          )}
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
