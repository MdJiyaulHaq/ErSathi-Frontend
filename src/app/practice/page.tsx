"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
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
import { PageContainer } from "@/components/page-container";
import { Skeleton } from "@/components/skeleton";
import { EmptyState } from "@/components/empty-state";
import { AuthGate } from "@/components/auth-gate";
import {
  api,
  Chapter,
  getChapter,
  getMyProfile,
  getQuestion,
  listChapters,
  listSubjects,
  practiceQuestions,
  Question,
  QuestionAttempt,
  StudentProfile,
  Subject,
} from "@/lib/api";
import { BookmarkButton } from "@/components/bookmark-button";
import { cn } from "@/lib/cn";
import { CARD } from "@/lib/styles";

const LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

interface Result {
  attempt: QuestionAttempt;
  correctOptionId: number | null;
}

interface HistoryItem {
  question: Question;
  pickedId: number;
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
  const [error, setError] = useState<string | null>(null);
  const [score, setScore] = useState({ correct: 0, answered: 0 });
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const askedAt = useRef<number>(0);
  // Synchronous submit lock — `submitting` is state, so a fast double
  // click can pass the guard before the disabled render lands. The
  // backend has no unique constraint on attempts; the ref closes it.
  const submitLock = useRef(false);
  // Default to instant feedback if the profile is missing/not yet loaded.
  const instant = profile?.show_feedback_immediately ?? true;

  const searchParams = useSearchParams();
  const deepLink = useRef<string | null>(null);

  useEffect(() => {
    getMyProfile()
      .then(setProfile)
      .catch(() => setProfile(null))
      .finally(() => setProfileLoaded(true));
  }, []);

