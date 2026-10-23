import { ReactNode } from "react";
import { LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";

/**
 * Centered empty state — icon + message inside the page's card tone.
 * `framed` wraps it in the raised card; unframed sits bare on the
 * page (used inside lists/sections that already have a surface).
 */
export function EmptyState({
  icon: Icon,
  title,
  body,
  framed = false,
  className,
  children,
}: {
  icon: LucideIcon;
  title: string;
  body?: string;
  framed?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "px-6 py-12 text-center",
        framed && "rounded-2xl bg-surface-raised shadow-card",
        className
      )}
    >
      <Icon size={28} className="mx-auto mb-3 text-ink-tertiary" />
      <p className="text-[15px] font-medium text-ink-secondary">{title}</p>
      {body && <p className="mt-1 text-[13px] text-ink-tertiary">{body}</p>}
      {children}
    </div>
  );
}
