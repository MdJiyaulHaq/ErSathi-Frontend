"use client";

import { useEffect, useState } from "react";
import { Flag, Loader2 } from "lucide-react";
import {
  ApiError,
  createFlag,
  firstError,
  getMyFlag,
  FLAG_REASONS,
  type FlagReason,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD, INPUT } from "@/lib/styles";
import { Select } from "@/components/select";

/** Report/flag a question for moderation. Fetches the caller's flag on
 *  mount — or trusts the `reported` prop when the caller bulk-fetched
 *  flag state (lists with many cards would otherwise fire one request
 *  per card). A reported question renders filled and is not
 *  re-reportable (the API enforces one flag per user per question
 *  anyway). Reports from 3 distinct users put the question in the
 *  staff review queue. */
export function ReportButton({
  questionId,
  reported: reportedProp,
  className,
}: {
  questionId: number;
  /** Caller-known reported state — pass when flags were bulk-fetched. */
  reported?: boolean;
  className?: string;
}) {
  const [reported, setReported] = useState(reportedProp ?? false);
  const [loaded, setLoaded] = useState(reportedProp !== undefined);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<FlagReason | null>(null);
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);

  // Fresh form every time the dialog opens — same pattern as
  // ConfirmDialog (adjust state during render, no extra cycle).
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setReason(null);
      setDetail("");
      setError(null);
    }
  }

  useEffect(() => {
    if (reportedProp !== undefined) return; // caller supplies the state
    let cancelled = false;
    getMyFlag(questionId)
      .then((f) => {
        if (!cancelled) setReported(f !== null);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [questionId, reportedProp]);

  async function submit() {
    if (busy || !reason) return;
    setBusy(true);
    setError(null);
    try {
      await createFlag(questionId, reason, detail.trim());
      setReported(true);
      setOpen(false);
    } catch (e) {
      setError(
        e instanceof ApiError
          ? firstError(e.body)
          : "Couldn't submit the report. Try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => !reported && setOpen(true)}
        disabled={!loaded}
        aria-label={reported ? "Reported" : "Report a problem"}
        aria-pressed={reported}
        title={reported ? "Reported" : "Report a problem"}
        className={cn(
          "rounded-full p-2 transition-colors disabled:opacity-50",
          reported
            ? "cursor-default text-danger"
            : "text-ink-tertiary hover:bg-danger-soft hover:text-danger",
          className
        )}
      >
        <Flag size={18} fill={reported ? "currentColor" : "none"} />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            className="absolute inset-0 bg-black/45 backdrop-blur-sm"
            onClick={() => setOpen(false)}
            disabled={busy}
            aria-label="Dismiss"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Report this question"
            className={cn(CARD, "relative w-full max-w-sm p-5")}
          >
            <h3 className="text-[16px] font-semibold tracking-tight">
              Report this question
            </h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-secondary">
              Reports from 3 different users send this question for staff
              review. Reports confirmed correct earn points.
            </p>

            <div className="mt-4">
              <Select<FlagReason>
                options={FLAG_REASONS}
                value={reason}
                onChange={setReason}
                placeholder="What is wrong?"
                searchable={false}
                ariaLabel="Report reason"
                disabled={busy}
              />
            </div>

            <textarea
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              placeholder="Optional details — what is the correct answer, where is the typo, etc."
              rows={3}
              disabled={busy}
              className={cn(INPUT, "mt-3 resize-none")}
            />

            {error && (
              <p className="mt-2 text-[13px] font-medium text-danger">{error}</p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={busy}
                className="inline-flex h-10 items-center rounded-xl border border-line bg-background px-4 text-[14px] font-medium text-ink-secondary transition-colors hover:border-accent/50 hover:text-ink disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={busy || !reason}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-danger px-4 text-[14px] font-semibold text-white transition-colors hover:bg-danger/90 disabled:opacity-50"
              >
                {busy && <Loader2 size={14} className="animate-spin" />}
                Submit report
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
