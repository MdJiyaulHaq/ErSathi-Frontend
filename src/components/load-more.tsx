"use client";

import { Loader2 } from "lucide-react";

/** Shared "load more" footer for paginated lists. */
export function LoadMoreButton({
  loading,
  onClick,
}: {
  loading: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-background px-4 text-[14px] font-medium text-ink-secondary transition-colors hover:border-accent/50 hover:text-ink disabled:opacity-50"
    >
      {loading && <Loader2 size={15} className="animate-spin" />}
      {loading ? "Loading…" : "Load more"}
    </button>
  );
}
