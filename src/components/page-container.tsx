import { ReactNode } from "react";

import { cn } from "@/lib/cn";

/**
 * The single source of truth for page content width.
 *
 * Every page renders inside this container — changing the standard
 * width here widens every page at once. Pages needing a different
 * measure pass `size` (settings = "wide"); narrow empty/confirmation
 * states use "narrow".
 */
const SIZES = {
  narrow: "max-w-lg",
  standard: "max-w-3xl",
  wide: "max-w-4xl",
} as const;

export function PageContainer({
  size = "standard",
  className,
  children,
}: {
  size?: keyof typeof SIZES;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("mx-auto", SIZES[size], className)}>{children}</div>
  );
}
