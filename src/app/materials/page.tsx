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
    listChapters(subjectId)
      .then(setChapters)
      .catch(() => {});
  }, [subjectId]);

  function pickSubject(id: number | null) {
    if (id === subjectId) return;
    setLoading(true);
    setSubjectId(id);
    setChapterId(null);
    setChapters([]);
  }

  function pickChapter(id: number | null) {
    if (id === chapterId) return;
    setLoading(true);
    setChapterId(id);
  }

  // Reload whenever filters change. `loading` is raised by the
  // filter-click handler; the debounced search keeps showing stale
  // results until fresh ones land (no spinner flicker).
  useEffect(() => {
    listMaterials({
      material_type: type === "all" ? undefined : type,
      subject: subjectId ?? undefined,
      chapter: chapterId ?? undefined,
      search: search || undefined,
    })
      .then((p) => {
        setData(p);
        setPage(1);
        setHasMore(p.next !== null);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [type, subjectId, chapterId, search]);

  async function loadMore() {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const p = await listMaterials({
        material_type: type === "all" ? undefined : type,
        subject: subjectId ?? undefined,
        chapter: chapterId ?? undefined,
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
      <div className="mb-4 inline-flex rounded-xl bg-surface-raised p-1">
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
                ? "bg-accent-soft text-accent shadow-sm"
                : "text-ink-tertiary hover:text-ink"
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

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
