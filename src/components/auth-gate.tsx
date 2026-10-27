"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { CurrentUser, getAccessToken, getCurrentUser } from "@/lib/api";

const AuthContext = createContext<CurrentUser | null>(null);

/** Current signed-in user — null only before AuthGate resolves. */
export function useAuth() {
  return useContext(AuthContext);
}

/**
 * Client-side auth guard. Redirects to /login when unauthenticated,
 * shows a spinner while resolving, then provides the user via context.
 */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Keep the attempted path so login can return the user to it.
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
    getCurrentUser()
      .then((u) => {
        if (cancelled) return; // unmounted — never redirect stale
        if (u.needs_onboarding) {
          // Incomplete account — must pick a field/program first.
          // Carry the attempted path so onboarding returns them to it.
          router.replace(
            `/onboarding?next=${encodeURIComponent(
              window.location.pathname + window.location.search
            )}`
          );
          return;
        }
        setUser(u);
      })
      .catch(toLogin);
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 size={26} className="animate-spin text-accent" />
      </div>
    );
  }

  return <AuthContext.Provider value={user}>{children}</AuthContext.Provider>;
}
