import { LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";

/**
 * The standard page heading — 24px title + leading 22px icon.
 * Icon defaults to accent; pass iconClassName for themed accents
 * (e.g. text-gold on the leaderboard trophy).
 */
export function PageHeader({
  icon: Icon,
  title,
  iconClassName = "text-accent",
  className,
}: {
  icon: LucideIcon;
  title: string;
  iconClassName?: string;
  className?: string;
}) {
  return (
    <h1
      className={cn(
        "flex items-center gap-2.5 text-[24px] font-semibold tracking-tight",
        className
      )}
    >
      <Icon size={22} className={iconClassName} />
      {title}
    </h1>
  );
}
