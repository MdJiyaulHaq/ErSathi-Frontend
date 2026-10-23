import { HTMLAttributes } from "react";

import { cn } from "@/lib/cn";

/**
 * Skeleton placeholder — a pulsing block in the content's shape.
 * Compose a few of these to mirror the layout being loaded instead
 * of a bare spinner (shadcn-style: shape lives at the call site).
 *
 * motion-safe: the pulse respects prefers-reduced-motion.
 */
export function Skeleton({
  className,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-lg bg-surface-raised motion-safe:animate-pulse",
        className
      )}
      {...rest}
    />
  );
}
