import { cn } from "@/lib/cn";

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
