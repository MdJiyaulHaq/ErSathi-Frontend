"use client";

import { useEffect, useRef, useState } from "react";
import {
  Award,
  Bell,
  BookOpen,
  Camera,
  GraduationCap,
  Info,
  Loader2,
  Monitor,
  User,
  UserCog,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Avatar } from "@/components/avatar";
import { PageContainer } from "@/components/page-container";
import { Skeleton } from "@/components/skeleton";
import { AuthGate, useAuth } from "@/components/auth-gate";
import {
  getMyProfile,
  isProfileComplete,
  StudentProfile,
  uploadAvatar,
} from "@/lib/api";
import { Note } from "@/components/form-bits";
import { ProfileForm } from "@/components/profile-form";
import { cn } from "@/lib/cn";
import { CARD } from "@/lib/styles";
import { initialsOf } from "@/lib/initials";
import { Section } from "./section";
import { PasswordSection } from "./password-section";
import { LearningSections } from "./learning-sections";
import { ContributorSection } from "./contributor-section";
import { NotificationsSection } from "./notifications-section";
import { AppearanceSection } from "./appearance-section";
import { DangerSection } from "./danger-section";

/** Settings sections — single source of truth for the nav rail,
    scrollspy, and page layout. Add a section here and give its
    <Section id={...}> the matching id. */
const SECTIONS = [
  { id: "profile", label: "Account", Icon: User },
  { id: "stream", label: "Learning", Icon: BookOpen },
  { id: "contributor", label: "Contributor", Icon: Award },
  { id: "notifications", label: "Notifications", Icon: Bell },
  { id: "appearance", label: "Appearance", Icon: Monitor },
  { id: "about", label: "About", Icon: Info },
] as const;

/** Small-caps group label, like iOS/macOS settings groups. */
function Group({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h2 className="mb-2.5 px-1 text-[12px] font-semibold uppercase tracking-wide text-ink-tertiary">
        {label}
      </h2>
      <div className="flex flex-col gap-3">{children}</div>
    </div>
  );
}

/** Eased ~0.8s scroll — slower/softer than the native smooth scroll.
    Returns a cancel function; onDone fires on completion or cancel. */
function animateScrollTo(id: string, onDone?: () => void) {
  const el = document.getElementById(id);
  if (!el) return () => {};
  const start = window.scrollY;
  // el.top + start = document position; target minus start = distance.
  const target = el.getBoundingClientRect().top + start - 88;
  const dist = target - start;
  const dur = Math.min(900, 400 + Math.abs(dist) * 0.35);
  const t0 = performance.now();
  let raf = 0;
  const step = (t: number) => {
    const p = Math.min(1, (t - t0) / dur);
    const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    window.scrollTo(0, start + dist * ease);
    if (p < 1) raf = requestAnimationFrame(step);
    else onDone?.();
  };
  raf = requestAnimationFrame(step);
  return () => {
    cancelAnimationFrame(raf);
    onDone?.();
  };
}

