"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronRight,
  CircleSlash,
  Loader2,
  RefreshCcw,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { AuthGate } from "@/components/auth-gate";
import {
  api,
  Paginated,
  Question,
  QuestionAttempt,
} from "@/lib/api";
import { cn } from "@/lib/cn";

const LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

interface Result {
  attempt: QuestionAttempt;
  correctOptionId: number | null;
}

function Practice() {
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [score, setScore] = useState({ correct: 0, answered: 0 });
  const askedAt = useRef<number>(0);

  useEffect(() => {
    askedAt.current = Date.now();
    api
      .get<Paginated<Question>>("/questions/?status=published&page_size=10")
      .then((p) => setQuestions(p.results))
      .catch(() => setQuestions([]));
  }, []);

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
    setIndex(0);
    setSelected(null);
    setResult(null);
    setScore({ correct: 0, answered: 0 });
    askedAt.current = Date.now();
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
          No published questions yet. Check back soon.
        </p>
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
          <button
            onClick={restart}
            className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover"
          >
            <RefreshCcw size={16} />
            Practice again
          </button>
        </section>
      </div>
    );
  }

  /* ---- question card ---- */

  return (
    <div className="mx-auto max-w-2xl">
      {/* Session header */}
      <div className="mb-4 flex items-center justify-between text-[13px] font-medium text-ink-secondary">
        <span>
          Question {index + 1} of {questions.length}
        </span>
        <span className="rounded-full bg-mint-soft px-2.5 py-1 text-mint-text">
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
