"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ALargeSmall,
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  Camera,
  CheckCheck,
  CheckCircle2,
  GraduationCap,
  Info,
  Loader2,
  Lock,
  Monitor,
  Moon,
  PenSquare,
  Sun,
  Stethoscope,
  User,
  UserCog,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { PageContainer } from "@/components/page-container";
import { Skeleton } from "@/components/skeleton";
import { Select, SelectOption } from "@/components/select";
import { AuthGate, useAuth } from "@/components/auth-gate";
import {
  adminUrl,
  api,
  ApiError,
  applyForRole,
  ContributorProgramStatus,
  createStudentProfile,
  Field as StudyField,
  getContributorStatus,
  getMyProfile,
  listFields,
  listPrograms,
  logout,
  NotificationItem,
  Paginated,
  Program,
  setPassword,
  StudentProfile,
  updateMyProfile,
  uploadAvatar,
} from "@/lib/api";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { cn } from "@/lib/cn";
import { CARD, INPUT } from "@/lib/styles";
import { initialsOf } from "@/lib/initials";
import {
  FontSizePref,
  getFontSize,
  getTheme,
  setFontSize,
  setTheme,
  ThemePref,
} from "@/lib/ui-prefs";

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

/** Calling codes in the phone picker — Nepal first, then alphabetical.
 *  ISO codes over flag emoji (flags render as ?? on some platforms).
 *  Typing a leading + in the field bypasses the picker for any
 *  unlisted country (the API normalizes to E.164 either way). */
const COUNTRY_CODES = [
  { dial: "+977", iso: "NP" },
  { dial: "+61", iso: "AU" },
  { dial: "+880", iso: "BD" },
  { dial: "+973", iso: "BH" },
  { dial: "+975", iso: "BT" },
  { dial: "+55", iso: "BR" },
  { dial: "+1", iso: "CA" },
  { dial: "+86", iso: "CN" },
  { dial: "+20", iso: "EG" },
  { dial: "+33", iso: "FR" },
  { dial: "+49", iso: "DE" },
  { dial: "+852", iso: "HK" },
  { dial: "+91", iso: "IN" },
  { dial: "+62", iso: "ID" },
  { dial: "+353", iso: "IE" },
  { dial: "+972", iso: "IL" },
  { dial: "+39", iso: "IT" },
  { dial: "+81", iso: "JP" },
  { dial: "+254", iso: "KE" },
  { dial: "+965", iso: "KW" },
  { dial: "+60", iso: "MY" },
  { dial: "+960", iso: "MV" },
  { dial: "+52", iso: "MX" },
  { dial: "+95", iso: "MM" },
  { dial: "+31", iso: "NL" },
  { dial: "+64", iso: "NZ" },
  { dial: "+234", iso: "NG" },
  { dial: "+968", iso: "OM" },
  { dial: "+92", iso: "PK" },
  { dial: "+63", iso: "PH" },
  { dial: "+974", iso: "QA" },
  { dial: "+7", iso: "RU" },
  { dial: "+966", iso: "SA" },
  { dial: "+65", iso: "SG" },
  { dial: "+27", iso: "ZA" },
  { dial: "+82", iso: "KR" },
  { dial: "+34", iso: "ES" },
  { dial: "+94", iso: "LK" },
  { dial: "+41", iso: "CH" },
  { dial: "+886", iso: "TW" },
  { dial: "+66", iso: "TH" },
  { dial: "+90", iso: "TR" },
  { dial: "+971", iso: "AE" },
  { dial: "+380", iso: "UA" },
  { dial: "+44", iso: "GB" },
  { dial: "+1", iso: "US" },
  { dial: "+84", iso: "VN" },
] as const;

