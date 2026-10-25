"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { GraduationCap, Loader2 } from "lucide-react";
import { getCurrentUser, googleAuthCallback } from "@/lib/api";
import { cn } from "@/lib/cn";
import { CARD } from "@/lib/styles";

export default function OAuthCallbackPage() {
  return (
    // useSearchParams bails out of static prerendering.
    <Suspense>
      <Callback />
    </Suspense>
  );
}

function Callback() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  // Strict-mode effects fire twice — the OAuth code is single-use,
  // so the exchange must run at most once.
  const started = useRef(false);

  const code = params.get("code");
  const state = params.get("state");
  // Missing/mangled params are a render-time fact, not a side-effect —
  // derive the message here so the effect stays async-only.
  const paramError =
    !code || !state
      ? params.get("error")
        ? `Google sign-in was cancelled or failed (${params.get("error")}).`
        : "Missing sign-in parameters — start over from the login page."
      : null;

  useEffect(() => {
    if (started.current || !code || !state) return;
    started.current = true;

    googleAuthCallback(code, state)
      .then(() => getCurrentUser())
      .then((me) =>
        router.replace(me.needs_onboarding ? "/onboarding" : "/")
      )
      .catch(() =>
        setError(
          "Could not finish signing in — the link may have expired. Try again."
        )
      );
  }, [code, state, router]);

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-accent shadow-raised">
          <GraduationCap size={28} className="text-accent-text" />
        </span>
        {error ?? paramError ? (
          <div className={cn(CARD, "mt-8 p-6")}>
            <p className="text-[15px] font-medium">Sign-in failed</p>
            <p className="mt-2 text-[13px] text-ink-secondary">
              {error ?? paramError}
            </p>
            <Link
              href="/login"
              className="mt-5 inline-block text-[14px] font-medium text-accent hover:text-accent-hover"
            >
              Back to sign in
            </Link>
          </div>
        ) : (
          <div className="mt-8 flex items-center justify-center gap-2 text-[15px] text-ink-secondary">
            <Loader2 size={18} className="animate-spin" />
            Signing you in…
          </div>
        )}
      </div>
    </div>
  );
}