  // Deep links: ?question=N reviews one question (bookmark click-through);
  // ?chapter=N jumps straight into a chapter session.
  useEffect(() => {
    const questionParam = searchParams.get("question");
    if (questionParam) {
      if (deepLink.current === `q:${questionParam}`) return;
      deepLink.current = `q:${questionParam}`;
      getQuestion(Number(questionParam))
        .then((question) => {
          setScope({ label: "Bookmarked question" });
          setQuestions([question]);
          setIndex(0);
          setSelected(null);
          setResult(null);
          setScore({ correct: 0, answered: 0 });
          setHistory([]);
          setStage("session");
        })
        .catch(() => setStage("picker"));
      return;
    }

    const chapterParam = searchParams.get("chapter");
    if (!chapterParam || deepLink.current === chapterParam) return;
    deepLink.current = chapterParam;
    getChapter(Number(chapterParam))
      .then((c) =>
        startSession({
          subject: c.subject,
          chapter: c.id,
          label: `Chapter ${c.chapter_number}: ${c.title}`,
        })
      )
      .catch(() => setStage("picker"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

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
    setError(null);
    setScore({ correct: 0, answered: 0 });
    setHistory([]);
    setStage("session");
    practiceQuestions({
      count: profile?.practice_question_count ?? 10,
      ...nextScope,
    })
      .then(setQuestions)
      .catch(() => setQuestions([]));
  }

  const q = questions?.[index] ?? null;
  const done = questions !== null && index >= questions.length;

  // Start the per-question clock when a question actually renders —
  // session entry predates the draw, so timing must wait for `q`,
  // not the stage. `next()` relies on this too: index → new q → stamp.
  useEffect(() => {
    if (q) askedAt.current = Date.now();
  }, [q]);

  async function submit() {
    if (!q || selected === null || submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const attempt = await api.post<QuestionAttempt>(
        "/progress/question-attempts/",
        {
          question: q.id,
          selected_answer: selected,
          time_taken: Math.round((Date.now() - askedAt.current) / 1000),
        }
      );
      setHistory((h) => [
        ...h,
        {
          question: q,
          pickedId: selected,
          attempt,
          correctOptionId: attempt.correct_option,
        },
      ]);
      if (instant) {
        setResult({
          attempt,
          correctOptionId: attempt.correct_option,
        });
      } else {
        // End-of-set mode — no reveal; straight to the next question.
        next();
      }
      setScore((s) => ({
        answered: s.answered + 1,
        correct: s.correct + (attempt.is_correct ? 1 : 0),
      }));
    } catch {
      setError("Couldn't record that answer — try again.");
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  function next() {
    setIndex((i) => i + 1);
    setSelected(null);
    setResult(null);
    // askedAt is stamped by the question-render effect.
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
    setHistory([]);
  }

  /* ---- mode picker ---- */

  if (stage === "picker") {
    return (
      <PageContainer>
        <h1 className="text-[24px] font-semibold tracking-tight">Practice</h1>
        <p className="mt-1 text-[14px] text-ink-secondary">
          {profile
            ? `${profile.program_name} — ${profile.practice_question_count ?? 10} questions per session`
            : profileLoaded
              ? "Pick a mode — set your program in Profile for scoped sets"
              : "Loading your program…"}
        </p>
        <div className="mt-6 grid gap-3 md:grid-cols-3">
          <button
            onClick={() =>
              startSession({ label: "Quick practice" })
            }
            className={cn(CARD, "group p-5 text-left transition-transform hover:-translate-y-0.5")}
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
            className={cn(CARD, "group p-5 text-left transition-transform hover:-translate-y-0.5")}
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
            className={cn(CARD, "group p-5 text-left transition-transform hover:-translate-y-0.5")}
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
      </PageContainer>
    );
  }

  /* ---- subject pick (shared by subject-wise and chapter-wise) ---- */

  if (stage === "subjects") {
    return (
      <PageContainer>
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
          <div className="mt-5 grid gap-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3.5 shadow-card"
              >
                <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="h-4 w-4 shrink-0" />
              </div>
            ))}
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
      </PageContainer>
    );
  }

  /* ---- chapter pick (chapter-wise mode) ---- */

  if (stage === "chapters") {
    return (
      <PageContainer>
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
          <div className="mt-5 grid gap-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3.5 shadow-card"
              >
                <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="h-4 w-4 shrink-0" />
              </div>
            ))}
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
      </PageContainer>
    );
  }

  /* ---- loading / empty / finished states ---- */

  if (questions === null) {
    return (
      <PageContainer>
        <div className={cn(CARD, "p-6")}>
          <Skeleton className="h-3 w-1/4" />
          <Skeleton className="mt-3 h-5 w-full" />
          <Skeleton className="mt-2 h-5 w-2/3" />
          <div className="mt-6 space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-12 rounded-xl" />
            ))}
          </div>
        </div>
      </PageContainer>
    );
  }

  if (questions.length === 0) {
    return (
      <EmptyState
        icon={CircleSlash}
        title={`No published questions under ${scope.label} yet.`}
        className="flex min-h-[50vh] flex-col items-center justify-center"
      >
        <button
          onClick={backToPicker}
          className="mt-3 text-[13px] font-medium text-accent hover:text-accent-hover"
        >
          Back to modes
        </button>
      </EmptyState>
    );
  }

  if (done) {
    const pct =
      score.answered > 0
          ? Math.round((score.correct / score.answered) * 100)
          : 0;
    return (
      <PageContainer size="narrow">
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

        {/* Per-question review — the "results at the end" payoff. */}
        {history.length > 0 && (
          <section className={cn(CARD, "mt-4 p-5")}>
            <h2 className="text-[15px] font-semibold">Review</h2>
            <div className="mt-3 flex flex-col gap-2.5">
              {history.map((h, i) => {
                const picked = h.question.options.find(
                  (o) => o.id === h.pickedId
                );
                const correct = h.question.options.find(
                  (o) => o.id === h.correctOptionId
                );
                const right = h.attempt.is_correct;
                return (
                  <div
                    key={h.attempt.id}
                    className={cn(
                      "rounded-xl border px-4 py-3",
                      right
                        ? "border-mint/40 bg-mint-soft/40"
                        : "border-danger/40 bg-danger-soft/40"
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={cn(
                          "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                          right
                            ? "bg-mint text-white"
                            : "bg-danger text-white"
                        )}
                      >
                        {right ? (
                          <CheckCircle2 size={12} />
                        ) : (
                          <XCircle size={12} />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-medium leading-snug">
                          <span className="text-ink-tertiary">{i + 1}.</span>{" "}
                          {h.question.text}
                        </p>
                        <p className="mt-1 text-[13px] text-ink-secondary">
                          Your answer:{" "}
                          <span
                            className={cn(
                              "font-medium",
                              right ? "text-mint-text" : "text-danger"
                            )}
                          >
                            {picked?.text ?? "—"}
                          </span>
                          {!right && correct && (
                            <>
                              {" · "}
                              Correct:{" "}
                              <span className="font-medium text-mint-text">
                                {correct.text}
                              </span>
                            </>
                          )}
                        </p>
                        {h.question.explanation && (
                          <p className="mt-1 text-[12px] leading-relaxed text-ink-tertiary">
                            {h.question.explanation}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </PageContainer>
    );
  }

  /* ---- question card ---- */

  return (
    <PageContainer>
      {/* Session header */}
      <div className="mb-4 flex items-center justify-between text-[13px] font-medium text-ink-secondary">
        <span className="truncate">
          {scope.label} · {index + 1} of {questions.length}
        </span>
        <span className="flex shrink-0 items-center gap-3">
          <span className="rounded-full bg-mint-soft px-2.5 py-1 text-mint-text">
            {score.correct} correct
          </span>
          {/* Answers already posted server-side — leaving just exits the UI. */}
          <button
            onClick={backToPicker}
            className="text-ink-tertiary transition-colors hover:text-ink"
          >
            Exit
          </button>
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

      <section className={cn(CARD, "p-6")}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-accent">
              {q!.difficulty}
            </span>
            <span className="text-[12px] font-medium text-ink-tertiary">
              {q!.marks} mark{q!.marks === 1 ? "" : "s"}
            </span>
          </div>
          <BookmarkButton model="question" objectId={q!.id} />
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

        {error && (
          <p className="mt-4 text-[13px] font-medium text-danger">{error}</p>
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
    </PageContainer>
  );
}

export default function PracticePage() {
  return (
    <AuthGate>
      <AppShell>
        <Suspense
          fallback={
            <PageContainer>
              <div className={cn(CARD, "p-6")}>
                <Skeleton className="h-5 w-1/3" />
                <div className="mt-5 grid gap-2">
                  {[0, 1, 2].map((i) => (
                    <Skeleton key={i} className="h-14 rounded-xl" />
                  ))}
                </div>
              </div>
            </PageContainer>
          }
        >
          <Practice />
        </Suspense>
      </AppShell>
    </AuthGate>
  );
}
