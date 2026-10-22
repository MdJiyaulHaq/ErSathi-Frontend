"use client";

import { cn } from "@/lib/cn";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  /** Danger (red) or neutral accent confirm button. Defaults to danger. */
  danger?: boolean;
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
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        className="absolute inset-0 bg-black/45 backdrop-blur-sm"
        onClick={onCancel}
        aria-label="Dismiss"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative w-full max-w-sm rounded-2xl border border-line bg-surface p-5 shadow-card"
      >
        <h3 className="text-[16px] font-semibold tracking-tight">{title}</h3>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-secondary">
          {message}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex h-10 items-center rounded-xl border border-line bg-background px-4 text-[14px] font-medium text-ink-secondary transition-colors hover:border-accent/50 hover:text-ink"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={cn(
              "inline-flex h-10 items-center rounded-xl px-4 text-[14px] font-semibold transition-colors",
              danger
                ? "bg-danger text-white hover:bg-danger/90"
                : "bg-accent text-accent-text hover:bg-accent-hover"
            )}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
