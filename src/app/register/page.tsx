"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AtSign,
  BookOpen,
  GraduationCap,
  Loader2,
  Lock,
  Stethoscope,
  User,
} from "lucide-react";
import {
  ApiError,
  createStudentProfile,
  Field as StudyField,
  listFields,
  listPrograms,
  login,
  Program,
  register,
} from "@/lib/api";
import { ThemeToggle } from "@/components/theme-toggle";

function Field({
  label,
  icon: Icon,
  children,
}: {
  label: string;
  icon: typeof User;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-[13px] font-medium text-ink-secondary">
      {label}
      <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-line bg-background px-3 transition-colors focus-within:border-accent">
        <Icon size={16} className="shrink-0 text-ink-tertiary" />
        {children}
      </div>
    </label>
  );
}

const INPUT_CLASS =
  "h-11 w-full bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-tertiary";

export default function RegisterPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Step 2 — stream selection
  const [fields, setFields] = useState<StudyField[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [fieldId, setFieldId] = useState<number | null>(null);
  const [programId, setProgramId] = useState<number | null>(null);

  // Fields/programs need auth — fetch them only after step 1 auto-login.
  useEffect(() => {
    if (step !== 2) return;
    listFields()
      .then(setFields)
      .catch(() => setFields([]));
  }, [step]);

  useEffect(() => {
    if (!fieldId) return;
    listPrograms(fieldId)
      .then(setPrograms)
      .catch(() => {});
  }, [fieldId]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setBusy(true);
    try {
      await register({ username: username.trim(), email: email.trim(), password });
      await login(username.trim(), password); // auto sign-in
      setStep(2);
    } catch (err) {
      if (err instanceof ApiError && err.status === 400 && err.body) {
        const body = err.body as Record<string, string[]>;
        const first = Object.values(body)[0];
        setError(
          Array.isArray(first) && first.length > 0
            ? first[0]
            : "Could not create the account."
        );
      } else {
        setError("Could not reach the server. Is the backend running?");
      }
    }
    setBusy(false);
  }

  async function finish(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!programId) {
      setError("Pick your program to continue.");
      return;
    }
    setBusy(true);
    try {
      await createStudentProfile({ program: programId });
      router.replace("/");
    } catch {
      // Profile can be set later from the profile page — don't trap the
      // user here if the write fails.
      router.replace("/");
    } finally {
      // Reset even on success — restored pages mustn't inherit the spinner.
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="fixed right-4 top-4 z-10">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent shadow-raised">
            <GraduationCap size={28} className="text-accent-text" />
          </span>
          <h1 className="mt-4 text-[24px] font-semibold tracking-tight">
            {step === 1 ? "Create your account" : "What are you preparing for?"}
          </h1>
          <p className="mt-1 text-[14px] text-ink-secondary">
            {step === 1
              ? "Start learning with ErSathi"
              : "We'll show you chapters and subjects for your field"}
          </p>
        </div>

        {step === 1 && (
        <form
          onSubmit={onSubmit}
          className="rounded-2xl border border-line bg-surface p-6 shadow-card"
        >
          <Field label="Username" icon={User}>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              required
              className={INPUT_CLASS}
              placeholder="pick a username"
            />
          </Field>

          <div className="mt-4">
            <Field label="Email" icon={AtSign}>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
                className={INPUT_CLASS}
                placeholder="you@example.com"
              />
            </Field>
          </div>

          <div className="mt-4">
            <Field label="Password" icon={Lock}>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                required
                minLength={8}
                className={INPUT_CLASS}
                placeholder="at least 8 characters"
              />
            </Field>
          </div>

          <div className="mt-4">
            <Field label="Confirm password" icon={Lock}>
              <input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                required
                className={INPUT_CLASS}
                placeholder="repeat it"
              />
            </Field>
          </div>

          {error && (
            <p className="mt-4 rounded-xl bg-danger-soft px-3 py-2.5 text-[13px] font-medium text-danger">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {busy && <Loader2 size={17} className="animate-spin" />}
            Create account
          </button>
        </form>
        )}

        {step === 2 && (
          <form
            onSubmit={finish}
            className="rounded-2xl border border-line bg-surface p-6 shadow-card"
          >
            <p className="text-[13px] font-medium text-ink-secondary">
              Field of study
            </p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              {fields.map((f) => {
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
              })}
            </div>

            {fieldId !== null && (
              <label className="mt-4 block text-[13px] font-medium text-ink-secondary">
                Program
                <select
                  value={programId ?? ""}
                  onChange={(e) =>
                    setProgramId(
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                  required
                  className="mt-1.5 h-11 w-full rounded-xl border border-line bg-background px-3 text-[15px] text-ink outline-none transition-colors focus:border-accent"
                >
                  <option value="" disabled>
                    Select your program
                  </option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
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
            <button
              type="button"
              onClick={() => router.replace("/")}
              className="mt-3 w-full text-center text-[13px] font-medium text-ink-tertiary hover:text-ink-secondary"
            >
              Skip for now
            </button>
          </form>
        )}

        {step === 1 && (
          <p className="mt-6 text-center text-[13px] text-ink-tertiary">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-medium text-accent hover:text-accent-hover"
            >
              Sign in
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
