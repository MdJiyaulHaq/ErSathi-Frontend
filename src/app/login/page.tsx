"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { GraduationCap, Loader2, Lock, User } from "lucide-react";
import { ApiError, login } from "@/lib/api";
import { cn } from "@/lib/cn";
import { safeNextPath } from "@/lib/nav";
import { IconInput } from "@/components/icon-input";
import { GoogleSignInButton } from "@/components/google-signin-button";
import { CARD } from "@/lib/styles";
import { ThemeToggle } from "@/components/theme-toggle";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(username.trim(), password);
      // Return to the page that bounced the user here — safeNextPath
      // keeps internal paths only (no open redirect / login self-loop).
      const next = new URLSearchParams(window.location.search).get("next");
      router.replace(safeNextPath(next) ?? "/");
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 401
          ? "Invalid username or password."
          : "Could not reach the server. Is the backend running?"
      );
    } finally {
      // Reset even on success — a restored login tree (router cache /
      // bfcache when returning after sign-out) mustn't inherit the spinner.
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="fixed right-4 top-4 z-10">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-sm">
        {/* Brand */}
        <div className="mb-8 flex flex-col items-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent shadow-raised">
            <GraduationCap size={28} className="text-accent-text" />
          </span>
          <h1 className="mt-4 text-[24px] font-semibold tracking-tight">
            Welcome back
          </h1>
          <p className="mt-1 text-[14px] text-ink-secondary">
            Sign in to continue learning
          </p>
        </div>

        <div className={cn(CARD, "p-6")}>
          <GoogleSignInButton />
          <form onSubmit={onSubmit}>
          <IconInput
            label="Username"
            icon={User}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            required
            placeholder="your username"
          />

          <IconInput
            className="mt-4"
            label="Password"
            icon={Lock}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
            placeholder="••••••••"
          />

          <div className="mt-2 text-right">
            <Link
              href="/forgot-password"
              className="text-[13px] font-medium text-ink-tertiary hover:text-accent"
            >
              Forgot password?
            </Link>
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
            Sign in
          </button>
          </form>
        </div>

        <p className="mt-6 text-center text-[13px] text-ink-tertiary">
          Don&apos;t have an account?{" "}
          <Link
            href="/register"
            onClick={(e) => {
              // Carry a valid ?next= through to register — read at click
              // time: no state/effect needed and SSR markup is identical.
              const next = safeNextPath(
                new URLSearchParams(window.location.search).get("next")
              );
              if (next) {
                e.preventDefault();
                router.push(`/register?next=${encodeURIComponent(next)}`);
              }
            }}
            className="font-medium text-accent hover:text-accent-hover"
          >
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}
