"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import {
  api,
  NotificationItem,
  Paginated,
} from "@/lib/api";
import { cn } from "@/lib/cn";

function timeAgo(iso: string) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  function refreshCount() {
    api
      .get<{ unread: number }>("/notifications/unread_count/")
      .then((r) => setUnread(r.unread))
      .catch(() => {});
  }

  useEffect(refreshCount, []);

  /* close on outside click / Escape */
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      setItems(null);
      api
        .get<Paginated<NotificationItem>>("/notifications/?page_size=15")
        .then((p) => setItems(p.results))
        .catch(() => setItems([]));
    }
  }

  async function open_item(n: NotificationItem) {
    if (!n.is_read) {
      api.post(`/notifications/${n.id}/mark_read/`).catch(() => {});
      setItems(
        (prev) =>
          prev?.map((i) => (i.id === n.id ? { ...i, is_read: true } : i)) ??
          prev
      );
      setUnread((u) => Math.max(0, u - 1));
    }
    setOpen(false);
    if (n.link) router.push(n.link as Parameters<typeof router.push>[0]);
  }

  async function markAll() {
    await api.post("/notifications/mark_all_read/").catch(() => {});
    setItems((prev) => prev?.map((i) => ({ ...i, is_read: true })) ?? prev);
    setUnread(0);
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label="Notifications"
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink"
      >
        <Bell size={19} />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-11 z-30 w-80 overflow-hidden rounded-2xl border border-line bg-surface shadow-raised">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="text-[14px] font-semibold">Notifications</span>
            <button
              onClick={markAll}
              className="flex items-center gap-1 text-[12px] font-medium text-accent hover:text-accent-hover"
            >
              <CheckCheck size={14} />
              Mark all read
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto">
            {items === null ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 size={20} className="animate-spin text-accent" />
              </div>
            ) : items.length === 0 ? (
              <p className="px-4 py-10 text-center text-[13px] text-ink-tertiary">
                You&apos;re all caught up
              </p>
            ) : (
              <ul>
                {items.map((n) => (
                  <li key={n.id}>
                    <button
                      onClick={() => open_item(n)}
                      className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-raised"
                    >
                      <span
                        className={cn(
                          "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                          n.is_read ? "bg-transparent" : "bg-accent"
                        )}
                      />
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            "block truncate text-[13px] leading-snug",
                            n.is_read
                              ? "text-ink-secondary"
                              : "font-medium text-ink"
                          )}
                        >
                          {n.message}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-ink-tertiary">
                          {n.type} · {timeAgo(n.created_at)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
