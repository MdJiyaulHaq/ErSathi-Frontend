import { cn } from "@/lib/cn";

/** Person avatar — image when a URL exists, initials bubble otherwise.
 *  `className` carries the shared box (size, shape, ring, shrink) and
 *  applies to both branches; `fallbackClassName` styles the initials
 *  bubble only (bg, text size/color, font weight). */
export function Avatar({
  src,
  initials,
  className,
  fallbackClassName,
}: {
  src?: string | null;
  initials: string;
  className?: string;
  fallbackClassName?: string;
}) {
  if (src) {
    return (
      // <img> over next/image — avatar hosts are runtime-configured
      // (media URL), not known at build time.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" className={cn("object-cover", className)} />
    );
  }
  return (
    <span
      className={cn(
        "flex items-center justify-center",
        className,
        fallbackClassName
      )}
    >
      {initials}
    </span>
  );
}
