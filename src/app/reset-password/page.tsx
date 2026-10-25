"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { GraduationCap, Loader2, Lock } from "lucide-react";
import { ApiError, resetPasswordConfirm } from "@/lib/api";
import { cn } from "@/lib/cn";
import { IconInput } from "@/components/icon-input";
import { CARD } from "@/lib/styles";
import { ThemeToggle } from "@/components/theme-toggle";

export default function ResetPasswordPage() {
  return (
    // useSearchParams bails out of static prerendering — wrap in
    // Suspense so the page still renders at request time.
    <Suspense>
      <ResetPasswordForm />
    </Suspense>
  );
}

function ResetPasswordForm() {
  const params = useSearchParams();
  const uid = params.get("uid");
  const token = params.get("token");

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!uid || !token) return; // unreachable — form only renders with both
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    setBusy(true);
    try {
      await resetPasswordConfirm(uid, token, password);
      setDone(true);
    } catch (err) {
      // A 400 can be a bad/expired token OR a Django password-validator
      // rejection — surface field errors verbatim so a weak password on
      // a valid link doesn't read as a broken link.
      const body =
        err instanceof ApiError && err.body && typeof err.body === "object"
          ? (err.body as Record<string, string[]>)
          : {};
      const pwErr = body.new_password ?? body.re_new_password;
      setError(
        pwErr?.length
          ? pwErr.join(" ")
          : "This reset link is invalid or has expired — request a new one."
      );
    } finally {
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
            {done ? "Password updated" : "Choose a new password"}
          </h1>
        </div>

        {done ? (
          <div className={cn(CARD, "p-6 text-center")}>
            <p className="text-[15px] font-medium">
              Your password has been reset.
            </p>
            <Link
              href="/login"
              className="mt-5 inline-block text-[14px] font-medium text-accent hover:text-accent-hover"
            >
              Sign in with your new password
            </Link>
          </div>
        ) : !uid || !token ? (
          <div className={cn(CARD, "p-6 text-center")}>
            <p className="text-[15px] font-medium">Invalid reset link</p>
            <p className="mt-2 text-[13px] text-ink-secondary">
              This link is missing its reset token — request a fresh
              one.
            </p>
            <Link
              href="/forgot-password"
              className="mt-5 inline-block text-[14px] font-medium text-accent hover:text-accent-hover"
            >
              Request a new link
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className={cn(CARD, "p-6")}>
            <IconInput
              label="New password"
              icon={Lock}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              required
              placeholder="••••••••"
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
              placeholder="••••••••"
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
              Reset password
            </button>
          </form>
        )}

        {!done && (
          <p className="mt-6 text-center text-[13px] text-ink-tertiary">
            <Link
              href="/login"
              className="font-medium text-accent hover:text-accent-hover"
            >
              Back to sign in
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
