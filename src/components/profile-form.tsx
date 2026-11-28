"use client";

import { useState } from "react";
import { StudentProfile, updateMyProfile } from "@/lib/api";
import { cn } from "@/lib/cn";
import { INPUT } from "@/lib/styles";
import { Select, SelectOption } from "@/components/select";
import {
  CollapsibleEditor,
  FieldRow,
  FormActions,
  Note,
  SummaryList,
} from "@/components/form-bits";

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
  { dial: "+1", iso: "US/CA" },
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
  { dial: "+84", iso: "VN" },
] as const;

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

/** Editable profile fields — the required identity four plus the
 *  optional bio and date of birth. Self-contained: saves via
 *  updateMyProfile, reports back through onSaved. Single source of
 *  truth for profile editing — Settings → Account.
 *
 *  collapsible: settings renders a read-only summary behind an
 *  "Edit Profile" toggle; the submit reads "Update Profile" and a
 *  successful save folds back to the summary. /profile shows the
 *  same summary via SummaryList, read-only.
 *
 *  Split in two: ProfileForm owns save+note+editing state; Fields
 *  remounts (via key) when saved values change, so inputs lazy-init
 *  from the profile instead of syncing in an effect. */
export function ProfileForm({
  profile,
  onSaved,
  collapsible = false,
}: {
  profile: StudentProfile | null;
  onSaved?: (p: StudentProfile) => void;
  collapsible?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  async function save(fields: {
    firstName: string;
    lastName: string;
    university: string;
    phoneLocal: string;
    countryIso: string;
    dateOfBirth: string;
    bio: string;
  }) {
    setSaving(true);
    setNote(null);
    try {
      const updated = await updateMyProfile({
        first_name: fields.firstName.trim(),
        last_name: fields.lastName.trim(),
        university: fields.university.trim(),
        // Leading + = full E.164 typed by hand (unlisted country);
        // otherwise compose picker code + local digits.
        phone: fields.phoneLocal.trim()
          ? fields.phoneLocal.trim().startsWith("+")
            ? fields.phoneLocal.trim()
            : (COUNTRY_CODES.find((c) => c.iso === fields.countryIso)
                ?.dial ?? "+977") + fields.phoneLocal.replace(/\D/g, "")
          : "",
        // Blank -> null so the API clears the date; plain strings pass.
        date_of_birth: fields.dateOfBirth || null,
        bio: fields.bio.trim(),
      });
      onSaved?.(updated);
      setNote({ ok: true, text: "Profile saved." });
      // Collapsible mode folds back to the summary on success.
      if (collapsible) setEditing(false);
    } catch {
      setNote({
        ok: false,
        text: "Could not save — check your details and try again.",
      });
    }
    setSaving(false);
  }

  // Any change to saved values remounts the inputs with fresh
  // defaults — covers the async first load and post-save refresh.
  const fieldsKey = profile
    ? [
        profile.first_name,
        profile.last_name,
        profile.university,
        profile.phone,
        profile.date_of_birth,
        profile.bio,
      ].join("|")
    : "no-profile";

  // Non-collapsible (incomplete profiles) — always-open form;
  // note still lives above it.
  if (!collapsible) {
    return (
      <div>
        {note && (
          <div className="mb-3">
            <Note ok={note.ok} text={note.text} />
          </div>
        )}
        <Fields
          key={fieldsKey}
          profile={profile}
          saving={saving}
          submitLabel="Save profile"
          onSubmit={save}
        />
      </div>
    );
  }

  return (
    <CollapsibleEditor
      editing={editing}
      onEdit={() => {
        setNote(null);
        setEditing(true);
      }}
      editLabel="Edit Profile"
      note={note}
      summary={
        <SummaryList
          rows={[
            { label: "First name", value: profile?.first_name },
            { label: "Last name", value: profile?.last_name },
            { label: "University", value: profile?.university },
            { label: "Phone", value: profile?.phone },
            { label: "Date of birth", value: profile?.date_of_birth },
            { label: "Bio", value: profile?.bio, wide: true },
          ]}
        />
      }
    >
      <Fields
        key={fieldsKey}
        profile={profile}
        saving={saving}
        submitLabel="Update Profile"
        onCancel={() => setEditing(false)}
        onSubmit={save}
      />
    </CollapsibleEditor>
  );
}

function Fields({
  profile,
  saving,
  submitLabel,
  onCancel,
  onSubmit,
}: {
  profile: StudentProfile | null;
  saving: boolean;
  submitLabel: string;
  onCancel?: () => void;
  onSubmit: (fields: {
    firstName: string;
    lastName: string;
    university: string;
    phoneLocal: string;
    countryIso: string;
    dateOfBirth: string;
    bio: string;
  }) => void;
}) {
  // Lazy init — the outer key guarantees this mounts with the
  // current saved values, so no post-load sync is needed.
  const [firstName, setFirstName] = useState(profile?.first_name ?? "");
  const [lastName, setLastName] = useState(profile?.last_name ?? "");
  const [university, setUniversity] = useState(profile?.university ?? "");
  const [dateOfBirth, setDateOfBirth] = useState(
    profile?.date_of_birth ?? ""
  );
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [phoneLocal, setPhoneLocal] = useState(() => {
    // Stored E.164 -> local digits with the calling code split off.
    const raw = profile?.phone ?? "";
    const cc = COUNTRY_CODES.find((c) => raw.startsWith(c.dial));
    return cc ? raw.slice(cc.dial.length) : raw;
  });
  const [countryIso, setCountryIso] = useState<string>(() => {
    const raw = profile?.phone ?? "";
    return COUNTRY_CODES.find((c) => raw.startsWith(c.dial))?.iso ?? "NP";
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          firstName,
          lastName,
          university,
          phoneLocal,
          countryIso,
          dateOfBirth,
          bio,
        });
      }}
      className="grid gap-3 sm:grid-cols-2"
    >
      <FieldRow label="First name">
        <input
          required
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          className={INPUT}
          placeholder="Aarav"
        />
      </FieldRow>
      <FieldRow label="Last name">
        <input
          required
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          className={INPUT}
          placeholder="Sharma"
        />
      </FieldRow>
      <FieldRow label="University">
        <input
          required
          value={university}
          onChange={(e) => setUniversity(e.target.value)}
          className={INPUT}
          placeholder="IOE Pulchowk"
        />
      </FieldRow>
      <FieldRow label="Phone">
        <div className="flex gap-2">
          <CountrySelect value={countryIso} onChange={setCountryIso} />
          <input
            required
            value={phoneLocal}
            onChange={(e) =>
              // Digits only — a leading + is kept as the escape
              // hatch for unlisted countries.
              setPhoneLocal(
                e.target.value.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "")
              )
            }
            inputMode="tel"
            className={INPUT}
            placeholder="98XXXXXXXX"
          />
        </div>
      </FieldRow>
      <FieldRow label="Date of birth">
        <input
          type="date"
          value={dateOfBirth}
          onChange={(e) => setDateOfBirth(e.target.value)}
          className={INPUT}
        />
      </FieldRow>
      <div className="sm:col-span-2">
        <FieldRow label="Bio">
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={3}
            className={cn(INPUT, "h-auto min-h-20 resize-y py-2.5")}
            placeholder="A line or two about you"
          />
        </FieldRow>
      </div>
      <FormActions
        submitLabel={profile ? submitLabel : "Pick a stream first to enable"}
        busy={saving}
        disabled={!profile}
        onCancel={onCancel}
        className="sm:col-span-2"
      />
    </form>
  );
}
