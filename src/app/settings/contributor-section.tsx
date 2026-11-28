"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Award, Loader2, PenSquare } from "lucide-react";
import {
  ApiError,
  applyForRole,
  ContributorProgramStatus,
  getContributorStatus,
} from "@/lib/api";
import { FieldRow, FormActions, Note } from "@/components/form-bits";
import { cn } from "@/lib/cn";
import { BUTTON_OUTLINE, BUTTON_PRIMARY, INPUT } from "@/lib/styles";
import { Section } from "./section";

/** Contributor program card — fetches its own status, walks the
 *  student → contributor → verified → Content Manager chain. */
export function ContributorSection() {
  const [contrib, setContrib] = useState<ContributorProgramStatus | null>(null);
  const [cmWhy, setCmWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState(false);
  const [statusRetry, setStatusRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getContributorStatus()
      .then((status) => {
        if (!cancelled) setContrib(status);
      })
      .catch(() => {
        if (!cancelled) {
          setContrib(null);
          setStatusError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setStatusLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [statusRetry]);

  /** Pull the first field error out of a DRF ValidationError body. */
  function apiErrText(err: unknown): string {
    if (err instanceof ApiError && err.body && typeof err.body === "object") {
      const body = err.body as Record<string, unknown>;
      const first = body.target_role ?? body.detail ?? Object.values(body)[0];
      if (Array.isArray(first)) return String(first[0]);
      if (typeof first === "string") return first;
    }
    return "Something went wrong — try again.";
  }

  async function applyContributor(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNote(null);
    try {
      await applyForRole({ target_role: "contributor" });
      setContrib(await getContributorStatus());
      setNote({
        ok: true,
        text: "You're a contributor — up to 10 questions a day while staff verify you.",
      });
    } catch (err) {
      setNote({ ok: false, text: apiErrText(err) });
    }
    setBusy(false);
  }

  async function requestCM(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNote(null);
    try {
      await applyForRole({
        target_role: "content_manager",
        motivation: cmWhy,
      });
      setCmWhy("");
      setContrib(await getContributorStatus());
      setNote({
        ok: true,
        text: "Request sent — an administrator will review it.",
      });
    } catch (err) {
      setNote({ ok: false, text: apiErrText(err) });
    }
    setBusy(false);
  }

  return (
    <Section
      id="contributor"
      icon={Award}
      title="Contributor program"
      hint="Author questions and grow toward Content Manager"
    >
      {statusLoading ? (
        <p className="text-[13px] text-ink-secondary">
          Loading contributor status…
        </p>
      ) : statusError ? (
        <div role="alert" className="text-[13px] text-danger">
          <p>Couldn&apos;t load contributor status.</p>
          <button
            type="button"
            onClick={() => {
              setStatusLoading(true);
              setStatusError(false);
              setStatusRetry((retry) => retry + 1);
            }}
            className="mt-2 font-semibold underline"
          >
            Try again
          </button>
        </div>
      ) : !contrib ? (
        <p className="text-[13px] text-ink-secondary">
          Couldn&apos;t load contributor status.
        </p>
      ) : (
        <div className="grid gap-4">
          {(() => {
            const contributorApp = contrib.applications.find(
              (a) => a.target_role === "contributor"
            );
            const cmApp = contrib.applications.find(
              (a) => a.target_role === "content_manager"
            );
            const rejectedContributor = contributorApp?.status === "rejected";
            return (
              <>
                {/* role chip + today's usage */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-1 text-[11px] font-semibold",
                      contrib.is_content_manager
                        ? "bg-accent-soft text-accent"
                        : contrib.is_verified_contributor
                          ? "bg-mint-soft text-mint-text"
                          : "border border-line text-ink-secondary"
                    )}
                  >
                    {contrib.is_content_manager
                      ? "Content Manager"
                      : contrib.is_verified_contributor
                        ? "Verified contributor"
                        : contrib.is_contributor
                          ? "Contributor · pending verification"
                          : "Student"}
                  </span>
                  {contrib.contribution_cap != null &&
                    contrib.contribution_cap > 0 && (
                      <span className="text-[12px] text-ink-secondary">
                        {contrib.contributions_today}/{contrib.contribution_cap}{" "}
                        contributions today
                      </span>
                    )}
                  {contrib.review_cap != null && (
                    <span className="text-[12px] text-ink-secondary">
                      {contrib.reviews_today}/{contrib.review_cap} reviews today
                    </span>
                  )}
                </div>

                {/* Approved → in-app workspace: review queue for
                    CMs, workspace link for contributors */}
                {(contrib.is_contributor ||
                  contrib.is_verified_contributor ||
                  contrib.is_content_manager) && (
                  <Link
                    href="/contribute"
                    className={cn(
                      BUTTON_PRIMARY,
                      "h-11 gap-2 justify-self-start px-5 text-[15px]"
                    )}
                  >
                    <PenSquare size={16} />
                    Contribute
                  </Link>
                )}

                {/* contributor decision feedback */}
                {contributorApp?.status === "pending" && (
                  <p className="text-[13px] text-ink-secondary">
                    Your application is pending — you can already author up to{" "}
                    {contrib.contribution_cap ?? 10} questions a day. Approval
                    raises the limit to 20.
                  </p>
                )}
                {rejectedContributor && (
                  <div className="rounded-xl bg-danger-soft px-3 py-2.5 text-[13px] text-danger">
                    Your contributor application was declined
                    {contributorApp.decision_note
                      ? `: ${contributorApp.decision_note}`
                      : "."}
                  </div>
                )}

                {/* student → apply (or reapply after rejection) */}
                {(!contrib.is_contributor || rejectedContributor) &&
                  (contrib.profile && !contrib.profile.complete ? (
                    <div className="rounded-xl border border-line bg-background px-4 py-3">
                      <p className="text-[13px] text-ink-secondary">
                        Contributors need a complete profile — add{" "}
                        {contrib.profile.missing.join(", ").toLowerCase()}.
                      </p>
                      <Link
                        href="#profile"
                        className={cn(BUTTON_PRIMARY, "mt-3")}
                      >
                        Complete your profile
                        <ArrowRight size={14} />
                      </Link>
                    </div>
                  ) : (
                    <form onSubmit={applyContributor}>
                      <p className="mb-3 text-[13px] text-ink-secondary">
                        Write question drafts for the bank. You can start right
                        away — staff verification raises your daily limit.
                      </p>
                      <FormActions
                        submitLabel={
                          rejectedContributor
                            ? "Apply again"
                            : "Become a contributor"
                        }
                        busy={busy}
                      />
                    </form>
                  ))}

                {/* verified → request Content Manager */}
                {contrib.is_verified_contributor &&
                  !contrib.is_content_manager &&
                  cmApp?.status !== "pending" && (
                    <form
                      onSubmit={requestCM}
                      className="grid gap-3 border-t border-line pt-4"
                    >
                      {cmApp?.status === "rejected" && (
                        <div className="rounded-xl bg-danger-soft px-3 py-2.5 text-[13px] text-danger">
                          Your Content Manager request was declined
                          {cmApp.decision_note
                            ? `: ${cmApp.decision_note}`
                            : "."}
                        </div>
                      )}
                      <p className="text-[13px] text-ink-secondary">
                        Content Managers review and publish contributor drafts —
                        up to {contrib.review_cap ?? 30} reviews a day. An
                        administrator decides your request.
                      </p>
                      <FieldRow label="Why you should review questions">
                        <textarea
                          value={cmWhy}
                          onChange={(e) => setCmWhy(e.target.value)}
                          rows={3}
                          required
                          placeholder="Experience, accuracy, time you can commit…"
                          className={cn(INPUT, "h-auto min-h-20 resize-y py-2.5")}
                        />
                      </FieldRow>
                      <button
                        type="submit"
                        disabled={busy}
                        className={cn(
                          BUTTON_OUTLINE,
                          "h-11 gap-2 justify-self-start px-5 text-[15px] disabled:opacity-60"
                        )}
                      >
                        {busy && (
                          <Loader2 size={16} className="animate-spin" />
                        )}
                        Request Content Manager
                      </button>
                    </form>
                  )}
                {cmApp?.status === "pending" && (
                  <p className="text-[13px] text-ink-secondary">
                    Your Content Manager request is with the administrators.
                  </p>
                )}

                {note && <Note ok={note.ok} text={note.text} />}
              </>
            );
          })()}
        </div>
      )}
    </Section>
  );
}
