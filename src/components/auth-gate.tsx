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
    // Keep the attempted path so login can return the user to it.
    const toLogin = () =>
      router.replace(
        `/login?next=${encodeURIComponent(
          window.location.pathname + window.location.search
        )}`
      );
    if (!getAccessToken()) {
      toLogin();
      return;
    }
    getCurrentUser()
      .then((u) => {
        if (u.needs_onboarding) {
          // Incomplete account — must pick a field/program first.
          router.replace("/onboarding");
          return;
        }
        setUser(u);
      })
      .catch(toLogin);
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
