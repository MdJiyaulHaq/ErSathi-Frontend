"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, logout } from "@/lib/api";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Note } from "@/components/form-bits";

/** Danger zone — delete account with a typed confirmation.
 *  Deliberately not a <Section>: the danger card has its own
 *  red-bordered chrome instead of the neutral icon tile. */
export function DangerSection({ username }: { username: string }) {
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function deleteAccount() {
    setBusy(true);
    try {
      await api.delete("/student-profiles/me/");
      await logout();
      router.replace("/login");
    } catch {
      setConfirmDelete(false);
      setNote({ ok: false, text: "Could not delete — try again." });
      setBusy(false);
    }
  }

  return (
    <>
      <section className="mt-6 rounded-2xl border border-danger/40 bg-surface p-5">
        <h2 className="text-[15px] font-semibold text-danger">Danger zone</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-ink-secondary">
          Deleting signs you out on every device. Sign back in within{" "}
          <strong className="font-medium text-ink">30 days</strong> and
          everything is restored — after that, your data is gone permanently.
        </p>
        <button
          onClick={() => setConfirmDelete(true)}
          disabled={busy}
          className="mt-4 h-10 rounded-xl border border-danger/50 px-4 text-[14px] font-medium text-danger transition-colors hover:bg-danger-soft disabled:opacity-50"
        >
          Delete account
        </button>
        {note && (
          <div className="mt-3">
            <Note ok={note.ok} text={note.text} />
          </div>
        )}
      </section>
      <ConfirmDialog
        open={confirmDelete}
        title="Delete your account?"
        message="You'll be signed out on every device. Sign back in within 30 days and everything is restored — after that it's gone permanently."
        confirmLabel="Delete account"
        requireText={username}
        busy={busy}
        onConfirm={deleteAccount}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
