"use client";

import { CheckCircle2, ChevronLeft, RefreshCcw, XCircle } from "lucide-react";
import { PageContainer } from "@/components/page-container";
import { cn } from "@/lib/cn";
import { CARD } from "@/lib/styles";
import type { HistoryItem } from "./types";

/** One row in the post-session review — your pick vs the right answer. */
function ReviewRow({ item, position }: { item: HistoryItem; position: number }) {
  const picked = item.question.options.find((o) => o.id === item.pickedId);
  const correct = item.question.options.find(
    (o) => o.id === item.correctOptionId
  );
  const right = item.attempt.is_correct;
  return (
    <div
      className={cn(
        "rounded-xl border px-4 py-3",
        right ? "border-mint/40 bg-mint-soft/40" : "border-danger/40 bg-danger-soft/40"
      )}
    >
      <div className="flex items-start gap-2.5">
        <span
          className={cn(
            "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
            right ? "bg-mint text-white" : "bg-danger text-white"
          )}
        >
          {right ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-medium leading-snug">
            <span className="text-ink-tertiary">{position}.</span>{" "}
            {item.question.text}
          </p>
          <p className="mt-1 text-[13px] text-ink-secondary">
            Your answer:{" "}
            <span
              className={cn(
                "font-medium",
                right ? "text-mint-text" : "text-danger"
              )}
            >
              {picked?.text ?? "—"}
            </span>
            {!right && correct && (
              <>
                {" · "}Correct:{" "}
                <span className="font-medium text-mint-text">
                  {correct.text}
                </span>
              </>
            )}
          </p>
          {item.question.explanation && (
            <p className="mt-1 text-[12px] leading-relaxed text-ink-tertiary">
              {item.question.explanation}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** Finished session — score card + per-question review. */
export function SessionSummary({
  score,
  history,
  onRestart,
  onChangeMode,
}: {
  score: { correct: number; answered: number };
  history: HistoryItem[];
  onRestart: () => void;
  onChangeMode: () => void;
}) {
  const pct =
    score.answered > 0 ? Math.round((score.correct / score.answered) * 100) : 0;
  return (
    <PageContainer size="narrow">
      <section className="rounded-3xl border border-line bg-surface p-8 text-center shadow-card">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-mint-soft">
          <CheckCircle2 size={30} className="text-mint" />
        </div>
        <h1 className="mt-4 text-[24px] font-semibold tracking-tight">
          Session complete
        </h1>
        <p className="mt-1 text-[15px] text-ink-secondary">
          {score.correct} of {score.answered} correct ({pct}%)
        </p>
        <div className="mt-6 flex items-center justify-center gap-2">
          <button
            onClick={onRestart}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover"
          >
            <RefreshCcw size={16} />
            Practice again
          </button>
          <button
            onClick={onChangeMode}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-line bg-background px-5 text-[15px] font-semibold text-ink-secondary transition-colors hover:border-accent/50 hover:text-ink"
          >
            <ChevronLeft size={16} />
            Change mode
          </button>
        </div>
      </section>

      {/* Per-question review — the "results at the end" payoff. */}
      {history.length > 0 && (
        <section className={cn(CARD, "mt-4 p-5")}>
          <h2 className="text-[15px] font-semibold">Review</h2>
          <div className="mt-3 flex flex-col gap-2.5">
            {history.map((h, i) => (
              <ReviewRow key={h.attempt.id} item={h} position={i + 1} />
            ))}
          </div>
        </section>
      )}
    </PageContainer>
  );
}
