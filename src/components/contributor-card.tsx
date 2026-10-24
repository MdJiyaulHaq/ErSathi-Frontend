"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, PenSquare } from "lucide-react";
import {
  adminUrl,
  ContributorProgramStatus,
  getContributorStatus,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD } from "@/lib/styles";

/** Contributor entry point — one card, three states.
 *  Contributor: "Contribute" links to the admin workspace (their drafts).
 *  Pending application: status note, no action.
 *  Incomplete profile: "Complete profile" → /profile (the gate requires it).
 *  Everyone else: nudge toward the settings apply flow.
 *  Renders nothing until status loads — avoids state flicker. */
export function ContributorCard() {
  const [s, setS] = useState<ContributorProgramStatus | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    getContributorStatus()
      .then(setS)
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded || !s) return null;

  const isContributor =
    s.is_contributor || s.is_verified_contributor || s.is_content_manager;
  const pending = s.applications.some(
    (a) => a.target_role === "contributor" && a.status === "pending"
  );
  // Only blocks people who would apply — contributors are already in.
  const needsProfile = !isContributor && !s.profile.complete;

  return (
    <section className={cn(CARD, "flex items-center gap-4 p-5")}>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
        <PenSquare size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-[15px] font-semibold tracking-tight">
          {isContributor
            ? pending
              ? "Contributor · pending verification"
              : "Contributor"
            : needsProfile
              ? "Finish your profile first"
              : pending
                ? "Application under review"
                : "Know this subject well?"}
        </h2>
        <p className="mt-0.5 truncate text-[13px] text-ink-secondary">
          {isContributor
            ? s.contribution_cap != null && s.contribution_cap > 0
              ? `Author questions in the workspace — ${s.contributions_today}/${s.contribution_cap} today`
              : "Author questions in the contributor workspace"
            : needsProfile
              ? `Contributors need a complete profile — add ${s.profile.missing
                  .join(", ")
                  .toLowerCase()}.`
              : pending
                ? "We'll notify you once a manager decides."
                : "Help grow the question bank — apply in settings."}
        </p>
      </div>
      {isContributor ? (
        <a
          href={adminUrl("/admin/questions/question/")}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-accent px-4 text-[14px] font-semibold text-accent-text transition-colors hover:bg-accent-hover"
        >
          Contribute
          <ArrowRight size={15} />
        </a>
      ) : needsProfile ? (
        <Link
          href="/profile"
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-accent px-4 text-[14px] font-semibold text-accent-text transition-colors hover:bg-accent-hover"
        >
          Complete profile
          <ArrowRight size={15} />
        </Link>
      ) : pending ? null : (
        <Link
          href="/settings#contributor"
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-background px-4 text-[14px] font-semibold text-ink transition-colors hover:border-accent/50"
        >
          Apply
          <ArrowRight size={15} />
        </Link>
      )}
    </section>
  );
}
