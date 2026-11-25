"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronLeft,
  ClipboardList,
  ExternalLink,
  Inbox,
  Loader2,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { PageContainer } from "@/components/page-container";
import { Skeleton } from "@/components/skeleton";
import { EmptyState } from "@/components/empty-state";
import { AuthGate } from "@/components/auth-gate";
import {
  adminUrl,
  ApiError,
  ContributorProgramStatus,
  firstError,
  getContributorStatus,
  listQuestions,
  Question,
  reviewQuestion,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { LETTERS } from "@/lib/letters";
import { CARD } from "@/lib/styles";

/** Load one bounded FIFO batch; fetch the next batch only when this one is decided. */
async function fetchReviewBatch(): Promise<Question[]> {
  const page = await listQuestions({
    status: "in_review",
    ordering: "created_at",
    pageSize: 100,
    page: 1,
  });
  return page.results;
}

/** Content Manager review queue — the in-app replacement for the
 *  admin approval workflow. Queue is FIFO; each item is a full
 *  review card with the correct option highlighted. */
function Contribute() {
  const [status, setStatus] = useState<ContributorProgramStatus | null>(null);
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [statusError, setStatusError] = useState(false);
  const [statusReload, setStatusReload] = useState(0);
  const [queue, setQueue] = useState<Question[] | null>(null);
  const [queueError, setQueueError] = useState(false);
  const [queueReload, setQueueReload] = useState(0);
  const [index, setIndex] = useState(0);
  const [comment, setComment] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Queue gating follows review rights (privileged), not the CM
  // badge — an admin who isn't in the CM group still decides.
  const canReview = status?.can_review ?? false;
  const isContributor = status?.is_contributor ?? false;
  const q = queue?.[index] ?? null;

  /* ---------- data ---------- */

  useEffect(() => {
    getContributorStatus()
      .then((s) => {
        setStatus(s);
        setStatusError(false);
      })
      // Surface the failure — falling back to null would render
      // "Contributor access needed" for a reviewer whose status call
      // merely failed.
      .catch(() => setStatusError(true))
      .finally(() => setStatusLoaded(true));
  }, [statusReload]);

  useEffect(() => {
    if (!canReview) return;
    // Load only the first FIFO batch; more are fetched after this batch
    // is decided, so "Queue clear" always follows a fresh page-one check.
    fetchReviewBatch()
      .then((batch) => {
        setQueue(batch);
        setQueueError(false);
      })
      // Keep the failure visible — an empty queue on error would
      // tell the reviewer there's nothing to do.
      .catch(() => setQueueError(true));
  }, [canReview, queueReload]);

  /* ---------- decisions ---------- */

  async function decide(decision: "approved" | "rejected") {
    const currentQueue = queue;
    const currentQuestion = currentQueue?.[index];
    if (!currentQueue || !currentQuestion || busy) return;
    if (decision === "rejected" && !comment.trim()) {
      setError("A comment is required when rejecting.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await reviewQuestion(currentQuestion.id, {
        decision,
        comment: comment.trim() || undefined,
      });
      const remaining = currentQueue.filter(
        (item) => item.id !== currentQuestion.id
      );
      if (remaining.length > 0) {
        setQueue(remaining);
        setIndex((i) => Math.min(i, remaining.length - 1));
      } else {
        setQueue(null);
        setQueueError(false);
        setIndex(0);
        try {
          setQueue(await fetchReviewBatch());
        } catch {
          setQueueError(true);
        }
      }
      setComment("");
      setRejecting(false);
      // The review counter moved server-side — resync the meter.
      getContributorStatus()
        .then(setStatus)
        .catch(() => {});
    } catch (e) {
      setError(
        firstError(
          e instanceof ApiError ? e.body : null,
          "Couldn't record the decision — try again."
        )
      );
    } finally {
      setBusy(false);
    }
  }

  function goTo(next: number) {
    if (!queue) return;
    setIndex(Math.min(Math.max(next, 0), queue.length - 1));
    setComment("");
    setRejecting(false);
    setError(null);
  }

  /* ---- loading ---- */

  if (!statusLoaded) {
    return (
      <PageContainer>
        <div className={cn(CARD, "p-6")}>
          <Skeleton className="h-3 w-1/4" />
          <Skeleton className="mt-3 h-5 w-full" />
          <Skeleton className="mt-2 h-5 w-2/3" />
          <div className="mt-6 space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-12 rounded-xl" />
            ))}
          </div>
        </div>
      </PageContainer>
    );
  }

  /* ---- status fetch failed ---- */

  if (statusError) {
    return (
      <PageContainer>
        <div className={cn(CARD, "p-6 text-center")}>
          <p className="text-[14px] text-ink-secondary">
            Couldn&apos;t load contributor status — check your connection.
          </p>
          <button
            onClick={() => setStatusReload((k) => k + 1)}
            className="mt-3 text-[13px] font-medium text-accent hover:text-accent-hover"
          >
            Try again
          </button>
        </div>
      </PageContainer>
    );
  }

  /* ---- not a contributor yet ---- */

  if (!isContributor && !canReview) {
    return (
      <PageContainer>
        <EmptyState
          icon={ClipboardList}
          title="Contributor access needed"
          body="Contributors author question drafts; Content Managers review them. Apply from Settings to join the program."
          className="flex min-h-[50vh] flex-col items-center justify-center"
        >
          <Link
            href="/settings#contributor"
            className="mt-3 text-[13px] font-medium text-accent hover:text-accent-hover"
          >
            Go to Settings
          </Link>
        </EmptyState>
      </PageContainer>
    );
  }

  /* ---- contributor (can't review) — authoring stays in admin ---- */

  if (!canReview) {
    return (
      <PageContainer>
        <h1 className="text-[24px] font-semibold tracking-tight">Contribute</h1>
        <p className="mt-1 text-[14px] text-ink-secondary">
          {status?.contribution_cap != null &&
            `${status.contributions_today}/${status.contribution_cap} contributions today · `}
          Draft authoring and your submission status live in the staff
          workspace.
        </p>
        <a
          href={adminUrl("/admin/questions/question/")}
          className={cn(
            CARD,
            "group mt-6 flex items-center justify-between p-5 transition-transform hover:-translate-y-0.5"
          )}
        >
          <span>
            <span className="text-[15px] font-semibold">
              Open the workspace
            </span>
            <span className="mt-0.5 block text-[12px] text-ink-secondary">
              Create drafts, track your submissions, respond to reviews
            </span>
          </span>
          <ExternalLink
            size={16}
            className="text-ink-tertiary transition-colors group-hover:text-accent"
          />
        </a>
      </PageContainer>
    );
  }

  /* ---- privileged: review queue ---- */

  if (queueError) {
    return (
      <PageContainer>
        <div className={cn(CARD, "p-6 text-center")}>
          <p className="text-[14px] text-ink-secondary">
            Couldn&apos;t load the review queue — check your connection.
          </p>
          <button
            onClick={() => {
              setQueue(null);
              setQueueError(false);
              setQueueReload((k) => k + 1);
            }}
            className="mt-3 text-[13px] font-medium text-accent hover:text-accent-hover"
          >
            Try again
          </button>
        </div>
      </PageContainer>
    );
  }

  if (queue === null) {
    return (
      <PageContainer>
        <div className={cn(CARD, "p-6")}>
          <Skeleton className="h-3 w-1/4" />
          <Skeleton className="mt-3 h-5 w-full" />
          <Skeleton className="mt-2 h-5 w-2/3" />
          <div className="mt-6 space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-12 rounded-xl" />
            ))}
          </div>
        </div>
      </PageContainer>
    );
  }

  if (queue.length === 0) {
    return (
      <PageContainer>
        <EmptyState
          icon={Inbox}
          title="Queue clear"
          body="No questions waiting for review."
          className="flex min-h-[50vh] flex-col items-center justify-center"
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      {/* Queue header */}
      <div className="mb-4 flex items-center justify-between text-[13px] font-medium text-ink-secondary">
        <span>
          Review queue · {index + 1} of {queue?.length}
        </span>
        {status?.review_cap != null && (
          <span className="shrink-0 rounded-full bg-gold-soft px-2.5 py-1 text-gold">
            {status.reviews_today}/{status.review_cap} reviews today
          </span>
        )}
      </div>

      {/* Queue nav — same pill pattern as the exam runner */}
      <div className="mb-5 flex flex-wrap gap-1.5">
        {queue?.map((item, i) => (
          <button
            key={item.id}
            onClick={() => goTo(i)}
            aria-label={`Question ${i + 1}`}
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-lg text-[12px] font-semibold transition-colors",
              i === index
                ? "bg-accent text-accent-text"
                : "bg-surface-raised text-ink-secondary hover:bg-line"
            )}
          >
            {i + 1}
          </button>
        ))}
      </div>

      {q && (
        <section className={cn(CARD, "p-6")}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-accent">
                {q.difficulty}
              </span>
              <span className="text-[12px] font-medium text-ink-tertiary">
                {q.marks} mark{q.marks === 1 ? "" : "s"}
                {q.chapter_number != null &&
                  ` · Ch. ${q.chapter_number}${
                    q.chapter_title ? ` ${q.chapter_title}` : ""
                  }`}
              </span>
            </div>
            <span className="text-[12px] text-ink-tertiary">
              by {q.created_by_username ?? "unknown"}
            </span>
          </div>

          <h2 className="mt-4 text-[18px] font-medium leading-relaxed tracking-tight">
            {q.text}
          </h2>

          {/* Options — CMs see the key (is_correct is privileged). */}
          <div className="mt-5 flex flex-col gap-2.5">
            {q.options.map((o, i) => (
              <div
                key={o.id}
                className={cn(
                  "flex items-center gap-3 rounded-xl border px-4 py-3.5 text-[15px]",
                  o.is_correct
                    ? "border-mint bg-mint-soft"
                    : "border-line bg-background"
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold",
                    o.is_correct
                      ? "bg-mint text-white"
                      : "bg-surface-raised text-ink-secondary"
                  )}
                >
                  {o.is_correct ? <CheckCircle2 size={15} /> : LETTERS[i] ?? i + 1}
                </span>
                <span className="flex-1">{o.text}</span>
              </div>
            ))}
          </div>

          {q.explanation && (
            <div className="mt-5 rounded-xl bg-surface-raised px-4 py-3.5 text-[14px] leading-relaxed text-ink-secondary">
              <p className="font-semibold text-ink">Explanation</p>
              <p className="mt-1">{q.explanation}</p>
            </div>
          )}

          {error && (
            <p className="mt-4 text-[13px] font-medium text-danger">{error}</p>
          )}

          {/* Reject needs a comment — it goes back to the author. */}
          {rejecting && (
            <div className="mt-5">
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={3}
                autoFocus
                placeholder="Why is this rejected? The author sees this."
                className="w-full rounded-xl border border-line bg-background px-4 py-3 text-[14px] outline-none transition-colors focus:border-accent"
              />
            </div>
          )}

          <div className="mt-6 flex items-center justify-between gap-2">
            <button
              onClick={() => goTo(index - 1)}
              disabled={index === 0}
              className="inline-flex h-10 items-center gap-1 rounded-xl border border-line px-4 text-[13px] font-medium text-ink-secondary transition-colors hover:text-ink disabled:opacity-40"
            >
              <ChevronLeft size={15} />
              Prev
            </button>
            <div className="flex gap-2">
              {rejecting ? (
                <>
                  <button
                    onClick={() => {
                      setRejecting(false);
                      setComment("");
                      setError(null);
                    }}
                    disabled={busy}
                    className="inline-flex h-11 items-center rounded-xl border border-line px-5 text-[15px] font-semibold text-ink-secondary transition-colors hover:text-ink disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => decide("rejected")}
                    disabled={busy || !comment.trim()}
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-danger px-6 text-[15px] font-semibold text-white transition-colors hover:opacity-90 disabled:opacity-50"
                  >
                    {busy && <Loader2 size={16} className="animate-spin" />}
                    Reject
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => setRejecting(true)}
                    disabled={busy}
                    className="inline-flex h-11 items-center gap-2 rounded-xl border border-danger/40 bg-danger-soft px-5 text-[15px] font-semibold text-danger transition-colors hover:border-danger disabled:opacity-50"
                  >
                    <XCircle size={16} />
                    Reject
                  </button>
                  <button
                    onClick={() => decide("approved")}
                    disabled={busy}
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-6 text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover disabled:opacity-50"
                  >
                    {busy && <Loader2 size={16} className="animate-spin" />}
                    Approve & publish
                  </button>
                </>
              )}
            </div>
          </div>
        </section>
      )}
    </PageContainer>
  );
}

export default function ContributePage() {
  return (
    <AuthGate>
      <AppShell>
        <Contribute />
      </AppShell>
    </AuthGate>
  );
}
