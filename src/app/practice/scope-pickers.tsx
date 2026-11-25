"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { PageContainer } from "@/components/page-container";
import { Skeleton } from "@/components/skeleton";
import type { Chapter, Subject } from "@/lib/api";
import type { PickMode } from "./types";

/** Shared skeleton rows for the subject/chapter pick lists. */
function ListSkeleton({ rows }: { rows: number }) {
  return (
    <div className="mt-5 grid gap-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3.5 shadow-card"
        >
          <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-4 shrink-0" />
        </div>
      ))}
    </div>
  );
}

/** Stage 2 — pick a subject (shared by by-subject and by-chapter modes). */
export function SubjectPicker({
  pickMode,
  subjects,
  error,
  onRetry,
  onBack,
  onPick,
}: {
  pickMode: PickMode;
  subjects: Subject[] | null;
  error: string | null;
  onRetry: () => void;
  onBack: () => void;
  onPick: (s: Subject) => void;
}) {
  return (
    <PageContainer>
      <button
        onClick={onBack}
        className="flex items-center gap-1 text-[13px] font-medium text-ink-secondary hover:text-ink"
      >
        <ChevronLeft size={16} />
        Modes
      </button>
      <h1 className="mt-3 text-[24px] font-semibold tracking-tight">
        {pickMode === "subject" ? "Pick a subject" : "Pick a subject first"}
      </h1>
      {error ? (
        <div role="alert" className="mt-8 rounded-xl border border-danger/30 bg-danger-soft p-4">
          <p className="text-[14px] text-ink">{error}</p>
          <button
            onClick={onRetry}
            className="mt-3 text-[13px] font-medium text-accent hover:text-accent-hover"
          >
            Try again
          </button>
        </div>
      ) : subjects === null ? (
        <ListSkeleton rows={4} />
      ) : subjects.length === 0 ? (
        <p className="mt-8 text-[14px] text-ink-secondary">
          No subjects linked to your program yet.
        </p>
      ) : (
        <div className="mt-5 grid gap-2">
          {subjects.map((s) => (
            <button
              key={s.id}
              onClick={() => onPick(s)}
              className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3.5 text-left shadow-card transition-colors hover:border-accent/50"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-[11px] font-bold text-accent">
                {s.code}
              </span>
              <span className="flex-1 text-[15px] font-medium">{s.name}</span>
              <ChevronRight size={16} className="text-ink-tertiary" />
            </button>
          ))}
        </div>
      )}
    </PageContainer>
  );
}

/** Stage 3 — pick a chapter inside the chosen subject (by-chapter mode). */
export function ChapterPicker({
  chapters,
  error,
  onRetry,
  onBack,
  onPick,
}: {
  chapters: Chapter[] | null;
  error: string | null;
  onRetry: () => void;
  onBack: () => void;
  onPick: (c: Chapter) => void;
}) {
  return (
    <PageContainer>
      <button
        onClick={onBack}
        className="flex items-center gap-1 text-[13px] font-medium text-ink-secondary hover:text-ink"
      >
        <ChevronLeft size={16} />
        Subjects
      </button>
      <h1 className="mt-3 text-[24px] font-semibold tracking-tight">
        Pick a chapter
      </h1>
      {error ? (
        <div role="alert" className="mt-8 rounded-xl border border-danger/30 bg-danger-soft p-4">
          <p className="text-[14px] text-ink">{error}</p>
          <button
            onClick={onRetry}
            className="mt-3 text-[13px] font-medium text-accent hover:text-accent-hover"
          >
            Try again
          </button>
        </div>
      ) : chapters === null ? (
        <ListSkeleton rows={5} />
      ) : chapters.length === 0 ? (
        <p className="mt-8 text-[14px] text-ink-secondary">
          No chapters in this subject yet.
        </p>
      ) : (
        <div className="mt-5 grid gap-2">
          {chapters.map((c) => (
            <button
              key={c.id}
              onClick={() => onPick(c)}
              className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3.5 text-left shadow-card transition-colors hover:border-accent/50"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gold-soft text-[13px] font-bold text-gold">
                {c.chapter_number}
              </span>
              <span className="flex-1 text-[15px] font-medium">{c.title}</span>
              <ChevronRight size={16} className="text-ink-tertiary" />
            </button>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
