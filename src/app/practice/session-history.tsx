"use client";

import { useEffect, useState } from "react";
import {
  getChapter,
  listPracticeSessions,
  type PracticeSession,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD } from "@/lib/styles";

const STATUS_CHIP: Record<
  PracticeSession["status"],
  { label: string; cls: string }
> = {
  completed: { label: "Done", cls: "bg-mint-soft text-mint" },
  abandoned: { label: "Left", cls: "bg-surface-raised text-ink-tertiary" },
  in_progress: { label: "In progress", cls: "bg-gold-soft text-gold" },
};

/** Past sittings — scorecards derived from PracticeSession rows.
 *  Self-fetching; renders nothing until the user has history, so the
 *  picker stays clean for brand-new accounts. Remounts with the
 *  picker stage, so a finished sitting appears on return. */
export function SessionHistory() {
  const [sessions, setSessions] = useState<PracticeSession[] | null>(null);
  const [chapterNames, setChapterNames] = useState<Record<number, string>>({});

  useEffect(() => {
    listPracticeSessions()
      .then(setSessions)
      .catch(() => setSessions([]));
  }, []);

  // Sessions store only the chapter id — resolve titles once per
  // unique chapter (≤8 rows, so at most a handful of lookups).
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

  return (
    <section className="mt-8">
      <h2 className="text-[13px] font-semibold uppercase tracking-wide text-ink-tertiary">
        Recent sittings
      </h2>
      <ul className={cn(CARD, "mt-3 divide-y divide-border overflow-hidden")}>
        {sessions.map((s) => {
          const chip = STATUS_CHIP[s.status];
          return (
            <li key={s.id} className="flex items-center gap-4 px-5 py-3.5">
              <span className="w-16 shrink-0 text-[12px] tabular-nums text-ink-tertiary">
                {new Date(s.started_at).toLocaleDateString()}
              </span>
              <span className="min-w-0 flex-1 truncate text-[14px] font-medium">
                {scopeLabel(s)}
              </span>
              <span className="text-[13px] tabular-nums text-ink-secondary">
                {s.correct_count}/{s.answered_count}
              </span>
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
    </section>
  );
}
