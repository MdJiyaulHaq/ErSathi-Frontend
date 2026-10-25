"use client";

import { useEffect, useState } from "react";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { api, NotificationItem, Paginated } from "@/lib/api";
import { Note } from "@/components/form-bits";
import { Section } from "./section";

/** Notifications card — unread count + mark-all-read. */
export function NotificationsSection() {
  const [unread, setUnread] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    api
      .get<Paginated<NotificationItem>>("/notifications/")
      .then((r) => setUnread(r.results.filter((n) => !n.is_read).length))
      .catch(() => setUnread(null));
  }, []);

  async function markAllRead() {
    setBusy(true);
    try {
      await api.post("/notifications/mark_all_read/");
      setUnread(0);
      setNote({ ok: true, text: "All notifications read." });
    } catch {
      setNote({ ok: false, text: "Could not update." });
    }
    setBusy(false);
  }

  return (
    <Section
      id="notifications"
      icon={Bell}
      title="Notifications"
      hint="Unread updates and reminders"
    >
      <div className="flex items-center justify-between gap-4">
        <p className="text-[14px] text-ink-secondary">
          {unread === null ? (
            "Couldn't load notifications"
          ) : unread === 0 ? (
            "You're all caught up"
          ) : (
            <>
              <span className="font-semibold text-ink">{unread}</span> unread
              notification{unread === 1 ? "" : "s"}
            </>
          )}
        </p>
        <button
          type="button"
          onClick={markAllRead}
          disabled={busy || !unread}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-line bg-background px-4 text-[14px] font-medium text-ink-secondary transition-colors hover:border-accent/50 hover:text-ink disabled:opacity-50"
        >
          {busy ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <CheckCheck size={15} />
          )}
          Mark all read
        </button>
      </div>
      {note && <Note ok={note.ok} text={note.text} />}
    </Section>
  );
}
