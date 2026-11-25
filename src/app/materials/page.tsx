"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Download,
  ExternalLink,
  FileText,
  Library,
  Play,
  ScrollText,
  Search,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { AuthGate } from "@/components/auth-gate";
import { PageContainer } from "@/components/page-container";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Skeleton } from "@/components/skeleton";
import { BookmarkButton } from "@/components/bookmark-button";
import { SegmentedControl } from "@/components/segmented-control";
import {
  Chapter,
  getMyProfile,
  listChapters,
  listMaterials,
  listSubjects,
  MaterialType,
  Paginated,
  StudyMaterial,
  Subject,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD_RAISED } from "@/lib/styles";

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

function ScopeChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-[12px] font-medium transition-colors",
        active
          ? "border-accent bg-accent-soft text-accent"
          : "border-line bg-surface text-ink-tertiary hover:border-accent/40 hover:text-ink"
      )}
    >
      {label}
    </button>
  );
}

function Materials() {
  const [data, setData] = useState<Paginated<StudyMaterial> | null>(null);
  const [type, setType] = useState<MaterialType | "all">("all");
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [chapterId, setChapterId] = useState<number | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const filtersKey = JSON.stringify([type, subjectId, chapterId, search]);
  const filtersKeyRef = useRef(filtersKey);
  useLayoutEffect(() => {
    filtersKeyRef.current = filtersKey;
  }, [filtersKey]);

  // Debounce the search box → server-side `search` param.
  useEffect(() => {
    const t = setTimeout(() => setSearch(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  // Subject list — scoped to the student's program when known.
  useEffect(() => {
    getMyProfile()
      .then((p) => listSubjects(p?.program))
      .catch(() => listSubjects())
      .then(setSubjects)
      .catch(() => {});
  }, []);

  // Chapters for the selected subject (state is cleared by the
  // subject-chip handler — this effect only fetches).
  useEffect(() => {
    if (subjectId === null) return;
    let cancelled = false;
    listChapters(subjectId)
      .then((result) => {
        if (!cancelled) setChapters(result);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [subjectId]);

  function pickSubject(id: number | null) {
    if (id === subjectId) return;
    setLoading(true);
    setError(false);
    setSubjectId(id);
    setChapterId(null);
    setChapters([]);
  }

  function pickChapter(id: number | null) {
    if (id === chapterId) return;
    setLoading(true);
    setError(false);
    setChapterId(id);
  }

  // Reload whenever filters change. `loading` is raised by the
  // filter-click handler; the debounced search keeps showing stale
  // results until fresh ones land (no spinner flicker).
  useEffect(() => {
    let cancelled = false;
    listMaterials({
      material_type: type === "all" ? undefined : type,
      subject: subjectId ?? undefined,
      chapter: chapterId ?? undefined,
      search: search || undefined,
    })
      .then((p) => {
        if (cancelled) return;
        setData(p);
        setPage(1);
        setHasMore(p.next !== null);
        setError(false);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [type, subjectId, chapterId, search]);

  async function loadMore() {
    if (loadingMore) return;
    const requestedFiltersKey = filtersKey;
    setLoadingMore(true);
    try {
      const p = await listMaterials({
        material_type: type === "all" ? undefined : type,
        subject: subjectId ?? undefined,
        chapter: chapterId ?? undefined,
        search: search || undefined,
        page: page + 1,
      });
      if (filtersKeyRef.current !== requestedFiltersKey) return;
      setData((prev) =>
        prev ? { ...p, results: [...prev.results, ...p.results] } : p
      );
      setPage((x) => x + 1);
      setHasMore(p.next !== null);
    } catch {
      // Keep the loaded results — Load more stays put for a retry.
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <PageContainer>
      <div className="mb-5 flex items-center justify-between gap-3">
        <PageHeader icon={Library} title="Materials" />
        <div className="relative w-48 sm:w-64">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setError(false);
              setQuery(e.target.value);
            }}
            placeholder="Search materials…"
            className="h-9 w-full rounded-xl border border-line bg-surface-raised pl-8 pr-3 text-[13px] shadow-card outline-none transition-colors placeholder:text-ink-tertiary focus:border-accent"
          />
        </div>
      </div>

      {/* Type filter */}
      <SegmentedControl
        className="mb-4"
        options={FILTERS}
        value={type}
        onChange={(k) => {
          if (k === type) return;
          setLoading(true);
          setError(false);
          setType(k);
        }}
      />

      {/* Curriculum drill-down — subject chips → chapter chips. */}
      {subjects.length > 0 && (
        <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
          <ScopeChip
            label="All subjects"
            active={subjectId === null}
            onClick={() => pickSubject(null)}
          />
          {subjects.map((s) => (
            <ScopeChip
              key={s.id}
              label={s.name}
              active={subjectId === s.id}
              onClick={() => pickSubject(s.id)}
            />
          ))}
        </div>
      )}
      {subjectId !== null && chapters.length > 0 && (
        <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
          <ScopeChip
            label="All chapters"
            active={chapterId === null}
            onClick={() => pickChapter(null)}
          />
          {chapters.map((ch) => (
            <ScopeChip
              key={ch.id}
              label={`Ch ${ch.chapter_number} · ${ch.title}`}
              active={chapterId === ch.id}
              onClick={() => pickChapter(ch.id)}
            />
          ))}
        </div>
      )}
      <div className="mb-1" />

      {error ? (
        <p className="text-[14px] text-ink-tertiary">
          Couldn&apos;t load materials — check your connection and retry.
        </p>
      ) : loading || data === null ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <li key={i} className={cn(CARD_RAISED, "flex flex-col p-4")}>
              <div className="mb-2 flex items-center gap-1.5">
                <Skeleton className="h-5 w-16 rounded-md" />
                <Skeleton className="h-5 w-20 rounded-md" />
              </div>
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="mt-1 h-3 w-full" />
              <Skeleton className="mt-1 h-3 w-2/3" />
            </li>
          ))}
        </ul>
      ) : data.results.length === 0 ? (
        <EmptyState
          framed
          icon={Library}
          title="Nothing found"
          body={search ? `No materials match "${search}".` : "Try a different filter."}
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {data.results.map((m) => {
            const meta = TYPE_META[m.material_type];
            const href = m.external_url || m.file;
            // Watch only for actual videos — a NOTE that lives at an
            // external link (drive doc, webpage) is "Open", not Watch.
            const isVideo = m.material_type === "VIDEO";
            return (
              <li
                key={m.id}
                className={cn(CARD_RAISED, "group flex flex-col p-4")}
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
                    {m.program_title && (
                      <span className="rounded-md bg-surface px-1.5 py-0.5 text-[11px] font-medium text-ink-tertiary">
                        {m.program_title}
                      </span>
                    )}
                    {m.subject_title && (
                      <span className="rounded-md bg-surface px-1.5 py-0.5 text-[11px] font-medium text-ink-tertiary">
                        {m.subject_title}
                      </span>
                    )}
                    {m.chapter_title && (
                      <span className="rounded-md bg-surface px-1.5 py-0.5 text-[11px] font-medium text-ink-tertiary">
                        {m.chapter_title}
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
                    bookmarkId={m.bookmark_id}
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
                    ) : m.file ? (
                      <>
                        <Download size={13} /> Download
                      </>
                    ) : (
                      "Open"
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
    </PageContainer>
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
