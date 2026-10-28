"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bookmark, ChevronRight, Loader2, Trash2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { PageContainer } from "@/components/page-container";
import { Skeleton } from "@/components/skeleton";
import { PageHeader } from "@/components/page-header";
import { AuthGate } from "@/components/auth-gate";
import { LoadMoreButton } from "@/components/load-more";
import { api, BookmarkedItem, Paginated } from "@/lib/api";
import { CARD } from "@/lib/styles";

const PAGE_SIZE = 5;

// Keys are Django content-type model names — lowercase, no
// underscores ("studymaterial", not "study_material").
const MODEL_TILE: Record<string, string> = {
  question: "bg-accent-soft text-accent",
  chapter: "bg-mint-soft text-mint-text",
  exam: "bg-gold-soft text-gold",
  studymaterial: "bg-warning-soft text-warning",
};

const MODEL_LABEL: Record<string, string> = {
  question: "Question",
  chapter: "Chapter",
  exam: "Exam",
  studymaterial: "Study material",
  comment: "Comment",
  topic: "Topic",
};

function modelLabel(model: string) {
  return MODEL_LABEL[model] ?? model;
}

/** Where a bookmark leads — question deep-links into practice;
 *  study materials link to the materials list (no detail page yet). */
function bookmarkHref(b: BookmarkedItem): string | null {
  if (b.target_model === "question" && b.question != null)
    return `/practice?question=${b.question}`;
  if (b.target_model === "studymaterial" && b.study_material != null)
    return "/materials";
  return null;
}

function Bookmarks() {
  const [items, setItems] = useState<BookmarkedItem[] | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<Paginated<BookmarkedItem>>(`/bookmarks/?page_size=${PAGE_SIZE}`)
      .then((p) => {
        setItems(p.results);
        setHasMore(p.next !== null);
      })
      .catch(() => setItems([]));
  }, []);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const p = await api.get<Paginated<BookmarkedItem>>(
        `/bookmarks/?page_size=${PAGE_SIZE}&page=${page + 1}`
      );
      setItems((prev) => [...(prev ?? []), ...p.results]);
      setPage((x) => x + 1);
      setHasMore(p.next !== null);
    } catch {
      // Page state untouched — button resets and can be retried.
    } finally {
      setLoadingMore(false);
    }
  }

  async function remove(id: string) {
    setRemoving(id);
    try {
      await api.delete(`/bookmarks/${id}/`);
      setItems((prev) => prev?.filter((b) => b.id !== id) ?? prev);
    } catch {
      // Leave the row in place — the spinner stops and the user
      // can try again. No silent unhandled rejection.
    } finally {
      setRemoving(null);
    }
  }

  return (
    <PageContainer>
      <PageHeader icon={Bookmark} title="Bookmarks" className="mb-6" />

      <section className={CARD}>
        {items === null ? (
          <div className="divide-y divide-line">
            {Array.from({ length: PAGE_SIZE }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-3.5">
                <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
                <Skeleton className="h-4 w-4 shrink-0" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-5 py-14 text-center">
            <Bookmark size={28} className="text-ink-tertiary" />
            <p className="text-[14px] font-medium text-ink-secondary">
              Nothing saved yet — bookmark questions to review later.
            </p>
            <Link
              href="/practice"
              className="mt-2 text-[14px] font-medium text-accent hover:text-accent-hover"
            >
              Go to practice
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {items.map((b) => {
              const href = bookmarkHref(b);
              return (
                <li key={b.id} className="flex items-center gap-2 px-5 py-3.5">
                  {href ? (
                    <Link
                      href={href}
                      className="group flex min-w-0 flex-1 items-center gap-4 rounded-lg py-1 transition-colors"
                    >
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          MODEL_TILE[b.target_model] ??
                          "bg-accent-soft text-accent"
                        }`}
                      >
                        <Bookmark size={16} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-medium transition-colors group-hover:text-accent">
                          {b.target_label}
                        </p>
                        <p className="text-[12px] capitalize text-ink-tertiary">
                          {b.target_context ?? modelLabel(b.target_model)} · saved{" "}
                          {new Date(b.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <ChevronRight
                        size={16}
                        className="shrink-0 text-ink-tertiary transition-colors group-hover:text-accent"
                      />
                    </Link>
                  ) : (
                    <div className="flex min-w-0 flex-1 items-center gap-4">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          MODEL_TILE[b.target_model] ??
                          "bg-accent-soft text-accent"
                        }`}
                      >
                        <Bookmark size={16} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-medium">
                          {b.target_label}
                        </p>
                        <p className="text-[12px] capitalize text-ink-tertiary">
                          {b.target_context ?? modelLabel(b.target_model)} · saved{" "}
                          {new Date(b.created_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  )}
                  <button
                    onClick={() => remove(b.id)}
                    disabled={removing === b.id}
                    aria-label="Remove bookmark"
                    className="rounded-full p-2 text-ink-tertiary transition-colors hover:bg-danger-soft hover:text-danger disabled:opacity-50"
                  >
                    {removing === b.id ? (
                      <Loader2 size={17} className="animate-spin" />
                    ) : (
                      <Trash2 size={17} />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {hasMore && (
          <div className="flex justify-center border-t border-line px-5 py-3">
            <LoadMoreButton loading={loadingMore} onClick={loadMore} />
          </div>
        )}
      </section>
    </PageContainer>
  );
}

export default function BookmarksPage() {
  return (
    <AuthGate>
      <AppShell>
        <Bookmarks />
      </AppShell>
    </AuthGate>
  );
}
