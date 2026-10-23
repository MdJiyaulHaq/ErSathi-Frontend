"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { CARD, INPUT } from "@/lib/styles";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  /** Danger (red) confirm button. Defaults to danger.
      Danger dialogs reverse the usual order — the destructive
      action sits left, Cancel right — so a reflexive click on
      the primary position can't trigger it. */
  danger?: boolean;
  /** When set, confirm stays disabled until the user types this
      exact string — friction proving the action is deliberate. */
  requireText?: string;
  /** Disables both actions and spins the confirm button while
      the action is in flight. */
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Centered confirmation modal — backdrop scrim, Cancel / Confirm actions. */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  danger = true,
  requireText,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [typed, setTyped] = useState("");
  const [wasOpen, setWasOpen] = useState(open);

  // Fresh input every time the dialog opens — adjusts state during
  // render rather than in an effect, so no extra render cycle.
  if (open !== wasOpen) {
    setWasOpen(open);
    setTyped("");
  }

  if (!open) return null;

  const confirmed = !requireText || typed === requireText;

  const cancelButton = (
    <button
      type="button"
      onClick={onCancel}
      disabled={busy}
      className="inline-flex h-10 items-center rounded-xl border border-line bg-background px-4 text-[14px] font-medium text-ink-secondary transition-colors hover:border-accent/50 hover:text-ink disabled:opacity-50"
    >
      Cancel
    </button>
  );

  const confirmButton = (
    <button
      type="button"
      onClick={onConfirm}
      disabled={busy || !confirmed}
      className={cn(
        "inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-[14px] font-semibold transition-colors disabled:opacity-50",
        danger
          ? "bg-danger text-white hover:bg-danger/90"
          : "bg-accent text-accent-text hover:bg-accent-hover"
      )}
    >
      {busy && <Loader2 size={14} className="animate-spin" />}
      {confirmLabel}
    </button>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        className="absolute inset-0 bg-black/45 backdrop-blur-sm"
        onClick={onCancel}
        disabled={busy}
        aria-label="Dismiss"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(CARD, "relative w-full max-w-sm p-5")}
      >
        <h3 className="text-[16px] font-semibold tracking-tight">{title}</h3>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-secondary">
          {message}
        </p>
        {requireText && (
          <label className="mt-4 block text-[13px] font-medium text-ink-secondary">
            Type{" "}
            <span className="rounded-md bg-surface-raised px-1.5 py-0.5 font-mono text-[12px] font-semibold text-ink">
              {requireText}
            </span>{" "}
            to confirm
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoFocus
              className={cn(INPUT, "mt-1.5")}
            />
          </label>
        )}
        <div className="mt-5 flex justify-end gap-2">
          {danger ? (
            <>
              {confirmButton}
              {cancelButton}
            </>
          ) : (
            <>
              {cancelButton}
              {confirmButton}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
