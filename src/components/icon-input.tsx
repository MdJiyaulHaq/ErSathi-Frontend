import { InputHTMLAttributes } from "react";
import { LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";

/**
 * Labeled input with a leading icon inside the bordered box — the
 * auth-form field pattern (login, register). Spreads standard input
 * props (type, value, onChange, autoComplete, required, placeholder…).
 */
export function IconInput({
  label,
  icon: Icon,
  className,
  ...props
}: {
  label: string;
  icon: LucideIcon;
  className?: string;
} & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label
      className={cn(
        "block text-[13px] font-medium text-ink-secondary",
        className
      )}
    >
      {label}
      <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-line bg-background px-3 transition-colors focus-within:border-accent">
        <Icon size={16} className="shrink-0 text-ink-tertiary" />
        <input
          className="h-11 w-full bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-tertiary"
          {...props}
        />
      </div>
    </label>
  );
}
