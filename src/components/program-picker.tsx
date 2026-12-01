"use client";

import { useEffect, useState } from "react";
import { BookOpen, GraduationCap, Loader2, Stethoscope } from "lucide-react";
import {
  ApiError,
  createStudentProfile,
  Field as StudyField,
  listFields,
  listPrograms,
  Program,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD } from "@/lib/styles";
import { Select } from "@/components/select";
import { Skeleton } from "@/components/skeleton";

/** Field → program picker + profile creation. Shared by the register
 *  wizard's step 2 and the standalone /onboarding funnel for accounts
 *  that never picked (needs_onboarding). */
export function ProgramPicker({ onDone }: { onDone: () => void }) {
  // null = still loading, [] = fetch failed — an empty array is a
  // visible failure state, not a silent one.
  const [fields, setFields] = useState<StudyField[] | null>(null);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [fieldId, setFieldId] = useState<number | null>(null);
  const [programId, setProgramId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listFields()
      .then(setFields)
      .catch(() => setFields([]));
  }, []);

  useEffect(() => {
    if (!fieldId) return;
    listPrograms(fieldId, true)
      .then(setPrograms)
      .catch(() => {});
  }, [fieldId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!programId) {
      setError("Pick your program to continue.");
      return;
    }
    setBusy(true);
    try {
      await createStudentProfile({ program: programId });
      onDone();
    } catch (err) {
      if (err instanceof ApiError && err.status === 400 && err.body) {
        const body = err.body as Record<string, unknown>;
        setError(
          typeof body.detail === "string"
            ? body.detail
            : "Could not save your program. Try again."
        );
      } else {
        setError("Could not save your program. Try again.");
      }
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={cn(CARD, "p-6")}>
      <p className="text-[13px] font-medium text-ink-secondary">
        Field of study
      </p>
      <div className="mt-2 grid grid-cols-2 gap-3">
        {fields === null ? (
          <>
            <Skeleton className="h-[76px] rounded-xl" />
            <Skeleton className="h-[76px] rounded-xl" />
          </>
        ) : fields.length === 0 ? (
          <p className="col-span-2 py-4 text-center text-[13px] text-ink-secondary">
            Could not load fields — check your connection and reload.
          </p>
        ) : (
          fields.map((f) => {
            const Icon =
              f.name === "Medical"
                ? Stethoscope
                : f.name === "Engineering"
                  ? BookOpen
                  : GraduationCap;
            const active = fieldId === f.id;
            return (
              <button
                type="button"
                key={f.id}
                onClick={() => {
                  setFieldId(f.id);
                  setProgramId(null);
                  setPrograms([]);
                }}
                aria-pressed={active}
                className={`flex flex-col items-center gap-2 rounded-xl border p-4 text-[14px] font-medium transition-colors ${
                  active
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-line bg-background text-ink-secondary hover:border-accent/50 hover:text-ink"
                }`}
              >
                <Icon size={22} />
                {f.name}
              </button>
            );
          })
        )}
      </div>

      {fieldId !== null && (
        <label className="mt-4 block text-[13px] font-medium text-ink-secondary">
          Program
          <Select
            containerClassName="mt-1.5"
            options={programs.map((p) => ({
              value: p.id,
              label: p.name,
            }))}
            value={programId}
            onChange={setProgramId}
            placeholder="Select your program"
          />
        </label>
      )}

      {error && (
        <p className="mt-4 rounded-xl bg-danger-soft px-3 py-2.5 text-[13px] font-medium text-danger">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy || !programId}
        className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover disabled:opacity-60"
      >
        {busy && <Loader2 size={17} className="animate-spin" />}
        Start learning
      </button>
    </form>
  );
}
