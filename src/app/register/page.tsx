"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AtSign, GraduationCap, Loader2, Lock, User } from "lucide-react";
import { ApiError, login, register } from "@/lib/api";
import { cn } from "@/lib/cn";
import { safeNextPath } from "@/lib/nav";
import { CARD } from "@/lib/styles";
import { ThemeToggle } from "@/components/theme-toggle";
import { ProgramPicker } from "@/components/program-picker";
import { IconInput } from "@/components/icon-input";
import { GoogleSignInButton } from "@/components/google-signin-button";

export default function RegisterPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
        <div className={cn(CARD, "p-6")}>
          <GoogleSignInButton />
        <form
          onSubmit={onSubmit}
        >
          <IconInput
            label="Username"
            icon={User}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            required
            placeholder="pick a username"
          />

          <IconInput
            className="mt-4"
            label="Email"
            icon={AtSign}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
            placeholder="you@example.com"
          />

          <IconInput
            className="mt-4"
            label="Password"
            icon={Lock}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            required
            minLength={8}
            placeholder="at least 8 characters"
          />

          <IconInput
            className="mt-4"
            label="Confirm password"
            icon={Lock}
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            required
            placeholder="repeat it"
          />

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
        </div>
        )}

        {step === 2 && (
          <ProgramPicker
            onDone={() => {
              // Same ?next= contract as login — internal paths only.
              const next = new URLSearchParams(
                window.location.search
              ).get("next");
              router.replace(safeNextPath(next) ?? "/");
            }}
          />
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
