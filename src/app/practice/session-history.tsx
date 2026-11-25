"use client";

import { useEffect, useState } from "react";
import { History } from "lucide-react";
import { listPracticeSessions, type PracticeSession } from "@/lib/api";
import { LoadMoreButton } from "@/components/load-more";
import { cn } from "@/lib/cn";
import { CARD } from "@/lib/styles";

const PAGE_SIZE = 5;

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
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listPracticeSessions(PAGE_SIZE)
      .then((p) => {
        if (cancelled) return;
        setSessions(p.results);
        setHasMore(p.next !== null);
        setLoadError(false);
      })
      .catch(() => {
        if (cancelled) return;
        setSessions([]);
        setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  async function loadMore() {
    setLoadMoreError(false);
    setLoadingMore(true);
    try {
      const p = await listPracticeSessions(PAGE_SIZE, page + 1);
      setSessions((prev) => [...(prev ?? []), ...p.results]);
      setPage((x) => x + 1);
      setHasMore(p.next !== null);
    } catch {
      setLoadMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  }

  if (loadError) {
    return (
      <section className="mt-8">
        <h2 className="text-[13px] font-semibold uppercase tracking-wide text-ink-tertiary">
          Practice history
        </h2>
        <div
          role="alert"
          className="mt-3 rounded-xl border border-danger/30 bg-danger-soft p-4"
        >
          <p className="text-[14px] text-ink-secondary">
            Couldn&apos;t load practice history.
          </p>
          <button
            onClick={() => {
              setSessions(null);
              setLoadError(false);
              setReload((value) => value + 1);
            }}
            className="mt-3 text-[13px] font-medium text-accent hover:text-accent-hover"
          >
            Try again
          </button>
        </div>
      </section>
    );
  }

  if (!sessions?.length) return null;

  /** Scope labels come resolved from the API (subject_label /
   *  chapter_label) — display code just picks the most specific one. */
  function scopeLabel(s: PracticeSession): string {
    return s.chapter_label ?? s.subject_label ?? "Quick practice";
  }

  return (
    <section className="mt-8">
      <h2 className="text-[13px] font-semibold uppercase tracking-wide text-ink-tertiary">
        Practice history
      </h2>
      <section className={cn(CARD, "mt-3 overflow-hidden")}>
        <ul className="divide-y divide-line">
          {sessions.map((s) => {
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
        {hasMore && (
          <div className="flex justify-center border-t border-line px-5 py-3">
            <LoadMoreButton loading={loadingMore} onClick={loadMore} />
          </div>
        )}
        {loadMoreError && (
          <p role="alert" className="px-5 pb-3 text-center text-[13px] text-danger">
            Couldn&apos;t load more practice history. Try again.
          </p>
        )}
      </section>
    </section>
  );
}
