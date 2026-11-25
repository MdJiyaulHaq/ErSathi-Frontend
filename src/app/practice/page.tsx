"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { CircleSlash } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { PageContainer } from "@/components/page-container";
import { Skeleton } from "@/components/skeleton";
import { EmptyState } from "@/components/empty-state";
import { AuthGate } from "@/components/auth-gate";
import {
  abandonPracticeSession,
  api,
  createPracticeSession,
  finishPracticeSession,
  getChapter,
  getMyProfile,
  getQuestion,
  listChapters,
  listSubjects,
  practiceQuestions,
  type Chapter,
  type Question,
  type QuestionAttempt,
  type StudentProfile,
  type Subject,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD } from "@/lib/styles";
import { ModePicker } from "./mode-picker";
import { ChapterPicker, SubjectPicker } from "./scope-pickers";
import { QuestionCard } from "./question-card";
import { SessionSummary } from "./session-summary";
import type { HistoryItem, PickMode, Result, Scope, Stage } from "./types";

/** Session skeleton while the question set loads. */
function SessionSkeleton({
  error,
  onRetry,
  onCancel,
}: {
  error: string | null;
  onRetry: () => void;
  onCancel: () => void;
}) {
  return (
    <PageContainer>
      <button
        onClick={onCancel}
        className="mb-4 text-[13px] font-medium text-ink-secondary hover:text-ink"
      >
        Back to modes
      </button>
      {error ? (
        <div role="alert" className={cn(CARD, "p-6")}>
          <p className="text-[14px] text-ink-secondary">{error}</p>
          <button
            onClick={onRetry}
            className="mt-3 text-[13px] font-medium text-accent hover:text-accent-hover"
          >
            Try again
          </button>
        </div>
      ) : (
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
      )}
    </PageContainer>
  );
}