function Section({
  icon: Icon,
  title,
  hint,
  id,
  children,
}: {
  icon: typeof UserCog;
  title: string;
  hint: string;
  id?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className={cn(CARD, "scroll-mt-20 p-5")}
    >
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
          <Icon size={17} />
        </span>
        <div>
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <p className="text-[12px] text-ink-secondary">{hint}</p>
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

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

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-[13px] font-medium text-ink-secondary">
      {label}
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

const COUNTRY_OPTIONS: SelectOption<string>[] = COUNTRY_CODES.map((c) => ({
  value: c.iso,
  label: `${c.iso} ${c.dial}`,
  searchText: `${c.iso} ${c.dial}`,
}));

/** Compact country calling-code picker over the shared Select —
 *  search appears automatically (30+ options). */
function CountrySelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (iso: string) => void;
}) {
  return (
    <Select
      containerClassName="shrink-0"
      className="w-28 pl-3 pr-2 text-[14px]"
      menuClassName="w-44"
      ariaLabel="Country calling code"
      options={COUNTRY_OPTIONS}
      value={value}
      onChange={onChange}
    />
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

function Note({ ok, text }: { ok: boolean; text: string }) {
  return (
    <p
      className={cn(
        "mt-3 rounded-xl px-3 py-2.5 text-[13px] font-medium",
        ok ? "bg-mint-soft text-mint-text" : "bg-danger-soft text-danger"
      )}
    >
      {text}
    </p>
  );
}

function Settings() {
  const router = useRouter();
  const user = useAuth();
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [activeSection, setActiveSection] = useState("profile");
  const [unread, setUnread] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // Muted while a rail click drives the scroll — the clicked section
  // lands above the 40% probe, so the spy would revert the highlight.
  const spyOn = useRef(true);

  // profile fields
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [university, setUniversity] = useState("");
  const [countryIso, setCountryIso] = useState("NP");
  const [phoneLocal, setPhoneLocal] = useState("");

  // stream
  const [fields, setFields] = useState<StudyField[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [fieldId, setFieldId] = useState<number | null>(null);
  const [programId, setProgramId] = useState<number | null>(null);

  // prefs
  const [instant, setInstant] = useState(true);
  const [sessionLen, setSessionLen] = useState(10);

  // contributor program
  const [contrib, setContrib] = useState<ContributorProgramStatus | null>(
    null
  );
  const [cmWhy, setCmWhy] = useState("");

  // appearance — device-level prefs, applied instantly on click.
  // Lazy initializers read localStorage (helpers default safely on
  // the server where it doesn't exist).
  const [theme, setThemePref] = useState<ThemePref>(() => getTheme());
  const [fontSize, setFontSizePref] = useState<FontSizePref>(() =>
    getFontSize()
  );

  // security
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");

  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{
    key: string;
    ok: boolean;
    text: string;
  } | null>(null);

  useEffect(() => {
    getMyProfile()
      .then((p) => {
        setProfile(p);
        if (p) {
          setFirstName(p.first_name);
          setLastName(p.last_name);
          setUniversity(p.university);
          // Stored E.164 -> split back into calling code + local digits.
          const rawPhone = p.phone ?? "";
          const cc = COUNTRY_CODES.find((c) =>
            rawPhone.startsWith(c.dial)
          );
          setCountryIso(cc?.iso ?? "NP");
          setPhoneLocal(cc ? rawPhone.slice(cc.dial.length) : rawPhone);
          setInstant(p.show_feedback_immediately);
          setSessionLen(p.practice_question_count);
          setProgramId(p.program);
        }
      })
      .catch(() => setProfile(null))
      .finally(() => setLoaded(true));
    listFields()
      .then(setFields)
      .catch(() => {});
    api
      .get<Paginated<NotificationItem>>("/notifications/")
      .then((r) => setUnread(r.results.filter((n) => !n.is_read).length))
      .catch(() => setUnread(null));
    getContributorStatus()
      .then(setContrib)
      .catch(() => setContrib(null));
  }, []);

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
    setBusy("avatar");
    try {
      const p = await uploadAvatar(file);
      setProfile(p);
      setNote({ key: "profile", ok: true, text: "Photo updated." });
    } catch {
      setNote({
        key: "profile",
        ok: false,
        text: "Upload failed — try another image.",
      });
    } finally {
      setBusy(null);
      e.target.value = "";
    }
  }

  async function markAllRead() {
    setBusy("notif");
    try {
      await api.post("/notifications/mark_all_read/");
      setUnread(0);
      setNote({ key: "notif", ok: true, text: "All notifications read." });
    } catch {
      setNote({ key: "notif", ok: false, text: "Could not update." });
    }
    setBusy(null);
  }

  function chooseTheme(t: ThemePref) {
    setThemePref(t);
    setTheme(t); // applies to <html> + persists — live preview
  }

  function chooseFontSize(s: FontSizePref) {
    setFontSizePref(s);
    setFontSize(s);
  }

  // Derive the selected field once programs load for the chosen program.
  useEffect(() => {
    if (profile && fieldId === null) {
      // find the field of the saved program lazily
      listPrograms()
        .then((all) => {
          const cur = all.find((p) => p.id === profile.program);
          if (cur) setFieldId(cur.field);
        })
        .catch(() => {});
    }
  }, [profile, fieldId]);

  useEffect(() => {
    if (!fieldId) return;
    listPrograms(fieldId)
      .then(setPrograms)
      .catch(() => setPrograms([]));
  }, [fieldId]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy("profile");
    setNote(null);
    try {
      const updated = await updateMyProfile({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        university: university.trim(),
        // Leading + = full E.164 typed by hand (unlisted country);
        // otherwise compose picker code + local digits.
        phone: phoneLocal.trim()
          ? phoneLocal.trim().startsWith("+")
            ? phoneLocal.trim()
            : (COUNTRY_CODES.find((c) => c.iso === countryIso)?.dial ??
                "+977") + phoneLocal.replace(/\D/g, "")
          : "",
      });
      setProfile(updated);
      setNote({ key: "profile", ok: true, text: "Profile saved." });
    } catch {
      setNote({
        key: "profile",
        ok: false,
        text: "Could not save — check your details and try again.",
      });
    }
    setBusy(null);
  }

  async function saveStream(e: React.FormEvent) {
    e.preventDefault();
    if (!programId) return;
    setBusy("stream");
    setNote(null);
    try {
      if (profile) {
        const updated = await updateMyProfile({ program: programId });
        setProfile(updated);
      } else {
        await createStudentProfile({ program: programId });
        setProfile(await getMyProfile());
      }
      setNote({ key: "stream", ok: true, text: "Study stream updated." });
    } catch {
      setNote({ key: "stream", ok: false, text: "Could not update stream." });
    }
    setBusy(null);
  }

  /** Pull the first field error out of a DRF ValidationError body. */
  function apiErrText(err: unknown): string {
    if (err instanceof ApiError && err.body && typeof err.body === "object") {
      const body = err.body as Record<string, unknown>;
      const first = body.target_role ?? body.detail ?? Object.values(body)[0];
      if (Array.isArray(first)) return String(first[0]);
      if (typeof first === "string") return first;
    }
    return "Something went wrong — try again.";
  }

  async function applyContributor(e: React.FormEvent) {
    e.preventDefault();
    setBusy("contrib");
    setNote(null);
    try {
      await applyForRole({ target_role: "contributor" });
      setContrib(await getContributorStatus());
      setNote({
        key: "contrib",
        ok: true,
        text: "You're a contributor — up to 10 questions a day while staff verify you.",
      });
    } catch (err) {
      setNote({ key: "contrib", ok: false, text: apiErrText(err) });
    }
    setBusy(null);
  }

  async function requestCM(e: React.FormEvent) {
    e.preventDefault();
    setBusy("contrib");
    setNote(null);
    try {
      await applyForRole({
        target_role: "content_manager",
        motivation: cmWhy,
      });
      setCmWhy("");
      setContrib(await getContributorStatus());
      setNote({
        key: "contrib",
        ok: true,
        text: "Request sent — an administrator will review it.",
      });
    } catch (err) {
      setNote({ key: "contrib", ok: false, text: apiErrText(err) });
    }
    setBusy(null);
  }

  async function savePrefs(e: React.FormEvent) {
    e.preventDefault();
    setBusy("prefs");
    setNote(null);
    try {
      if (!profile) {
        if (!programId) {
          setNote({
            key: "prefs",
            ok: false,
            text: "Pick your study stream first.",
          });
          setBusy(null);
          return;
        }
        await createStudentProfile({
          program: programId,
        });
      }
      const updated = await updateMyProfile({
        show_feedback_immediately: instant,
        practice_question_count: sessionLen,
      });
      setProfile(updated);
      setNote({ key: "prefs", ok: true, text: "Preference saved." });
    } catch {
      setNote({ key: "prefs", ok: false, text: "Could not save preference." });
    }
    setBusy(null);
  }

  async function deleteAccount() {
    setBusy("delete");
    try {
      await api.delete("/student-profiles/me/");
      await logout();
      router.replace("/login");
    } catch {
      setConfirmDelete(false);
      setNote({
        key: "danger",
        ok: false,
        text: "Could not delete — try again.",
      });
      setBusy(null);
    }
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setNote(null);
    if (newPw !== confirmPw) {
      setNote({ key: "pw", ok: false, text: "New passwords don't match." });
      return;
    }
    if (newPw.length < 8) {
      setNote({
        key: "pw",
        ok: false,
        text: "Password must be at least 8 characters.",
      });
      return;
    }
    setBusy("pw");
    try {
      await setPassword(currentPw, newPw);
      setCurrentPw("");
      setNewPw("");
      setConfirmPw("");
      setNote({ key: "pw", ok: true, text: "Password updated." });
    } catch {
      setNote({
        key: "pw",
        ok: false,
        text: "Could not update — check your current password.",
      });
    }
    setBusy(null);
  }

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
            {profile?.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.avatar}
                alt=""
                className="h-14 w-14 shrink-0 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[17px] font-semibold text-accent">
                {initialsOf(
                  user?.first_name || user?.username,
                  user?.last_name
                )}
              </span>
            )}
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
              disabled={busy === "avatar"}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-background px-3 text-[13px] font-medium text-ink-secondary transition-colors hover:border-accent/50 hover:text-ink disabled:opacity-50"
            >
              {busy === "avatar" ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Camera size={14} />
              )}
              Change photo
            </button>
          </div>
          <form onSubmit={saveProfile} className="grid gap-3 sm:grid-cols-2">
            <FieldRow label="First name">
              <input
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className={INPUT}
                placeholder="Aarav"
              />
            </FieldRow>
            <FieldRow label="Last name">
              <input
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className={INPUT}
                placeholder="Sharma"
              />
            </FieldRow>
            <FieldRow label="University">
              <input
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
                className={INPUT}
                placeholder="IOE Pulchowk"
              />
            </FieldRow>
            <FieldRow label="Phone">
              <div className="flex gap-2">
                <CountrySelect
                  value={countryIso}
                  onChange={setCountryIso}
                />
                <input
                  value={phoneLocal}
                  onChange={(e) =>
                    // Digits only — a leading + is kept as the
                    // escape hatch for unlisted countries.
                    setPhoneLocal(
                      e.target.value
                        .replace(/[^\d+]/g, "")
                        .replace(/(?!^)\+/g, "")
                    )
                  }
                  inputMode="tel"
                  className={INPUT}
                  placeholder="98XXXXXXXX"
                />
              </div>
            </FieldRow>
            {note?.key === "profile" && (
              <div className="sm:col-span-2">
                <Note ok={note.ok} text={note.text} />
              </div>
            )}
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={busy === "profile" || !profile}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover disabled:opacity-60"
              >
                {busy === "profile" && (
                  <Loader2 size={16} className="animate-spin" />
                )}
                {profile ? "Save profile" : "Pick a stream first to enable"}
              </button>
            </div>
          </form>
        </Section>

        {/* ---- Password ---- */}
        <Section
          id="password"
          icon={Lock}
          title="Password"
          hint="Change your sign-in password"
        >
          <form onSubmit={savePassword} className="grid gap-3">
            <FieldRow label="Current password">
              <input
                type="password"
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                autoComplete="current-password"
                required
                className={INPUT}
              />
            </FieldRow>
            <div className="grid gap-3 sm:grid-cols-2">
              <FieldRow label="New password">
                <input
                  type="password"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  className={INPUT}
                />
              </FieldRow>
              <FieldRow label="Confirm new password">
                <input
                  type="password"
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  autoComplete="new-password"
                  required
                  className={INPUT}
                />
              </FieldRow>
            </div>
            {note?.key === "pw" && <Note ok={note.ok} text={note.text} />}
            <button
              type="submit"
              disabled={busy === "pw"}
              className="inline-flex h-11 items-center gap-2 justify-self-start rounded-xl bg-accent px-5 text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {busy === "pw" && <Loader2 size={16} className="animate-spin" />}
              Update password
            </button>
          </form>
        </Section>

          </Group>

          <Group label="Learning">
        {/* ---- Study stream ---- */}
        <Section
          id="stream"
          icon={BookOpen}
          title="Study stream"
          hint="Subjects and chapters shown to you"
        >
          <form onSubmit={saveStream}>
            <div className="grid grid-cols-2 gap-3">
              {fields.map((f) => {
                const Icon =
                  f.name === "Medical"
                    ? Stethoscope
                    : f.name === "Engineering"
                      ? GraduationCap
                      : BookOpen;
                const active = fieldId === f.id;
                return (
                  <button
                    type="button"
                    key={f.id}
                    onClick={() => {
                      setFieldId(f.id);
                      setProgramId(null);
                    }}
                    aria-pressed={active}
                    className={cn(
                      "flex flex-col items-center gap-1.5 rounded-xl border p-3.5 text-[14px] font-medium transition-colors",
                      active
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-line bg-background text-ink-secondary hover:border-accent/50 hover:text-ink"
                    )}
                  >
                    <Icon size={20} />
                    {f.name}
                  </button>
                );
              })}
            </div>
            {fieldId !== null && (
              <div className="mt-3">
                <FieldRow label="Program">
                  <Select
                    options={programs.map((p) => ({
                      value: p.id,
                      label: p.name,
                    }))}
                    value={programId}
                    onChange={setProgramId}
                    placeholder="Select your program"
                  />
                </FieldRow>
              </div>
            )}
            {note?.key === "stream" && <Note ok={note.ok} text={note.text} />}
            <button
              type="submit"
              disabled={busy === "stream" || !programId}
              className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {busy === "stream" && (
                <Loader2 size={16} className="animate-spin" />
              )}
              Save stream
            </button>
          </form>
        </Section>

        {/* ---- Practice ---- */}
        <Section
          id="practice"
          icon={Zap}
          title="Practice"
          hint="How sessions draw and grade questions"
        >
          <form onSubmit={savePrefs}>
            <div className="grid gap-2">
              {[
                {
                  value: true,
                  title: "Instant feedback",
                  hint: "See the correct answer right after each question",
                },
                {
                  value: false,
                  title: "Results at the end",
                  hint: "Answer all questions, then review the scorecard",
                },
              ].map((opt) => (
                <button
                  type="button"
                  key={String(opt.value)}
                  onClick={() => setInstant(opt.value)}
                  aria-pressed={instant === opt.value}
                  className={cn(
                    "flex items-start gap-3 rounded-xl border px-4 py-3.5 text-left transition-colors",
                    instant === opt.value
                      ? "border-accent bg-accent-soft"
                      : "border-line bg-background hover:border-accent/50"
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2",
                      instant === opt.value
                        ? "border-accent bg-accent text-accent-text"
                        : "border-line bg-surface"
                    )}
                  >
                    {instant === opt.value && <CheckCircle2 size={12} />}
                  </span>
                  <span>
                    <span className="block text-[14px] font-semibold">
                      {opt.title}
                    </span>
                    <span className="block text-[12px] text-ink-secondary">
                      {opt.hint}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-4 mb-2 text-[13px] font-medium text-ink-secondary">
              Questions per session
            </p>
            <div className="flex flex-wrap gap-2">
              {[5, 10, 15, 20, 25].map((n) => (
                <button
                  type="button"
                  key={n}
                  onClick={() => setSessionLen(n)}
                  aria-pressed={sessionLen === n}
                  className={cn(
                    "h-9 min-w-11 rounded-lg border px-3 text-[14px] font-semibold transition-colors",
                    sessionLen === n
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-line bg-background text-ink-secondary hover:border-accent/50 hover:text-ink"
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
            {note?.key === "prefs" && <Note ok={note.ok} text={note.text} />}
            <button
              type="submit"
              disabled={busy === "prefs"}
              className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {busy === "prefs" && (
                <Loader2 size={16} className="animate-spin" />
              )}
              Save preference
            </button>
          </form>
        </Section>

        {/* ---- Contributor program ---- */}
        <Section
          id="contributor"
          icon={Award}
          title="Contributor program"
          hint="Author questions and grow toward Content Manager"
        >
          {!contrib ? (
            <p className="text-[13px] text-ink-secondary">
              Couldn&apos;t load contributor status.
            </p>
          ) : (
            <div className="grid gap-4">
              {(() => {
                const contributorApp = contrib.applications.find(
                  (a) => a.target_role === "contributor"
                );
                const cmApp = contrib.applications.find(
                  (a) => a.target_role === "content_manager"
                );
                const rejectedContributor =
                  contributorApp?.status === "rejected";
                return (
                  <>
                    {/* role chip + today's usage */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-1 text-[11px] font-semibold",
                          contrib.is_content_manager
                            ? "bg-accent-soft text-accent"
                            : contrib.is_verified_contributor
                              ? "bg-mint-soft text-mint-text"
                              : "border border-line text-ink-secondary"
                        )}
                      >
                        {contrib.is_content_manager
                          ? "Content Manager"
                          : contrib.is_verified_contributor
                            ? "Verified contributor"
                            : contrib.is_contributor
                              ? "Contributor · pending verification"
                              : "Student"}
                      </span>
                      {contrib.contribution_cap != null &&
                        contrib.contribution_cap > 0 && (
                          <span className="text-[12px] text-ink-secondary">
                            {contrib.contributions_today}/
                            {contrib.contribution_cap} contributions today
                          </span>
                        )}
                      {contrib.review_cap != null && (
                        <span className="text-[12px] text-ink-secondary">
                          {contrib.reviews_today}/{contrib.review_cap} reviews
                          today
                        </span>
                      )}
                    </div>

                    {/* Approved → the workspace is admin (drafts live there) */}
                    {(contrib.is_contributor ||
                      contrib.is_verified_contributor ||
                      contrib.is_content_manager) && (
                      <a
                        href={adminUrl("/admin/questions/question/")}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-11 items-center gap-2 justify-self-start rounded-xl bg-accent px-5 text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover"
                      >
                        <PenSquare size={16} />
                        Contribute
                      </a>
                    )}

                    {/* contributor decision feedback */}
                    {contributorApp?.status === "pending" && (
                      <p className="text-[13px] text-ink-secondary">
                        Your application is pending — you can already author
                        up to {contrib.contribution_cap ?? 10} questions a
                        day. Approval raises the limit to 20.
                      </p>
                    )}
                    {rejectedContributor && (
                      <div className="rounded-xl bg-danger-soft px-3 py-2.5 text-[13px] text-danger">
                        Your contributor application was declined
                        {contributorApp.decision_note
                          ? `: ${contributorApp.decision_note}`
                          : "."}
                      </div>
                    )}

                    {/* student → apply (or reapply after rejection) */}
                    {(!contrib.is_contributor ||
                      rejectedContributor) &&
                      (contrib.profile && !contrib.profile.complete ? (
                        <div className="rounded-xl border border-line bg-background px-4 py-3">
                          <p className="text-[13px] text-ink-secondary">
                            Contributors need a complete profile — add{" "}
                            {contrib.profile.missing
                              .join(", ")
                              .toLowerCase()}
                            .
                          </p>
                          <Link
                            href="/profile"
                            className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-accent hover:underline"
                          >
                            Complete your profile
                            <ArrowRight size={13} />
                          </Link>
                        </div>
                      ) : (
                        <form onSubmit={applyContributor}>
                          <p className="mb-3 text-[13px] text-ink-secondary">
                            Write question drafts for the bank. You can start
                            right away — staff verification raises your daily
                            limit.
                          </p>
                          <button
                            type="submit"
                            disabled={busy === "contrib"}
                            className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover disabled:opacity-60"
                          >
                            {busy === "contrib" && (
                              <Loader2 size={16} className="animate-spin" />
                            )}
                            {rejectedContributor
                              ? "Apply again"
                              : "Become a contributor"}
                          </button>
                        </form>
                      ))}

                    {/* verified → request Content Manager */}
                    {contrib.is_verified_contributor &&
                      !contrib.is_content_manager &&
                      cmApp?.status !== "pending" && (
                        <form
                          onSubmit={requestCM}
                          className="grid gap-3 border-t border-line pt-4"
                        >
                          {cmApp?.status === "rejected" && (
                            <div className="rounded-xl bg-danger-soft px-3 py-2.5 text-[13px] text-danger">
                              Your Content Manager request was declined
                              {cmApp.decision_note
                                ? `: ${cmApp.decision_note}`
                                : "."}
                            </div>
                          )}
                          <p className="text-[13px] text-ink-secondary">
                            Content Managers review and publish contributor
                            drafts — up to {contrib.review_cap ?? 30} reviews
                            a day. An administrator decides your request.
                          </p>
                          <FieldRow label="Why you should review questions">
                            <textarea
                              value={cmWhy}
                              onChange={(e) => setCmWhy(e.target.value)}
                              rows={3}
                              required
                              placeholder="Experience, accuracy, time you can commit…"
                              className={cn(
                                INPUT,
                                "h-auto min-h-20 resize-y py-2.5"
                              )}
                            />
                          </FieldRow>
                          <button
                            type="submit"
                            disabled={busy === "contrib"}
                            className="inline-flex h-11 items-center gap-2 justify-self-start rounded-xl border border-line bg-background px-5 text-[15px] font-semibold text-ink transition-colors hover:border-accent/50 disabled:opacity-60"
                          >
                            {busy === "contrib" && (
                              <Loader2
                                size={16}
                                className="animate-spin"
                              />
                            )}
                            Request Content Manager
                          </button>
                        </form>
                      )}
                    {cmApp?.status === "pending" && (
                      <p className="text-[13px] text-ink-secondary">
                        Your Content Manager request is with the
                        administrators.
                      </p>
                    )}

                    {note?.key === "contrib" && (
                      <Note ok={note.ok} text={note.text} />
                    )}
                  </>
                );
              })()}
            </div>
          )}
        </Section>
          </Group>

          <Group label="Notifications">
        <Section
          id="notifications"
          icon={Bell}
          title="Notifications"
          hint="Unread updates and reminders"
        >
          <div className="flex items-center justify-between gap-4">
            <p className="text-[14px] text-ink-secondary">
              {unread === null ? (
                "Couldn't load notifications"
              ) : unread === 0 ? (
                "You're all caught up"
              ) : (
                <>
                  <span className="font-semibold text-ink">{unread}</span>{" "}
                  unread notification{unread === 1 ? "" : "s"}
                </>
              )}
            </p>
            <button
              type="button"
              onClick={markAllRead}
              disabled={busy === "notif" || !unread}
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-line bg-background px-4 text-[14px] font-medium text-ink-secondary transition-colors hover:border-accent/50 hover:text-ink disabled:opacity-50"
            >
              {busy === "notif" ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <CheckCheck size={15} />
              )}
              Mark all read
            </button>
          </div>
          {note?.key === "notif" && <Note ok={note.ok} text={note.text} />}
        </Section>
          </Group>

          <Group label="Appearance">
        <Section
          id="appearance"
          icon={Monitor}
          title="Theme & text"
          hint="Applied instantly, remembered on this device"
        >
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { v: "system", label: "System", Icon: Monitor },
                { v: "light", label: "Light", Icon: Sun },
                { v: "dark", label: "Dark", Icon: Moon },
              ] as const
            ).map(({ v, label, Icon }) => (
              <button
                type="button"
                key={v}
                onClick={() => chooseTheme(v)}
                aria-pressed={theme === v}
                className={cn(
                  "flex flex-col items-center gap-1.5 rounded-xl border py-3 text-[13px] font-medium transition-colors",
                  theme === v
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-line bg-background text-ink-secondary hover:border-accent/50 hover:text-ink"
                )}
              >
                <Icon size={18} />
                {label}
              </button>
            ))}
          </div>
          <p className="mt-4 mb-2 text-[13px] font-medium text-ink-secondary">
            Text size
          </p>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { v: "sm", label: "Small", sz: "text-[12px]" },
                { v: "md", label: "Default", sz: "text-[15px]" },
                { v: "lg", label: "Large", sz: "text-[18px]" },
              ] as const
            ).map(({ v, label, sz }) => (
              <button
                type="button"
                key={v}
                onClick={() => chooseFontSize(v)}
                aria-pressed={fontSize === v}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border py-3 font-medium transition-colors",
                  fontSize === v
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-line bg-background text-ink-secondary hover:border-accent/50 hover:text-ink"
                )}
              >
                <ALargeSmall size={18} />
                <span className={sz}>{label}</span>
              </button>
            ))}
          </div>
        </Section>
          </Group>

          <Group label="About">
        <div
          id="about"
          className={cn(CARD, "scroll-mt-20 p-5")}
        >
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
          <section className="mt-6 rounded-2xl border border-danger/40 bg-surface p-5">
            <h2 className="text-[15px] font-semibold text-danger">
              Danger zone
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-secondary">
              Deleting signs you out on every device. Sign back in within{" "}
              <strong className="font-medium text-ink">30 days</strong> and
              everything is restored — after that, your data is gone
              permanently.
            </p>
            <button
              onClick={() => setConfirmDelete(true)}
              disabled={busy === "delete"}
              className="mt-4 h-10 rounded-xl border border-danger/50 px-4 text-[14px] font-medium text-danger transition-colors hover:bg-danger-soft disabled:opacity-50"
            >
              Delete account
            </button>
            {note?.key === "danger" && (
              <div className="mt-3">
                <Note ok={note.ok} text={note.text} />
              </div>
            )}
          </section>
          <ConfirmDialog
            open={confirmDelete}
            title="Delete your account?"
            message="You'll be signed out on every device. Sign back in within 30 days and everything is restored — after that it's gone permanently."
            confirmLabel="Delete account"
            requireText={user?.username ?? "DELETE"}
            busy={busy === "delete"}
            onConfirm={deleteAccount}
            onCancel={() => setConfirmDelete(false)}
          />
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
