"use client";

import { useEffect, useState } from "react";
import { Bookmark, Loader2 } from "lucide-react";
import { createBookmark, getBookmark, removeBookmark } from "@/lib/api";
import { cn } from "@/lib/cn";

/** Bookmark toggle for any bookmarkable target. Fetches current state
 *  on mount; click toggles create/delete. Filled + accent when saved. */
export function BookmarkButton({
  model,
  objectId,
  className,
}: {
  /** Friendly target name accepted by the API, e.g. "question". */
  model: string;
  objectId: number;
  className?: string;
}) {
  const [bookmarkId, setBookmarkId] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getBookmark(model, objectId)
      .then((b) => {
        if (!cancelled) setBookmarkId(b?.id ?? null);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [model, objectId]);

  async function toggle() {
    if (busy || !loaded) return;
    setBusy(true);
    try {
      if (bookmarkId) {
        await removeBookmark(bookmarkId);
        setBookmarkId(null);
      } else {
        const b = await createBookmark(model, objectId);
        setBookmarkId(b.id);
      }
    } finally {
      setBusy(false);
    }
  }

  const saved = bookmarkId !== null;
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy || !loaded}
      aria-label={saved ? "Remove bookmark" : "Bookmark"}
      aria-pressed={saved}
      className={cn(
        "rounded-full p-2 transition-colors disabled:opacity-50",
        saved
          ? "text-accent hover:bg-accent-soft"
          : "text-ink-tertiary hover:bg-accent-soft hover:text-accent",
        className
      )}
    >
      {busy ? (
        <Loader2 size={18} className="animate-spin" />
      ) : (
        <Bookmark size={18} fill={saved ? "currentColor" : "none"} />
      )}
    </button>
  );
}
