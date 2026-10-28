"use client";

import { useEffect, useState } from "react";
import { History } from "lucide-react";
import {
  getChapter,
  listPracticeSessions,
  type PracticeSession,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD } from "@/lib/styles";

const VISIBLE = 5;
const FETCH_SIZE = 10;

const STATUS_CHIP: Record<
  PracticeSession["status"],
  { label: string; cls: string }
> = {
  completed: { label: "Done", cls: "bg-mint-soft text-mint" },
  abandoned: { label: "Left", cls: "bg-surface-raised text-ink-tertiary" },
  in_progress: { label: "In progress", cls: "bg-gold-soft text-gold" },
};

const STATUS_TILE: Record<PracticeSession["status"], string> = {
  completed: "bg-mint-soft text-mint-text",
  abandoned: "bg-surface-raised text-ink-tertiary",
  in_progress: "bg-gold-soft text-gold",
};

/** Practice history — scorecards derived from PracticeSession rows.
 *  Self-fetching; renders nothing until the user has history, so the
 *  picker stays clean for brand-new accounts. Remounts with the
 *  picker stage, so a finished session appears on return. */
export function SessionHistory() {
  const [sessions, setSessions] = useState<PracticeSession[] | null>(null);
  const [chapterNames, setChapterNames] = useState<Record<number, string>>({});
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    listPracticeSessions(FETCH_SIZE)
      .then(setSessions)
      .catch(() => setSessions([]));
  }, []);

  // Sessions store only the chapter id — resolve titles once per
  // unique chapter (small list, so at most a handful of lookups).
  useEffect(() => {
    const ids = new Set(
      (sessions ?? [])
        .map((s) => s.chapter)
        .filter((c): c is number => c !== null)
    );
    for (const id of ids) {
      if (chapterNames[id]) continue;
      getChapter(id)
        .then((c) =>
          setChapterNames((m) => ({
            ...m,
            [id]: `Chapter ${c.chapter_number}: ${c.title}`,
          }))
        )
        .catch(() => {});
    }
  }, [sessions, chapterNames]);

  if (!sessions?.length) return null;

  function scopeLabel(s: PracticeSession): string {
    if (s.chapter !== null) {
      return chapterNames[s.chapter] ?? "Chapter practice";
    }
    return "Quick practice";
  }

  const visible = showAll ? sessions : sessions.slice(0, VISIBLE);

  return (
    <section className="mt-8">
      <h2 className="text-[13px] font-semibold uppercase tracking-wide text-ink-tertiary">
        Practice history
      </h2>
      <ul className={cn(CARD, "mt-3 divide-y divide-line overflow-hidden")}>
        {visible.map((s) => {
          const chip = STATUS_CHIP[s.status];
          return (
            <li key={s.id} className="flex items-center gap-4 px-5 py-3.5">
              <span
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                  STATUS_TILE[s.status]
                )}
              >
                <History size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-medium">
                  {scopeLabel(s)}
                </p>
                <p className="text-[12px] text-ink-tertiary">
                  {new Date(s.started_at).toLocaleDateString()} ·{" "}
                  {s.correct_count}/{s.answered_count} correct
                </p>
              </div>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-medium",
                  chip.cls
                )}
              >
                {chip.label}
              </span>
            </li>
          );
        })}
      </ul>
      {sessions.length > VISIBLE && (
        <button
          onClick={() => setShowAll((v) => !v)}
          className="mt-3 text-[13px] font-medium text-accent hover:text-accent-hover"
        >
          {showAll
            ? "Show less"
            : `Show all (${sessions.length}${sessions.length === FETCH_SIZE ? "+" : ""})`}
        </button>
      )}
    </section>
  );
}
