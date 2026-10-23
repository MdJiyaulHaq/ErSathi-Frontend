import { Loader2 } from "lucide-react";

import { cn } from "@/lib/cn";

/**
 * Centered loading spinner. `full` = fills the page's content area
 * (min-h-50vh); default centers within a section block (py-16).
 */
export function Loading({
  size = 24,
  full = false,
  className,
}: {
  size?: number;
  full?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex justify-center",
        full ? "min-h-[50vh] items-center" : "py-16",
        className
      )}
    >
      <Loader2 size={size} className="animate-spin text-accent" />
    </div>
  );
}
