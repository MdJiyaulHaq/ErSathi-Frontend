import { cn } from "@/lib/cn";
import { CARD } from "@/lib/styles";
import type { LucideIcon } from "lucide-react";

/** One settings card — icon tile, title, hint, content. The `id`
    anchors the nav rail's scrollspy links. */
export function Section({
  icon: Icon,
  title,
  hint,
  id,
  children,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  id?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={cn(CARD, "scroll-mt-20 p-5")}>
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
          <Icon size={17} />
        </span>
        <div>
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <p className="text-[12px] text-ink-secondary">{hint}</p>
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}
