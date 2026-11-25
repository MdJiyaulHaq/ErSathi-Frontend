"use client";

import { BookOpen, Layers, Shuffle } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PageContainer } from "@/components/page-container";
import { cn } from "@/lib/cn";
import { CARD } from "@/lib/styles";
import type { StudentProfile } from "@/lib/api";
import { SessionHistory } from "./session-history";

function ModeCard({
  icon: Icon,
  title,
  hint,
  tone,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  /** Tailwind classes for the icon well. */
  tone: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        CARD,
        "group p-5 text-left transition-transform hover:-translate-y-0.5"
      )}
    >
      <span
        className={cn(
          "flex h-10 w-10 items-center justify-center rounded-xl",
          tone
        )}
      >
        <Icon size={19} />
      </span>
      <p className="mt-3 text-[15px] font-semibold">{title}</p>
      <p className="mt-0.5 text-[12px] leading-snug text-ink-secondary">
        {hint}
      </p>
    </button>
  );
}

/** Stage 1 — the three session modes (quick draw, by subject, by chapter). */
export function ModePicker({
  profile,
  profileLoaded,
  error,
  onRetryError,
  onQuick,
  onBySubject,
  onByChapter,
}: {
  profile: StudentProfile | null;
  profileLoaded: boolean;
  error: string | null;
  onRetryError: () => void;
  onQuick: () => void;
  onBySubject: () => void;
  onByChapter: () => void;
}) {
  return (
    <PageContainer>
      <h1 className="text-[24px] font-semibold tracking-tight">Practice</h1>
      <p className="mt-1 text-[14px] text-ink-secondary">
        {profile
          ? `${profile.program_name} — ${profile.practice_question_count ?? 10} questions per session`
          : profileLoaded
            ? "Pick a mode — set your program in Profile for scoped sets"
            : "Loading your program…"}
      </p>
      {error && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3"
        >
          <p className="text-[13px] text-ink">{error}</p>
          <button
            onClick={onRetryError}
            className="text-[13px] font-medium text-accent hover:text-accent-hover"
          >
            Try again
          </button>
        </div>
      )}
      <div className="mt-6 grid gap-3 md:grid-cols-3">
        <ModeCard
          icon={Shuffle}
          title="Quick practice"
          hint="Random mix from your program's question bank"
          tone="bg-accent text-accent-text"
          onClick={onQuick}
        />
        <ModeCard
          icon={BookOpen}
          title="By subject"
          hint="Focus a whole subject — all its chapters"
          tone="bg-mint-soft text-mint"
          onClick={onBySubject}
        />
        <ModeCard
          icon={Layers}
          title="By chapter"
          hint="Drill down to one chapter's questions"
          tone="bg-gold-soft text-gold"
          onClick={onByChapter}
        />
      </div>
      <SessionHistory />
    </PageContainer>
  );
}
