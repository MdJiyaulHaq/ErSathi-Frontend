import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { BUTTON_OUTLINE, BUTTON_PRIMARY } from "@/lib/styles";

/** Labelled form row — keeps field + label spacing identical wherever
 *  forms render (settings sections, profile editor). */
export function FieldRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-[13px] font-medium text-ink-secondary">
      {label}
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

/** Inline success/error note shown after a save attempt. */
export function Note({ ok, text }: { ok: boolean; text: string }) {
  return (
    <p
      className={cn(
        "mt-3 rounded-xl px-3 py-2.5 text-[13px] font-medium",
        ok ? "bg-mint-soft text-mint-text" : "bg-danger-soft text-danger"
      )}
    >
      {text}
    </p>
  );
}

/** Read-only row list behind a collapsible editor — saved values
 *  stay visible so the section isn't a bare button; unset values
 *  render muted as 'Not set'. `wide` spans both grid columns. */
export function SummaryList({
  rows,
}: {
  rows: { label: string; value: string | null | undefined; wide?: boolean }[];
}) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {rows.map((r) => (
        <div key={r.label} className={r.wide ? "sm:col-span-2" : undefined}>
          <dt className="text-[12px] font-medium text-ink-tertiary">
            {r.label}
          </dt>
          <dd
            className={cn(
              "mt-0.5 text-[15px]",
              r.value?.trim() ? "text-ink" : "text-ink-tertiary"
            )}
          >
            {r.value?.trim() || "Not set"}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Submit + optional Cancel — one shared row for every save form so
 *  the spinner, buttons, and spacing stay identical. `className`
 *  carries layout (mt-4, sm:col-span-2, justify-self-start). */
export function FormActions({
  submitLabel,
  busy = false,
  disabled = false,
  onCancel,
  className,
}: {
  submitLabel: string;
  busy?: boolean;
  disabled?: boolean;
  onCancel?: () => void;
  className?: string;
}) {
  return (
    <div className={cn("flex gap-2", className)}>
      <button
        type="submit"
        disabled={busy || disabled}
        className={cn(
          BUTTON_PRIMARY,
          "h-11 gap-2 px-5 text-[15px] disabled:opacity-60"
        )}
      >
        {busy && <Loader2 size={16} className="animate-spin" />}
        {submitLabel}
      </button>
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className={cn(BUTTON_OUTLINE, "h-11 px-5 text-[15px]")}
        >
          Cancel
        </button>
      )}
    </div>
  );
}

/** Collapsible edit block — collapsed shows the summary + an edit
 *  button ('Edit Profile', 'Change password'); expanded renders
 *  children (the form, which owns its submit + cancel). The note
 *  lives outside the switch so save feedback survives the
 *  fold-back after a successful save. */
export function CollapsibleEditor({
  editing,
  onEdit,
  editLabel,
  note,
  summary,
  children,
}: {
  editing: boolean;
  onEdit: () => void;
  editLabel: string;
  note?: { ok: boolean; text: string } | null;
  summary: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      {note && (
        <div className="mb-3">
          <Note ok={note.ok} text={note.text} />
        </div>
      )}
      {editing ? (
        children
      ) : (
        <div>
          {summary}
          <button
            type="button"
            onClick={onEdit}
            className={cn(BUTTON_OUTLINE, "mt-4")}
          >
            {editLabel}
          </button>
        </div>
      )}
    </div>
  );
}
