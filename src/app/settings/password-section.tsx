"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import { setPassword } from "@/lib/api";
import {
  CollapsibleEditor,
  FieldRow,
  FormActions,
  SummaryList,
} from "@/components/form-bits";
import { INPUT } from "@/lib/styles";
import { Section } from "./section";

/** Password change — collapsible editor, self-contained state. */
export function PasswordSection() {
  const [editing, setEditing] = useState(false);
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setNote(null);
    if (newPw !== confirmPw) {
      setNote({ ok: false, text: "New passwords don't match." });
      return;
    }
    if (newPw.length < 8) {
      setNote({ ok: false, text: "Password must be at least 8 characters." });
      return;
    }
    setBusy(true);
    try {
      await setPassword(currentPw, newPw);
      setCurrentPw("");
      setNewPw("");
      setConfirmPw("");
      setNote({ ok: true, text: "Password updated." });
      setEditing(false);
    } catch {
      setNote({
        ok: false,
        text: "Could not update — check your current password.",
      });
    }
    setBusy(false);
  }

  /** Collapse + discard — cancel restores saved state. */
  function cancel() {
    setCurrentPw("");
    setNewPw("");
    setConfirmPw("");
    setNote(null);
    setEditing(false);
  }

  return (
    <Section
      id="password"
      icon={Lock}
      title="Password"
      hint="Change your sign-in password"
    >
      <CollapsibleEditor
        editing={editing}
        onEdit={() => {
          setNote(null);
          setEditing(true);
        }}
        editLabel="Change Password"
        note={note}
        summary={
          <SummaryList rows={[{ label: "Password", value: "••••••••" }]} />
        }
      >
        <form onSubmit={savePassword} className="grid gap-3">
          <FieldRow label="Current password">
            <input
              type="password"
              value={currentPw}
              onChange={(e) => setCurrentPw(e.target.value)}
              autoComplete="current-password"
              required
              className={INPUT}
            />
          </FieldRow>
          <div className="grid gap-3 sm:grid-cols-2">
            <FieldRow label="New password">
              <input
                type="password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                autoComplete="new-password"
                required
                minLength={8}
                className={INPUT}
              />
            </FieldRow>
            <FieldRow label="Confirm new password">
              <input
                type="password"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                autoComplete="new-password"
                required
                className={INPUT}
              />
            </FieldRow>
          </div>
          <FormActions
            submitLabel="Update Password"
            busy={busy}
            onCancel={cancel}
            className="justify-self-start"
          />
        </form>
      </CollapsibleEditor>
    </Section>
  );
}