function Settings() {
  const user = useAuth();
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [profileError, setProfileError] = useState(false);
  const [profileRetry, setProfileRetry] = useState(0);
  const [activeSection, setActiveSection] = useState("profile");
  const fileRef = useRef<HTMLInputElement>(null);
  // Muted while a rail click drives the scroll — the clicked section
  // lands above the 40% probe, so the spy would revert the highlight.
  const spyOn = useRef(true);

  // Avatar upload — the only feedback this page still owns; each
  // extracted section carries its own note/busy state.
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarNote, setAvatarNote] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    getMyProfile()
      .then((result) => {
        if (!cancelled) setProfile(result);
      })
      .catch(() => {
        if (!cancelled) setProfileError(true);
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [profileRetry]);

  // Scrollspy — each section owns the band [its top, next section's
  // top). A probe at 40% of the viewport picks whichever band it
  // sits in, so sections highlight based on what's actually in
  // view regardless of section size or scroll extent.
  useEffect(() => {
    if (!loaded) return;
    const ids = SECTIONS.map((s) => s.id);
    const spy = () => {
      if (!spyOn.current) return;
      const probe = window.scrollY + window.innerHeight * 0.4;
      let current = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top + window.scrollY <= probe) {
          current = id;
        }
      }
      setActiveSection(current);
    };
    spy();
    window.addEventListener("scroll", spy, { passive: true });
    window.addEventListener("resize", spy);
    return () => {
      window.removeEventListener("scroll", spy);
      window.removeEventListener("resize", spy);
    };
  }, [loaded]);

  // Hash deep links (#appearance etc.) — the browser's initial anchor
  // scroll runs before the sections mount, so land it ourselves once
  // loaded. Same spy-mute as a rail click. The highlight pin waits a
  // frame — synchronous setState here would cascade renders.
  useEffect(() => {
    if (!loaded) return;
    const id = window.location.hash.slice(1);
    if (!SECTIONS.some((s) => s.id === id)) return;
    spyOn.current = false;
    const raf = requestAnimationFrame(() => setActiveSection(id));
    const cancel = animateScrollTo(id, () => {
      spyOn.current = true;
    });
    return () => {
      cancelAnimationFrame(raf);
      cancel();
    };
  }, [loaded]);

  function scrollToSection(e: React.MouseEvent, id: string) {
    e.preventDefault();
    setActiveSection(id); // pin the highlight for the clicked item
    spyOn.current = false;
    history.replaceState(null, "", `#${id}`);
    const finish = () => {
      spyOn.current = true;
      window.removeEventListener("wheel", userStop);
      window.removeEventListener("touchmove", userStop);
    };
    const cancel = animateScrollTo(id, finish);
    // If the user grabs the scroll mid-animation, hand control back.
    const userStop = () => cancel();
    window.addEventListener("wheel", userStop, { once: true });
    window.addEventListener("touchmove", userStop, { once: true });
  }

  async function onAvatarPicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarBusy(true);
    try {
      const p = await uploadAvatar(file);
      setProfile(p);
      setAvatarNote({ ok: true, text: "Photo updated." });
    } catch {
      setAvatarNote({
        ok: false,
        text: "Upload failed — try another image.",
      });
    } finally {
      setAvatarBusy(false);
      e.target.value = "";
    }
  }

  // Gate-required fields filled -> the profile editor can fold to a
  // summary; incomplete stays open so the #profile CTA lands on a
  // working form. Mirrors the backend's REQUIRED_PROFILE_FIELDS.
  const profileComplete = isProfileComplete(profile);

  if (!loaded) {
    return (
      <PageContainer size="wide">
        {[180, 140, 120].map((h) => (
          <div key={h} className={cn(CARD, "mb-4 p-5")}>
            <Skeleton className="h-4 w-1/4" />
            <Skeleton className="mt-4" style={{ height: h - 48 }} />
          </div>
        ))}
      </PageContainer>
    );
  }

  if (profileError) {
    return (
      <PageContainer size="wide">
        <h1 className="text-[24px] font-semibold tracking-tight">Settings</h1>
        <p role="alert" className="mt-4 text-[14px] text-danger">
          Couldn&apos;t load your profile. Your settings haven&apos;t been changed.
        </p>
        <button
          type="button"
          onClick={() => {
            setProfileError(false);
            setLoaded(false);
            setProfileRetry((retry) => retry + 1);
          }}
          className="mt-3 inline-flex h-10 items-center rounded-xl border border-line bg-background px-4 text-[14px] font-medium text-ink-secondary hover:border-accent/50 hover:text-ink"
        >
          Try again
        </button>
      </PageContainer>
    );
  }

  return (
    <PageContainer size="wide">
      <h1 className="text-[24px] font-semibold tracking-tight">Settings</h1>
      <p className="mt-1 text-[14px] text-ink-secondary">
        Account, study stream, and practice preferences
      </p>

      <div className="mt-6 grid gap-5 lg:grid-cols-[150px_minmax(0,1fr)]">
        {/* In-page nav rail — desktop only */}
        <nav className="hidden lg:block" aria-label="Settings sections">
          <div className="sticky top-20 flex flex-col gap-1">
            {SECTIONS.map(({ id, label, Icon }) => (
              <a
                key={id}
                href={`#${id}`}
                onClick={(e) => scrollToSection(e, id)}
                aria-current={activeSection === id ? "true" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
                  activeSection === id
                    ? "bg-accent-soft text-accent"
                    : "text-ink-secondary hover:bg-surface-raised hover:text-ink"
                )}
              >
                <Icon size={15} />
                {label}
              </a>
            ))}
          </div>
        </nav>

        <div className="flex flex-col gap-7">
          <Group label="Account">
            {/* ---- Profile ---- */}
            <Section
              id="profile"
              icon={UserCog}
              title="Profile"
              hint="How your name and details appear"
            >
              <div className="-mt-1 mb-4 flex items-center gap-4">
                <Avatar
                  src={profile?.avatar}
                  initials={initialsOf(
                    user?.first_name || user?.username,
                    user?.last_name
                  )}
                  className="h-14 w-14 shrink-0 rounded-full"
                  fallbackClassName="bg-accent-soft text-[17px] font-semibold text-accent"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium">
                    {user?.first_name || user?.username}
                  </p>
                  <p className="truncate text-[13px] text-ink-tertiary">
                    @{user?.username} · {user?.email}
                  </p>
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={onAvatarPicked}
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={avatarBusy}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-background px-3 text-[13px] font-medium text-ink-secondary transition-colors hover:border-accent/50 hover:text-ink disabled:opacity-50"
                >
                  {avatarBusy ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Camera size={14} />
                  )}
                  Change photo
                </button>
              </div>
              {avatarNote && (
                <Note ok={avatarNote.ok} text={avatarNote.text} />
              )}
              <ProfileForm
                profile={profile}
                onSaved={setProfile}
                collapsible={profileComplete}
              />
            </Section>

            {/* ---- Password ---- */}
            <PasswordSection />
          </Group>

          <Group label="Learning">
            <LearningSections profile={profile} setProfile={setProfile} />
            <ContributorSection />
          </Group>

          <Group label="Notifications">
            <NotificationsSection />
          </Group>

          <Group label="Appearance">
            <AppearanceSection />
          </Group>

          <Group label="About">
            <div id="about" className={cn(CARD, "scroll-mt-20 p-5")}>
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
                  <GraduationCap size={17} />
                </span>
                <div>
                  <h2 className="text-[15px] font-semibold">ErSathi</h2>
                  <p className="text-[12px] text-ink-secondary">
                    Exam-prep companion for engineering & medical entrance
                  </p>
                </div>
              </div>
              <p className="mt-4 text-[13px] text-ink-tertiary">
                Version 0.1.0 · dev build
              </p>
            </div>
          </Group>

          {/* ---- Danger zone ---- */}
          <DangerSection username={user?.username ?? "DELETE"} />
        </div>
      </div>
    </PageContainer>
  );
}

export default function SettingsPage() {
  return (
    <AuthGate>
      <AppShell>
        <Settings />
      </AppShell>
    </AuthGate>
  );
}
