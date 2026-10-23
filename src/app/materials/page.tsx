"use client";

import { useEffect, useState } from "react";
import {
  Download,
  ExternalLink,
  FileText,
  Library,
  Loader2,
  Play,
  ScrollText,
  Search,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { AuthGate } from "@/components/auth-gate";
import { BookmarkButton } from "@/components/bookmark-button";
import {
  listMaterials,
  MaterialType,
  Paginated,
  StudyMaterial,
} from "@/lib/api";
import { cn } from "@/lib/cn";

// Exam-adjacent types (PAST_PAPER, PRACTICE_SET) are intentionally not
// filterable here — those live in the Exams section.
const TYPE_META: Record<
  MaterialType,
  { label: string; icon: typeof FileText; cls: string }
> = {
  NOTE: { label: "Note", icon: FileText, cls: "bg-mint-soft text-mint-text" },
  SYLLABUS: {
    label: "Syllabus",
    icon: ScrollText,
    cls: "bg-gold-soft text-gold",
  },
  VIDEO: { label: "Video", icon: Play, cls: "bg-danger-soft text-danger" },
  PAST_PAPER: {
    label: "Past Paper",
    icon: FileText,
    cls: "bg-surface text-ink-tertiary",
  },
  PRACTICE_SET: {
    label: "Practice Set",
    icon: FileText,
    cls: "bg-surface text-ink-tertiary",
  },
};

const FILTERS: { key: MaterialType | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "NOTE", label: "Notes" },
  { key: "SYLLABUS", label: "Syllabus" },
  { key: "VIDEO", label: "Videos" },
];

function Materials() {
  const [data, setData] = useState<Paginated<StudyMaterial> | null>(null);
  const [type, setType] = useState<MaterialType | "all">("all");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);

  // Debounce the search box → server-side `search` param.
  useEffect(() => {
    const t = setTimeout(() => setSearch(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  // Reload whenever filters change. `loading` is raised by the
  // filter-click handler; the debounced search keeps showing stale
  // results until fresh ones land (no spinner flicker).
  useEffect(() => {
    listMaterials({
      material_type: type === "all" ? undefined : type,
      search: search || undefined,
    })
      .then((p) => {
        setData(p);
        setPage(1);
        setHasMore(p.next !== null);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [type, search]);

  async function loadMore() {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const p = await listMaterials({
        material_type: type === "all" ? undefined : type,
        search: search || undefined,
        page: page + 1,
      });
      setData((prev) =>
        prev ? { ...p, results: [...prev.results, ...p.results] } : p
      );
      setPage((x) => x + 1);
      setHasMore(p.next !== null);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h1 className="flex items-center gap-2.5 text-[24px] font-semibold tracking-tight">
          <Library size={22} className="text-accent" />
          Materials
        </h1>
        <div className="relative w-48 sm:w-64">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search materials…"
            className="h-9 w-full rounded-xl border border-line bg-surface-raised pl-8 pr-3 text-[13px] shadow-card outline-none transition-colors placeholder:text-ink-tertiary focus:border-accent"
          />
        </div>
      </div>

      {/* Type filter — segmented control */}
      <div className="mb-5 inline-flex rounded-xl bg-surface-raised p-1">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => {
              if (f.key === type) return;
              setLoading(true);
              setType(f.key);
            }}
            className={cn(
              "rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors",
              type === f.key
                ? "bg-surface text-ink shadow-sm"
                : "text-ink-tertiary hover:text-ink"
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error ? (
        <p className="text-[14px] text-ink-tertiary">
          Couldn&apos;t load materials — check your connection and retry.
        </p>
      ) : loading || data === null ? (
        <div className="flex justify-center py-16">
          <Loader2 size={22} className="animate-spin text-ink-tertiary" />
        </div>
      ) : data.results.length === 0 ? (
        <div className="rounded-2xl bg-surface-raised px-6 py-12 text-center shadow-card">
          <Library size={28} className="mx-auto mb-3 text-ink-tertiary" />
          <p className="text-[15px] font-medium">Nothing found</p>
          <p className="mt-1 text-[13px] text-ink-tertiary">
            {search ? `No materials match "${search}".` : "Try a different filter."}
          </p>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {data.results.map((m) => {
            const meta = TYPE_META[m.material_type];
            const scope = m.chapter_title ?? m.program_title;
            const href = m.external_url || m.file;
            const isVideo = m.material_type === "VIDEO" || !m.file;
            return (
              <li
                key={m.id}
                className="group flex flex-col rounded-2xl bg-surface-raised p-4 shadow-card"
              >
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
                        meta.cls
                      )}
                    >
                      <meta.icon size={11} />
                      {meta.label}
                    </span>
                    {scope && (
                      <span className="rounded-md bg-surface px-1.5 py-0.5 text-[11px] font-medium text-ink-tertiary">
                        {scope}
                      </span>
                    )}
                    {m.extension && (
                      <span className="rounded-md bg-surface px-1.5 py-0.5 text-[11px] font-medium uppercase text-ink-tertiary">
                        {m.extension}
                      </span>
                    )}
                  </div>
                  <BookmarkButton
                    model="studymaterial"
                    objectId={m.id}
                    className="-mr-1 -mt-1"
                  />
                </div>

                <p className="text-[14px] font-medium leading-snug">
                  {m.title}
                </p>
                {m.description && (
                  <p className="mt-1 line-clamp-2 flex-1 text-[12px] leading-relaxed text-ink-tertiary">
                    {m.description}
                  </p>
                )}

                {href && (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      "mt-3 inline-flex h-9 w-fit items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-semibold transition-colors",
                      isVideo
                        ? "bg-accent-soft text-accent hover:bg-accent hover:text-accent-text"
                        : "bg-surface-raised text-accent shadow-card hover:text-accent-hover"
                    )}
                  >
                    {isVideo ? (
                      <>
                        <Play size={13} /> Watch
                      </>
                    ) : (
                      <>
                        <Download size={13} /> Download
                      </>
                    )}
                    <ExternalLink size={11} className="opacity-50" />
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {hasMore && (
        <div className="mt-5 flex justify-center">
          <button
            onClick={loadMore}
            disabled={loadingMore}
            className="rounded-xl bg-surface-raised px-4 py-2 text-[13px] font-medium text-accent shadow-card transition-colors hover:text-accent-hover disabled:opacity-50"
          >
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        </div>
      )}
    </div>
  );
}

export default function MaterialsPage() {
  return (
    <AuthGate>
      <AppShell>
        <Materials />
      </AppShell>
    </AuthGate>
  );
}