function Practice() {
  const [stage, setStage] = useState<Stage>("picker");
  const [pickMode, setPickMode] = useState<PickMode>("subject");
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [subjects, setSubjects] = useState<Subject[] | null>(null);
  const [pickedSubject, setPickedSubject] = useState<Subject | null>(null);
  const [chapters, setChapters] = useState<Chapter[] | null>(null);
  const [scopeError, setScopeError] = useState<string | null>(null);
  const [pickerMessage, setPickerMessage] = useState<string | null>(null);
  const [scope, setScope] = useState<Scope>({ label: "Quick practice" });
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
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
  const sessionRequestRef = useRef(0);
  const pickerRequestRef = useRef(0);
  // PracticeSession lifecycle — resolves to the session id, or null
  // if creation failed (the sitting still runs sessionless). Ref not
  // state: it's a payload token, never rendered.
  const sessionPromiseRef = useRef<Promise<string | null> | null>(null);
  // Default to instant feedback if the profile is missing/not yet loaded.
  const instant = profile?.show_feedback_immediately ?? true;

  const searchParams = useSearchParams();
  const deepLink = useRef<string | null>(null);
  const [deepLinkRetry, setDeepLinkRetry] = useState(0);

  useEffect(() => {
    getMyProfile()
      .then(setProfile)
      .catch(() => setProfile(null))
      .finally(() => setProfileLoaded(true));
  }, []);

  useEffect(
    () => () => {
      sessionRequestRef.current += 1;
      pickerRequestRef.current += 1;
      deepLink.current = null;
      const pending = sessionPromiseRef.current;
      sessionPromiseRef.current = null;
      pending
        ?.then((id) => (id ? abandonPracticeSession(id) : undefined))
        .catch(() => {});
    },
    []
  );

  /** Consume the pending session promise, then finish or abandon it.
   *  Consumption makes this idempotent — a completed sitting can't
   *  also be abandoned by a later exit. */
  function endSession(abandon: boolean) {
    const pending = sessionPromiseRef.current;
    sessionPromiseRef.current = null;
    if (!pending) return;
    pending
      .then((id) => {
        if (!id) return;
        return abandon
          ? abandonPracticeSession(id)
          : finishPracticeSession(id);
      })
      .catch(() => {});
  }

  /** Enter the session loading state immediately — skeleton until
   *  questions land. Shared by startSession and both deep links. */
  function resetSession(nextScope: Scope) {
    setScope(nextScope);
    setQuestions(null);
    setLoadError(null);
    setIndex(0);
    setSelected(null);
    setResult(null);
    setError(null);
    setScore({ correct: 0, answered: 0 });
    setHistory([]);
    setStage("session");
  }

  function startSession(nextScope: Scope) {
    const requestId = ++sessionRequestRef.current;
    endSession(true); // starting a new sitting abandons the old one
    deepLink.current = null; // a manual start supersedes pending deep links
    setPickerMessage(null);
    resetSession(nextScope);
    practiceQuestions({
      count: profile?.practice_question_count ?? 10,
      ...nextScope,
    })
      .then((qs) => {
        if (requestId !== sessionRequestRef.current) return;
        setQuestions(qs);
        // Create after the draw so question_count matches what was
        // actually served — and no session exists for an empty draw.
        if (qs.length === 0) return;
        sessionPromiseRef.current = createPracticeSession({
          subject: nextScope.subject,
          chapter: nextScope.chapter,
          question_count: qs.length,
        })
          .then((s) => s.id)
          .catch(() => null);
      })
      .catch(() => {
        if (requestId === sessionRequestRef.current) {
          setLoadError(
            "Couldn't load practice questions. Check your connection and try again."
          );
        }
      });
  }

  // Deep links: ?question=N reviews one question (bookmark click-through);
  // ?chapter=N jumps straight into a chapter session. The key guards
  // stale resolutions — a slow fetch must not overwrite a newer nav —
  // and resets once the params clear, so the same link works again.
  useEffect(() => {
    const questionParam = searchParams.get("question");
    if (questionParam) {
      const key = `q:${questionParam}`;
      if (deepLink.current === key) return;
      deepLink.current = key;
      const requestId = ++sessionRequestRef.current;
      // Skeleton first — the old session must not stay interactive
      // while the question resolves (slow-network stale interaction).
      endSession(true);
      resetSession({ label: "Bookmarked question" });
      getQuestion(Number(questionParam))
        .then((question) => {
          if (
            deepLink.current !== key ||
            requestId !== sessionRequestRef.current
          ) {
            return;
          }
          setQuestions([question]);
          sessionPromiseRef.current = createPracticeSession({
            chapter: question.chapter,
            question_count: 1,
          })
            .then((s) => s.id)
            .catch(() => null);
        })
        .catch(() => {
          if (
            deepLink.current === key &&
            requestId === sessionRequestRef.current
          ) {
            setStage("picker");
            setPickerMessage("Couldn't load that question. Try again.");
          }
        });
      return;
    }

    const chapterParam = searchParams.get("chapter");
    if (chapterParam) {
      const key = `c:${chapterParam}`;
      if (deepLink.current === key) return;
      deepLink.current = key;
      const requestId = ++sessionRequestRef.current;
      endSession(true);
      resetSession({ label: "Chapter practice" });
      getChapter(Number(chapterParam))
        .then((c) => {
          if (
            deepLink.current !== key ||
            requestId !== sessionRequestRef.current
          ) {
            return;
          }
          startSession({
            subject: c.subject,
            chapter: c.id,
            label: `Chapter ${c.chapter_number}: ${c.title}`,
          });
        })
        .catch(() => {
          if (
            deepLink.current === key &&
            requestId === sessionRequestRef.current
          ) {
            setStage("picker");
            setPickerMessage("Couldn't load that chapter. Try again.");
          }
        });
      return;
    }

    deepLink.current = null; // no deep-link params — next link refires
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, deepLinkRetry]);

  function loadSubjects(nextMode: PickMode) {
    const requestId = ++pickerRequestRef.current;
    setPickMode(nextMode);
    setSubjects(null);
    setScopeError(null);
    setPickerMessage(null);
    setStage("subjects");
    listSubjects(profile?.program)
      .then((result) => {
        if (requestId === pickerRequestRef.current) setSubjects(result);
      })
      .catch(() => {
        if (requestId === pickerRequestRef.current) {
          setScopeError("Couldn't load subjects. Check your connection and retry.");
        }
      });
  }

  function loadChapters(subject: Subject) {
    const requestId = ++pickerRequestRef.current;
    setPickedSubject(subject);
    setChapters(null);
    setScopeError(null);
    setStage("chapters");
    listChapters(subject.id)
      .then((result) => {
        if (requestId === pickerRequestRef.current) setChapters(result);
      })
      .catch(() => {
        if (requestId === pickerRequestRef.current) {
          setScopeError("Couldn't load chapters. Check your connection and retry.");
        }
      });
  }

  function pickSubject(s: Subject) {
    if (pickMode === "subject") {
      startSession({ subject: s.id, label: s.name });
      return;
    }
    loadChapters(s);
  }

  const q = questions?.[index] ?? null;
  const done = questions !== null && index >= questions.length;

  // Start the per-question clock when a question actually renders —
  // session entry predates the draw, so timing must wait for `q`,
  // not the stage. `next()` relies on this too: index → new q → stamp.
  useEffect(() => {
    if (q) askedAt.current = Date.now();
  }, [q]);

  // Finishing fires once — endSession consumes the ref, so a later
  // exit can't also abandon a completed sitting.
  useEffect(() => {
    if (done) endSession(false);
  }, [done]);

  async function submit() {
    if (!q || selected === null || submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    setError(null);
    try {
      // Await session creation so the attempt lands grouped — a fast
      // first answer can't race ahead and orphan itself.
      const sessionId = await sessionPromiseRef.current;
      const attempt = await api.post<QuestionAttempt>(
        "/progress/question-attempts/",
        {
          question: q.id,
          selected_answer: selected,
          time_taken: Math.round((Date.now() - askedAt.current) / 1000),
          ...(sessionId ? { session: sessionId } : {}),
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
    sessionRequestRef.current += 1;
    pickerRequestRef.current += 1;
    // Mid-session exit → abandon; already-finished makes it a no-op.
    endSession(true);
    deepLink.current = null;
    setStage("picker");
    setQuestions(null);
    setLoadError(null);
    setScopeError(null);
    setPickerMessage(null);
    setIndex(0);
    setSelected(null);
    setResult(null);
    setScore({ correct: 0, answered: 0 });
    setHistory([]);
  }

  if (stage === "picker") {
    return (
      <ModePicker
        profile={profile}
        profileLoaded={profileLoaded}
        error={pickerMessage}
        onRetryError={() => {
          setPickerMessage(null);
          deepLink.current = null;
          setDeepLinkRetry((attempt) => attempt + 1);
        }}
        onQuick={() => startSession({ label: "Quick practice" })}
        onBySubject={() => loadSubjects("subject")}
        onByChapter={() => loadSubjects("chapter")}
      />
    );
  }

  if (stage === "subjects") {
    return (
      <SubjectPicker
        pickMode={pickMode}
        subjects={subjects}
        error={scopeError}
        onRetry={() => loadSubjects(pickMode)}
        onBack={backToPicker}
        onPick={pickSubject}
      />
    );
  }

  if (stage === "chapters") {
    return (
      <ChapterPicker
        chapters={chapters}
        error={scopeError}
        onRetry={() => {
          if (pickedSubject) loadChapters(pickedSubject);
        }}
        onBack={() => loadSubjects("chapter")}
        onPick={(c) =>
          startSession({
            subject: pickedSubject?.id,
            chapter: c.id,
            label: `Chapter ${c.chapter_number}: ${c.title}`,
          })
        }
      />
    );
  }

  /* ---- session stage: loading / empty / finished ---- */

  if (questions === null) {
    return (
      <SessionSkeleton
        error={loadError}
        onRetry={() => startSession(scope)}
        onCancel={backToPicker}
      />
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
    return (
      <SessionSummary
        score={score}
        history={history}
        onRestart={restart}
        onChangeMode={backToPicker}
      />
    );
  }

  return (
    <QuestionCard
      scope={scope}
      index={index}
      total={questions.length}
      correct={score.correct}
      question={q!}
      selected={selected}
      result={result}
      submitting={submitting}
      error={error}
      onSelect={setSelected}
      onSubmit={submit}
      onNext={next}
      onExit={backToPicker}
    />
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
