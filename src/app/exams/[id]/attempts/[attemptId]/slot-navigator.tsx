"use client";

import type { PaperQuestion } from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD_RAISED } from "@/lib/styles";

/** Sidebar grid of paper slots — answered/revealed states colour-coded;
 *  tutor mode reveals grades per slot, timed only shows answered. */
export function SlotNavigator({
  paper,
  idx,
  answered,
  inProgress,
  onGoTo,
}: {
  paper: PaperQuestion[];
  idx: number;
  answered: number;
  inProgress: boolean;
  onGoTo: (index: number) => void;
}) {
  return (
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
                onClick={() => onGoTo(i)}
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
  );
}
