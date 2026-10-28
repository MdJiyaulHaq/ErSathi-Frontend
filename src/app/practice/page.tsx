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
function SessionSkeleton() {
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
  // PracticeSession lifecycle — resolves to the session id, or null
  // if creation failed (the sitting still runs sessionless). Ref not
  // state: it's a payload token, never rendered.
  const sessionPromiseRef = useRef<Promise<string | null> | null>(null);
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
    setIndex(0);
    setSelected(null);
    setResult(null);
    setError(null);
    setScore({ correct: 0, answered: 0 });
    setHistory([]);
    setStage("session");
  }

  function startSession(nextScope: Scope) {
    endSession(true); // starting a new sitting abandons the old one
    deepLink.current = null; // a manual start supersedes pending deep links
    resetSession(nextScope);
    practiceQuestions({
      count: profile?.practice_question_count ?? 10,
      ...nextScope,
    })
      .then((qs) => {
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
      .catch(() => setQuestions([]));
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
      // Skeleton first — the old session must not stay interactive
      // while the question resolves (slow-network stale interaction).
      endSession(true);
      resetSession({ label: "Bookmarked question" });
      getQuestion(Number(questionParam))
        .then((question) => {
          if (deepLink.current !== key) return; // superseded — drop it
          setQuestions([question]);
          sessionPromiseRef.current = createPracticeSession({
            chapter: question.chapter,
            question_count: 1,
          })
            .then((s) => s.id)
            .catch(() => null);
        })
        .catch(() => {
          if (deepLink.current === key) setStage("picker");
        });
      return;
    }

    const chapterParam = searchParams.get("chapter");
    if (chapterParam) {
      const key = `c:${chapterParam}`;
      if (deepLink.current === key) return;
      deepLink.current = key;
      endSession(true);
      resetSession({ label: "Chapter practice" });
      getChapter(Number(chapterParam))
        .then((c) => {
          if (deepLink.current !== key) return; // superseded — drop it
          startSession({
            subject: c.subject,
            chapter: c.id,
            label: `Chapter ${c.chapter_number}: ${c.title}`,
          });
        })
        .catch(() => {
          if (deepLink.current === key) setStage("picker");
        });
      return;
    }

    deepLink.current = null; // no deep-link params — next link refires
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
    // Mid-session exit → abandon; already-finished makes it a no-op.
    endSession(true);
    setStage("picker");
    setQuestions(null);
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
        onBack={backToPicker}
        onPick={pickSubject}
      />
    );
  }

  if (stage === "chapters") {
    return (
      <ChapterPicker
        chapters={chapters}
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

  if (questions === null) return <SessionSkeleton />;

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
