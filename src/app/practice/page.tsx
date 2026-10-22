"use client";

import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleSlash,
  Layers,
  Loader2,
  RefreshCcw,
  Shuffle,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { AuthGate } from "@/components/auth-gate";
import {
  api,
  Chapter,
  getMyProfile,
  listChapters,
  listSubjects,
  practiceQuestions,
  Question,
  QuestionAttempt,
  StudentProfile,
  Subject,
} from "@/lib/api";
import { cn } from "@/lib/cn";

const LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

interface Result {
  attempt: QuestionAttempt;
  correctOptionId: number | null;
}

type Stage = "picker" | "subjects" | "chapters" | "session";
type PickMode = "subject" | "chapter";

interface Scope {
  subject?: number;
  chapter?: number;
  label: string;
}

function Practice() {
  const [stage, setStage] = useState<Stage>("picker");
  const [pickMode, setPickMode] = useState<PickMode>("subject");
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [subjects, setSubjects] = useState<Subject[] | null>(null);
  const [pickedSubject, setPickedSubject] = useState<Subject | null>(null);
  const [chapters, setChapters] = useState<Chapter[] | null>(null);
  const [scope, setScope] = useState<Scope>({ label: "Quick practice" });
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [score, setScore] = useState({ correct: 0, answered: 0 });
  const askedAt = useRef<number>(0);

  useEffect(() => {
    getMyProfile()
      .then(setProfile)
      .catch(() => setProfile(null))
      .finally(() => setProfileLoaded(true));
  }, []);

  function loadSubjects(nextMode: PickMode) {
    setPickMode(nextMode);
    setSubjects(null);
    setStage("subjects");
    listSubjects(profile?.program)
      .then(setSubjects)
      .catch(() => setSubjects([]));
  }

  function pickSubject(s: Subject) {
    if (pickMode === "subject") {
      startSession({ subject: s.id, label: s.name });
      return;
    }
    setPickedSubject(s);
    setChapters(null);
    setStage("chapters");
    listChapters(s.id)
      .then(setChapters)
      .catch(() => setChapters([]));
  }

  function startSession(nextScope: Scope) {
    setScope(nextScope);
    setQuestions(null);
    setIndex(0);
    setSelected(null);
    setResult(null);
    setScore({ correct: 0, answered: 0 });
    setStage("session");
    practiceQuestions({ count: 10, ...nextScope })
      .then(setQuestions)
      .catch(() => setQuestions([]));
  }

  // Stamp question timing when a session starts (index resets to 0).
  useEffect(() => {
    if (stage === "session" && index === 0) {
      askedAt.current = Date.now();
    }
  }, [stage, index]);

  const q = questions?.[index] ?? null;
  const done = questions !== null && index >= questions.length;

  async function submit() {
    if (!q || selected === null || submitting) return;
    setSubmitting(true);
    try {
      const attempt = await api.post<QuestionAttempt>(
        "/progress/question-attempts/",
        {
          question: q.id,
          selected_answer: selected,
          time_taken: Math.round((Date.now() - askedAt.current) / 1000),
        }
      );
      setResult({
        attempt,
        correctOptionId:
          q.options.find((o) => o.is_correct)?.id ?? null,
      });
      setScore((s) => ({
        answered: s.answered + 1,
        correct: s.correct + (attempt.is_correct ? 1 : 0),
      }));
    } catch {
      setResult(null);
    } finally {
      setSubmitting(false);
    }
  }

  function next() {
    setIndex((i) => i + 1);
    setSelected(null);
    setResult(null);
    askedAt.current = Date.now();
  }

  function restart() {
    startSession(scope); // fresh random draw in the same scope
  }

  function backToPicker() {
    setStage("picker");
    setQuestions(null);
    setIndex(0);
    setSelected(null);
    setResult(null);
    setScore({ correct: 0, answered: 0 });
  }

  /* ---- mode picker ---- */

  if (stage === "picker") {
    return (
      <div className="mx-auto max-w-2xl">
        <h1 className="text-[24px] font-semibold tracking-tight">Practice</h1>
        <p className="mt-1 text-[14px] text-ink-secondary">
          {profile
            ? `${profile.program_name} — 10 questions per session`
            : profileLoaded
              ? "Pick a mode — set your program in Profile for scoped sets"
              : "Loading your program…"}
        </p>
        <div className="mt-6 grid gap-3 md:grid-cols-3">
          <button
            onClick={() =>
              startSession({ label: "Quick practice" })
            }
            className="group rounded-2xl border border-line bg-surface p-5 text-left shadow-card transition-transform hover:-translate-y-0.5"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-accent-text">
              <Shuffle size={19} />
            </span>
            <p className="mt-3 text-[15px] font-semibold">Quick practice</p>
            <p className="mt-0.5 text-[12px] leading-snug text-ink-secondary">
              Random mix from your program&apos;s question bank
            </p>
          </button>
          <button
            onClick={() => loadSubjects("subject")}
            className="group rounded-2xl border border-line bg-surface p-5 text-left shadow-card transition-transform hover:-translate-y-0.5"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-mint-soft text-mint">
              <BookOpen size={19} />
            </span>
            <p className="mt-3 text-[15px] font-semibold">By subject</p>
            <p className="mt-0.5 text-[12px] leading-snug text-ink-secondary">
              Focus a whole subject — all its chapters
            </p>
          </button>
          <button
            onClick={() => loadSubjects("chapter")}
            className="group rounded-2xl border border-line bg-surface p-5 text-left shadow-card transition-transform hover:-translate-y-0.5"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-soft text-gold">
              <Layers size={19} />
            </span>
            <p className="mt-3 text-[15px] font-semibold">By chapter</p>
            <p className="mt-0.5 text-[12px] leading-snug text-ink-secondary">
              Drill down to one chapter&apos;s questions
            </p>
          </button>
        </div>
      </div>
    );
  }

  /* ---- subject pick (shared by subject-wise and chapter-wise) ---- */

  if (stage === "subjects") {
    return (
      <div className="mx-auto max-w-2xl">
        <button
          onClick={backToPicker}
          className="flex items-center gap-1 text-[13px] font-medium text-ink-secondary hover:text-ink"
        >
          <ChevronLeft size={16} />
          Modes
        </button>
        <h1 className="mt-3 text-[24px] font-semibold tracking-tight">
          {pickMode === "subject" ? "Pick a subject" : "Pick a subject first"}
        </h1>
        {subjects === null ? (
          <div className="mt-16 flex justify-center">
            <Loader2 size={24} className="animate-spin text-accent" />
          </div>
        ) : subjects.length === 0 ? (
          <p className="mt-8 text-[14px] text-ink-secondary">
            No subjects linked to your program yet.
          </p>
        ) : (
          <div className="mt-5 grid gap-2">
            {subjects.map((s) => (
              <button
                key={s.id}
                onClick={() => pickSubject(s)}
                className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3.5 text-left shadow-card transition-colors hover:border-accent/50"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-[11px] font-bold text-accent">
                  {s.code}
                </span>
                <span className="flex-1 text-[15px] font-medium">{s.name}</span>
                <ChevronRight size={16} className="text-ink-tertiary" />
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  /* ---- chapter pick (chapter-wise mode) ---- */

  if (stage === "chapters") {
    return (
      <div className="mx-auto max-w-2xl">
        <button
          onClick={() => loadSubjects("chapter")}
          className="flex items-center gap-1 text-[13px] font-medium text-ink-secondary hover:text-ink"
        >
          <ChevronLeft size={16} />
          Subjects
        </button>
        <h1 className="mt-3 text-[24px] font-semibold tracking-tight">
          Pick a chapter
        </h1>
        {chapters === null ? (
          <div className="mt-16 flex justify-center">
            <Loader2 size={24} className="animate-spin text-accent" />
          </div>
        ) : chapters.length === 0 ? (
          <p className="mt-8 text-[14px] text-ink-secondary">
            No chapters in this subject yet.
          </p>
        ) : (
          <div className="mt-5 grid gap-2">
            {chapters.map((c) => (
              <button
                key={c.id}
                onClick={() =>
                  startSession({
                    subject: pickedSubject?.id,
                    chapter: c.id,
                    label: `Chapter ${c.chapter_number}: ${c.title}`,
                  })
                }
                className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3.5 text-left shadow-card transition-colors hover:border-accent/50"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gold-soft text-[13px] font-bold text-gold">
                  {c.chapter_number}
                </span>
                <span className="flex-1 text-[15px] font-medium">{c.title}</span>
                <ChevronRight size={16} className="text-ink-tertiary" />
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  /* ---- loading / empty / finished states ---- */

  if (questions === null) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 size={26} className="animate-spin text-accent" />
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center">
        <CircleSlash size={32} className="text-ink-tertiary" />
        <p className="text-[15px] font-medium text-ink-secondary">
          No published questions under {scope.label} yet.
        </p>
        <button
          onClick={backToPicker}
          className="mt-1 text-[13px] font-medium text-accent hover:text-accent-hover"
        >
          Back to modes
        </button>
      </div>
    );
  }

  if (done) {
    const pct =
      score.answered > 0
          ? Math.round((score.correct / score.answered) * 100)
          : 0;
    return (
      <div className="mx-auto max-w-lg">
        <section className="rounded-3xl border border-line bg-surface p-8 text-center shadow-card">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-mint-soft">
            <CheckCircle2 size={30} className="text-mint" />
          </div>
          <h1 className="mt-4 text-[24px] font-semibold tracking-tight">
            Session complete
          </h1>
          <p className="mt-1 text-[15px] text-ink-secondary">
            {score.correct} of {score.answered} correct ({pct}%)
          </p>
          <div className="mt-6 flex items-center justify-center gap-2">
            <button
              onClick={restart}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover"
            >
              <RefreshCcw size={16} />
              Practice again
            </button>
            <button
              onClick={backToPicker}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-line bg-background px-5 text-[15px] font-semibold text-ink-secondary transition-colors hover:border-accent/50 hover:text-ink"
            >
              <ChevronLeft size={16} />
              Change mode
            </button>
          </div>
        </section>
      </div>
    );
  }

  /* ---- question card ---- */

  return (
    <div className="mx-auto max-w-2xl">
      {/* Session header */}
      <div className="mb-4 flex items-center justify-between text-[13px] font-medium text-ink-secondary">
        <span className="truncate">
          {scope.label} · {index + 1} of {questions.length}
        </span>
        <span className="shrink-0 rounded-full bg-mint-soft px-2.5 py-1 text-mint-text">
          {score.correct} correct
        </span>
      </div>
      <div className="mb-5 h-1.5 overflow-hidden rounded-full bg-surface-raised">
        <div
          className="h-full rounded-full bg-accent transition-all"
          style={{
            width: `${(index / questions.length) * 100}%`,
          }}
        />
      </div>

      <section className="rounded-2xl border border-line bg-surface p-6 shadow-card">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-accent">
            {q!.difficulty}
          </span>
          <span className="text-[12px] font-medium text-ink-tertiary">
            {q!.marks} mark{q!.marks === 1 ? "" : "s"}
          </span>
        </div>

        <h2 className="mt-4 text-[18px] font-medium leading-relaxed tracking-tight">
          {q!.text}
        </h2>

        {/* Options */}
        <div className="mt-5 flex flex-col gap-2.5">
          {q!.options.map((o, i) => {
            const isPicked = selected === o.id;
            const revealed = result !== null;
            const isRight = revealed && o.id === result.correctOptionId;
            const isWrongPick = revealed && isPicked && !isRight;
            return (
              <button
                key={o.id}
                disabled={revealed}
                onClick={() => setSelected(o.id)}
                className={cn(
                  "flex items-center gap-3 rounded-xl border px-4 py-3.5 text-left text-[15px] transition-all",
                  !revealed && isPicked
                    ? "border-accent bg-accent-soft"
                    : "border-line bg-background hover:border-accent/50",
                  isRight && "border-mint bg-mint-soft",
                  isWrongPick && "border-danger bg-danger-soft"
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold",
                    isRight
                      ? "bg-mint text-white"
                      : isWrongPick
                        ? "bg-danger text-white"
                        : isPicked
                          ? "bg-accent text-accent-text"
                          : "bg-surface-raised text-ink-secondary"
                  )}
                >
                  {isRight ? (
                    <CheckCircle2 size={15} />
                  ) : isWrongPick ? (
                    <XCircle size={15} />
                  ) : (
                    LETTERS[i] ?? i + 1
                  )}
                </span>
                <span className="flex-1">{o.text}</span>
              </button>
            );
          })}
        </div>

        {/* Explanation after submit */}
        {result && (
          <div
            className={cn(
              "mt-5 rounded-xl px-4 py-3.5 text-[14px] leading-relaxed",
              result.attempt.is_correct
                ? "bg-mint-soft text-ink"
                : "bg-danger-soft text-ink"
            )}
          >
            <p className="font-semibold">
              {result.attempt.is_correct ? "Correct" : "Incorrect"}
            </p>
            {q!.explanation && (
              <p className="mt-1 text-ink-secondary">{q!.explanation}</p>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="mt-6 flex justify-end gap-2">
          {!result ? (
            <button
              onClick={submit}
              disabled={selected === null || submitting}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-6 text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              {submitting && <Loader2 size={16} className="animate-spin" />}
              Submit
            </button>
          ) : (
            <button
              onClick={next}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-accent px-6 text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover"
            >
              {index + 1 === questions.length ? "Finish" : "Next"}
              <ChevronRight size={17} />
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

export default function PracticePage() {
  return (
    <AuthGate>
      <AppShell>
        <Practice />
      </AppShell>
    </AuthGate>
  );
}
