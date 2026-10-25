"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { getGoogleAuthUrl } from "@/lib/api";

/** Renders only when NEXT_PUBLIC_GOOGLE_OAUTH=true — the backend
 *  mounts /auth/o/ only when real credentials exist, so the button
 *  hides in dev rather than dead-ending users on a 404. */
export function GoogleSignInButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (process.env.NEXT_PUBLIC_GOOGLE_OAUTH !== "true") return null;

  async function onClick() {
    setError(null);
    setBusy(true);
    try {
      window.location.href = await getGoogleAuthUrl();
    } catch {
      setError("Google sign-in is unavailable right now.");
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        className="flex h-12 w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-background text-[15px] font-semibold text-ink transition-colors hover:border-accent/50 disabled:opacity-60"
      >
        {busy ? (
          <Loader2 size={17} className="animate-spin" />
        ) : (
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
            <path
              fill="#4285F4"
              d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z"
            />
            <path
              fill="#34A853"
              d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.91-2.26c-.8.54-1.84.86-3.05.86-2.35 0-4.34-1.59-5.05-3.72H.94v2.33A9 9 0 0 0 9 18Z"
            />
            <path
              fill="#FBBC05"
              d="M3.95 10.7A5.4 5.4 0 0 1 3.66 9c0-.59.1-1.17.29-1.7V4.97H.94a9 9 0 0 0 0 8.06l3.01-2.33Z"
            />
            <path
              fill="#EA4335"
              d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.9 11.42 0 9 0A9 9 0 0 0 .94 4.97l3.01 2.33C4.66 5.17 6.65 3.58 9 3.58Z"
            />
          </svg>
        )}
        Continue with Google
      </button>
      {error && (
        <p className="mt-3 rounded-xl bg-danger-soft px-3 py-2.5 text-[13px] font-medium text-danger">
          {error}
        </p>
      )}
      <div className="my-5 flex items-center gap-3 text-[12px] font-medium text-ink-tertiary">
        <span className="h-px flex-1 bg-line" />
        or
        <span className="h-px flex-1 bg-line" />
      </div>
    </div>
  );
}
