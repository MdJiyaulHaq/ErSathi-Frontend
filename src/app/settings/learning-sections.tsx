"use client";

import { useEffect, useState } from "react";
import { BookOpen, CheckCircle2, GraduationCap, Stethoscope, Zap } from "lucide-react";
import {
  createStudentProfile,
  Field as StudyField,
  getMyProfile,
  listFields,
  listPrograms,
  Program,
  StudentProfile,
  updateMyProfile,
} from "@/lib/api";
import { Select } from "@/components/select";
import {
  CollapsibleEditor,
  FieldRow,
  FormActions,
  SummaryList,
} from "@/components/form-bits";
import { cn } from "@/lib/cn";
import { Section } from "./section";

type Note = { key: "stream" | "prefs"; ok: boolean; text: string };

/** The "Learning" group — study stream + practice preferences.
 *  Both cards save to the student profile, so they share the
 *  program picker state and one keyed note/busy pair. */
export function LearningSections({
  profile,
  setProfile,
}: {
  profile: StudentProfile | null;
  setProfile: (p: StudentProfile | null) => void;
}) {
  // stream
  const [fields, setFields] = useState<StudyField[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [fieldId, setFieldId] = useState<number | null>(null);
  // Lazy-seeded from the profile prop — stable at mount (the page
  // only renders children once loaded), and saves keep this in sync.
  const [programId, setProgramId] = useState<number | null>(
    profile?.program ?? null
  );
  const [streamEditing, setStreamEditing] = useState(false);

  // prefs — same lazy seeding
  const [instant, setInstant] = useState(
    profile?.show_feedback_immediately ?? true
  );
  const [sessionLen, setSessionLen] = useState(
    profile?.practice_question_count ?? 10
  );
  const [prefsEditing, setPrefsEditing] = useState(false);

  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<Note | null>(null);

  useEffect(() => {
    listFields()
      .then(setFields)
      .catch(() => {});
  }, []);

  // Derive the selected field once programs load for the saved program.
  useEffect(() => {
    if (profile && fieldId === null) {
      listPrograms()
        .then((all) => {
          const cur = all.find((p) => p.id === profile.program);
          if (cur) setFieldId(cur.field);
        })
        .catch(() => {});
    }
  }, [profile, fieldId]);

  useEffect(() => {
    if (!fieldId) return;
    listPrograms(fieldId)
      .then(setPrograms)
      .catch(() => setPrograms([]));
  }, [fieldId]);

  async function saveStream(e: React.FormEvent) {
    e.preventDefault();
    if (!programId) return;
    setBusy("stream");
    setNote(null);
    try {
      if (profile) {
        const updated = await updateMyProfile({ program: programId });
        setProfile(updated);
      } else {
        await createStudentProfile({ program: programId });
        setProfile(await getMyProfile());
      }
      setNote({ key: "stream", ok: true, text: "Study stream updated." });
      setStreamEditing(false);
    } catch {
      setNote({ key: "stream", ok: false, text: "Could not update stream." });
    }
    setBusy(null);
  }

  function cancelStream() {
    // fieldId=null re-derives the saved field via the lazy effect.
    setFieldId(null);
    setProgramId(profile?.program ?? null);
    setNote(null);
    setStreamEditing(false);
  }

  async function savePrefs(e: React.FormEvent) {
    e.preventDefault();
    setBusy("prefs");
    setNote(null);
    try {
      if (!profile) {
        if (!programId) {
          setNote({
            key: "prefs",
            ok: false,
            text: "Pick your study stream first.",
          });
          setBusy(null);
          return;
        }
        await createStudentProfile({ program: programId });
      }
      const updated = await updateMyProfile({
        show_feedback_immediately: instant,
        practice_question_count: sessionLen,
      });
      setProfile(updated);
      setNote({ key: "prefs", ok: true, text: "Preference saved." });
      setPrefsEditing(false);
    } catch {
      setNote({ key: "prefs", ok: false, text: "Could not save preference." });
    }
    setBusy(null);
  }

  function cancelPrefs() {
    setInstant(profile?.show_feedback_immediately ?? true);
    setSessionLen(profile?.practice_question_count ?? 10);
    setNote(null);
    setPrefsEditing(false);
  }

  return (
    <>
      {/* ---- Study stream ---- */}
      <Section
        id="stream"
        icon={BookOpen}
        title="Study stream"
        hint="Subjects and chapters shown to you"
      >
        <CollapsibleEditor
          editing={streamEditing}
          onEdit={() => {
            setNote(null);
            setStreamEditing(true);
          }}
          editLabel="Change stream"
          note={note?.key === "stream" ? note : null}
          summary={
            <SummaryList
              rows={[
                { label: "Field", value: profile?.field_name },
                { label: "Program", value: profile?.program_name },
              ]}
            />
          }
        >
          <form onSubmit={saveStream}>
            <div className="grid grid-cols-2 gap-3">
              {fields.map((f) => {
                const Icon =
                  f.name === "Medical"
                    ? Stethoscope
                    : f.name === "Engineering"
                      ? GraduationCap
                      : BookOpen;
                const active = fieldId === f.id;
                return (
                  <button
                    type="button"
                    key={f.id}
                    onClick={() => {
                      setFieldId(f.id);
                      setProgramId(null);
                    }}
                    aria-pressed={active}
                    className={cn(
                      "flex flex-col items-center gap-1.5 rounded-xl border p-3.5 text-[14px] font-medium transition-colors",
                      active
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-line bg-background text-ink-secondary hover:border-accent/50 hover:text-ink"
                    )}
                  >
                    <Icon size={20} />
                    {f.name}
                  </button>
                );
              })}
            </div>
            {fieldId !== null && (
              <div className="mt-3">
                <FieldRow label="Program">
                  <Select
                    options={programs.map((p) => ({
                      value: p.id,
                      label: p.name,
                    }))}
                    value={programId}
                    onChange={setProgramId}
                    placeholder="Select your program"
                  />
                </FieldRow>
              </div>
            )}
            <FormActions
              submitLabel="Update stream"
              busy={busy === "stream"}
              disabled={!programId}
              onCancel={cancelStream}
              className="mt-4"
            />
          </form>
        </CollapsibleEditor>
      </Section>

      {/* ---- Practice ---- */}
      <Section
        id="practice"
        icon={Zap}
        title="Practice"
        hint="How sessions draw and grade questions"
      >
        <CollapsibleEditor
          editing={prefsEditing}
          onEdit={() => {
            setNote(null);
            setPrefsEditing(true);
          }}
          editLabel="Edit preferences"
          note={note?.key === "prefs" ? note : null}
          summary={
            <SummaryList
              rows={[
                {
                  label: "Feedback",
                  value: instant ? "Instant feedback" : "Results at the end",
                },
                {
                  label: "Questions per session",
                  value: String(sessionLen),
                },
              ]}
            />
          }
        >
          <form onSubmit={savePrefs}>
            <div className="grid gap-2">
              {[
                {
                  value: true,
                  title: "Instant feedback",
                  hint: "See the correct answer right after each question",
                },
                {
                  value: false,
                  title: "Results at the end",
                  hint: "Answer all questions, then review the scorecard",
                },
              ].map((opt) => (
                <button
                  type="button"
                  key={String(opt.value)}
                  onClick={() => setInstant(opt.value)}
                  aria-pressed={instant === opt.value}
                  className={cn(
                    "flex items-start gap-3 rounded-xl border px-4 py-3.5 text-left transition-colors",
                    instant === opt.value
                      ? "border-accent bg-accent-soft"
                      : "border-line bg-background hover:border-accent/50"
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2",
                      instant === opt.value
                        ? "border-accent bg-accent text-accent-text"
                        : "border-line bg-surface"
                    )}
                  >
                    {instant === opt.value && <CheckCircle2 size={12} />}
                  </span>
                  <span>
                    <span className="block text-[14px] font-semibold">
                      {opt.title}
                    </span>
                    <span className="block text-[12px] text-ink-secondary">
                      {opt.hint}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-4 mb-2 text-[13px] font-medium text-ink-secondary">
              Questions per session
            </p>
            <div className="flex flex-wrap gap-2">
              {[5, 10, 15, 20, 25].map((n) => (
                <button
                  type="button"
                  key={n}
                  onClick={() => setSessionLen(n)}
                  aria-pressed={sessionLen === n}
                  className={cn(
                    "h-9 min-w-11 rounded-lg border px-3 text-[14px] font-semibold transition-colors",
                    sessionLen === n
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-line bg-background text-ink-secondary hover:border-accent/50 hover:text-ink"
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
            <FormActions
              submitLabel="Update preferences"
              busy={busy === "prefs"}
              onCancel={cancelPrefs}
              className="mt-4"
            />
          </form>
        </CollapsibleEditor>
      </Section>
    </>
  );
}
