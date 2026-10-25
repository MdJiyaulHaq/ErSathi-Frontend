"use client";

import Link from "next/link";
import { useState } from "react";
import { GraduationCap, Loader2, Mail } from "lucide-react";
import { requestPasswordReset } from "@/lib/api";
import { cn } from "@/lib/cn";
import { IconInput } from "@/components/icon-input";
import { CARD } from "@/lib/styles";
import { ThemeToggle } from "@/components/theme-toggle";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The API answers 204 for unknown addresses too — always show the
  // same success copy so the page can't be used to enumerate users.
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await requestPasswordReset(email.trim());
      setSent(true);
    } catch {
      setError("Could not reach the server. Is the backend running?");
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
            Forgot password
          </h1>
          <p className="mt-1 text-center text-[14px] text-ink-secondary">
            Enter your email and we&apos;ll send a reset link
          </p>
        </div>

        {sent ? (
          <div className={cn(CARD, "p-6 text-center")}>
            <p className="text-[15px] font-medium">
              Check your inbox
            </p>
            <p className="mt-2 text-[13px] text-ink-secondary">
              If an account exists for {email}, a reset link is on its
              way. It expires in one hour.
            </p>
            <Link
              href="/login"
              className="mt-5 inline-block text-[14px] font-medium text-accent hover:text-accent-hover"
            >
              Back to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className={cn(CARD, "p-6")}>
            <IconInput
              label="Email"
              icon={Mail}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              placeholder="you@example.com"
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
              Send reset link
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-[13px] text-ink-tertiary">
          Remembered it?{" "}
          <Link
            href="/login"
            className="font-medium text-accent hover:text-accent-hover"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
