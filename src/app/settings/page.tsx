"use client";

import { useEffect, useState } from "react";
import {
  ALargeSmall,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Loader2,
  Lock,
  Monitor,
  Moon,
  Sun,
  Stethoscope,
  UserCog,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { AuthGate } from "@/components/auth-gate";
import {
  createStudentProfile,
  Field as StudyField,
  getMyProfile,
  listFields,
  listPrograms,
  Program,
  setPassword,
  StudentProfile,
  updateMyProfile,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  FontSizePref,
  getFontSize,
  getTheme,
  setFontSize,
  setTheme,
  ThemePref,
} from "@/lib/ui-prefs";

const INPUT =
  "h-11 w-full rounded-xl border border-line bg-background px-3 text-[15px] text-ink outline-none transition-colors focus:border-accent placeholder:text-ink-tertiary";

function Section({
  icon: Icon,
  title,
  hint,
  children,
}: {
  icon: typeof UserCog;
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5 shadow-card">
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

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-[13px] font-medium text-ink-secondary">
      {label}
      <div className="mt-1.5">{children}</div>
    </label>
  );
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
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [loaded, setLoaded] = useState(false);

  // profile fields
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [university, setUniversity] = useState("");
  const [phone, setPhone] = useState("");

  // stream
  const [fields, setFields] = useState<StudyField[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [fieldId, setFieldId] = useState<number | null>(null);
  const [programId, setProgramId] = useState<number | null>(null);

  // prefs
  const [instant, setInstant] = useState(true);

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
          setPhone(p.phone);
          setInstant(p.show_feedback_immediately);
          setProgramId(p.program);
        }
      })
      .catch(() => setProfile(null))
      .finally(() => setLoaded(true));
    listFields()
      .then(setFields)
      .catch(() => {});
  }, []);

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
        phone: phone.trim(),
      });
      setProfile(updated);
      setNote({ key: "profile", ok: true, text: "Profile saved." });
    } catch {
      setNote({
        key: "profile",
        ok: false,
        text: "Could not save — check the phone format (+97798XXXXXXXX).",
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
      });
      setProfile(updated);
      setNote({ key: "prefs", ok: true, text: "Preference saved." });
    } catch {
      setNote({ key: "prefs", ok: false, text: "Could not save preference." });
    }
    setBusy(null);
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
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 size={26} className="animate-spin text-accent" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-[24px] font-semibold tracking-tight">Settings</h1>
      <p className="mt-1 text-[14px] text-ink-secondary">
        Account, study stream, and practice preferences
      </p>

      <div className="mt-6 flex flex-col gap-4">
        {/* ---- Profile ---- */}
        <Section
          icon={UserCog}
          title="Profile"
          hint="How your name and details appear"
        >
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
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={INPUT}
                placeholder="+97798XXXXXXXX"
              />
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

        {/* ---- Study stream ---- */}
        <Section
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
                  <select
                    value={programId ?? ""}
                    onChange={(e) =>
                      setProgramId(e.target.value ? Number(e.target.value) : null)
                    }
                    required
                    className={INPUT}
                  >
                    <option value="" disabled>
                      Select your program
                    </option>
                    {programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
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

        {/* ---- Appearance ---- */}
        <Section
          icon={Monitor}
          title="Appearance"
          hint="Theme and text size for this device"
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

        {/* ---- Practice preferences ---- */}
        <Section
          icon={Zap}
          title="Practice"
          hint="How feedback is shown during a session"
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

        {/* ---- Security ---- */}
        <Section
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
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {busy === "pw" && <Loader2 size={16} className="animate-spin" />}
              Update password
            </button>
          </form>
        </Section>
      </div>
    </div>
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
