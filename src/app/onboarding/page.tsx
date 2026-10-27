"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { GraduationCap, Loader2 } from "lucide-react";
import { getAccessToken, getCurrentUser, logout } from "@/lib/api";
import { nextTarget } from "@/lib/nav";
import { ProgramPicker } from "@/components/program-picker";
import { ThemeToggle } from "@/components/theme-toggle";

/** Standalone program-picker funnel for signed-in accounts that
 *  skipped onboarding before it became mandatory. AuthGate can't
 *  wrap this page (it redirects here) — this does its own checks. */
export default function OnboardingPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // Same contract as AuthGate — keep the attempted path for login.
    const toLogin = () => {
      if (cancelled) return;
      router.replace(
        `/login?next=${encodeURIComponent(
          window.location.pathname + window.location.search
        )}`
      );
    };
    if (!getAccessToken()) {
      toLogin();
      return;
    }
    // Already onboarded? Continue to wherever they were headed.
    getCurrentUser()
      .then((u) => {
        if (cancelled) return; // navigated away (e.g. picker done)
        if (u.needs_onboarding) setReady(true);
        else router.replace(nextTarget());
      })
      .catch(toLogin);
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 size={26} className="animate-spin text-accent" />
      </div>
    );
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
            One more thing
          </h1>
          <p className="mt-1 text-center text-[14px] text-ink-secondary">
            Your field and program shape every question you&apos;ll see —
            pick them to unlock the app.
          </p>
        </div>
        <ProgramPicker onDone={() => router.replace(nextTarget())} />
        <button
          type="button"
          onClick={() => {
            logout();
            router.replace("/login");
          }}
          className="mt-4 w-full text-center text-[13px] font-medium text-ink-tertiary hover:text-ink-secondary"
        >
          Not now — sign out
        </button>
      </div>
    </div>
  );
}
